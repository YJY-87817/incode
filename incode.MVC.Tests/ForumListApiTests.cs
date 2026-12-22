using incode.MVC.Services.Contents;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;

namespace incode.MVC.Tests;

/// <summary>
/// 論壇列表（GET api/ContentApi）提供新版列表頁需要的欄位：內文摘要、縮圖、作者 / 最後回覆者大頭貼、登入者自己的互動。
/// 原本內文只回檔案路徑，前端要逐篇下載內文、逐位作者查個人資料（每頁數十個請求）。
/// </summary>
public class ForumListApiTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public ForumListApiTests(ApiFactory factory) => _factory = factory;

    private int NewUser(string? imageUrl = null)
    {
        var id = _factory.Db.SeedUser($"{Guid.NewGuid():N}@example.com");
        if (imageUrl != null)
        {
            using var context = _factory.Db.NewContext();
            context.User.Single(u => u.UserId == id).ImageUrl = imageUrl;
            context.SaveChanges();
        }
        return id;
    }

    private async Task<int> NewCategory()
    {
        await using var context = _factory.Db.NewContext();
        var category = new ContentCategory
        {
            CategoryName = "c" + Guid.NewGuid().ToString("N")[..8], Description = "d", IsActive = ContentCategoryStatus.Official,
        };
        context.ContentCategory.Add(category);
        await context.SaveChangesAsync();
        return category.ContentCategoryId;
    }

    private async Task<int> CreateTopic(HttpClient author, int categoryId, string html)
    {
        var response = await author.PostAsJsonAsync("/api/ContentApi",
            new { title = "標題", body = html, type = ContentTypes.Post, categoryId });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.GetProperty("contentId").GetInt32();
    }

    private static async Task<JsonElement> ItemOf(HttpClient client, int categoryId, int contentId)
    {
        var response = await client.GetAsync($"/api/ContentApi?categoryId={categoryId}&pageSize=50");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.GetProperty("items")
            .EnumerateArray().Single(item => item.GetProperty("contentId").GetInt32() == contentId);
    }

    [Fact]
    public async Task List_items_include_excerpt_thumbnail_and_avatars_read_from_the_body_file()
    {
        var author = NewUser("/img/user/author.png");
        var categoryId = await NewCategory();
        var html = "<p>第一段 &amp; 文字</p><script>alert(1)</script><img src=\"/img/fromApi/a.png\"><p>  第二段  </p><img src=\"/img/fromApi/b.png\">";
        var topicId = await CreateTopic(await _factory.LoginAsync(author), categoryId, html);

        var replier = NewUser("/img/user/replier.png");
        var reply = await (await _factory.LoginAsync(replier)).PostAsJsonAsync("/api/ContentApi",
            new { title = "", body = "<p>回覆</p>", type = ContentTypes.Reply, parentContentId = topicId });
        Assert.Equal(HttpStatusCode.Created, reply.StatusCode);

        var item = await ItemOf(_factory.CreateAnonymousClient(), categoryId, topicId);

        Assert.Equal("第一段 & 文字 第二段", item.GetProperty("excerpt").GetString());
        Assert.Equal("/img/fromApi/a.png", item.GetProperty("thumbnailUrl").GetString());
        Assert.Equal("/img/user/author.png", item.GetProperty("authorAvatarUrl").GetString());
        Assert.Equal("/img/user/replier.png", item.GetProperty("lastReplyUserAvatarUrl").GetString());
    }

    [Fact]
    public async Task Excerpt_is_cut_and_a_topic_without_images_has_no_thumbnail()
    {
        var author = NewUser();
        var categoryId = await NewCategory();
        var topicId = await CreateTopic(await _factory.LoginAsync(author), categoryId, "<p>" + new string('字', 300) + "</p>");

        var item = await ItemOf(_factory.CreateAnonymousClient(), categoryId, topicId);

        var excerpt = item.GetProperty("excerpt").GetString()!;
        Assert.Equal(ContentExcerpt.MaxLength + 1, excerpt.Length); // 截短後加上「…」
        Assert.EndsWith("…", excerpt);
        Assert.Equal(JsonValueKind.Null, item.GetProperty("thumbnailUrl").ValueKind);
        Assert.Equal(JsonValueKind.Null, item.GetProperty("lastReplyUserAvatarUrl").ValueKind);
    }

    [Fact]
    public async Task List_items_include_the_viewers_own_interactions()
    {
        var author = NewUser();
        var viewer = NewUser();
        var categoryId = await NewCategory();
        var topicId = await CreateTopic(await _factory.LoginAsync(author), categoryId, "<p>內文</p>");
        await using (var context = _factory.Db.NewContext())
            await InteractionSeed.EnsureCategoriesAsync(context);

        var viewerClient = await _factory.LoginAsync(viewer);
        var like = await viewerClient.PostAsJsonAsync("/api/ContentInteractionApi",
            new { contentId = topicId, interactionCategoryId = InteractionCategoryIds.Like });
        Assert.Equal(HttpStatusCode.OK, like.StatusCode);

        var asViewer = await ItemOf(viewerClient, categoryId, topicId);
        Assert.True(asViewer.GetProperty("myInteractions").GetProperty("like").GetBoolean());
        Assert.Equal(1, asViewer.GetProperty("likeCount").GetInt32());

        var anonymous = await ItemOf(_factory.CreateAnonymousClient(), categoryId, topicId);
        Assert.False(anonymous.GetProperty("myInteractions").GetProperty("like").GetBoolean());
    }

    // 修正紀錄 72：標題最長 200 字，更長的關鍵字不可能有結果，直接拒絕
    [Theory]
    [InlineData(200, HttpStatusCode.OK)]
    [InlineData(201, HttpStatusCode.BadRequest)]
    public async Task Search_keyword_is_limited_to_the_title_length(int length, HttpStatusCode expected)
    {
        var keyword = Uri.EscapeDataString(new string('字', length));
        var response = await _factory.CreateAnonymousClient().GetAsync($"/api/ContentApi?keyword={keyword}");
        Assert.Equal(expected, response.StatusCode);
    }
}
