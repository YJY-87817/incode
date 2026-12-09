using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;

namespace incode.MVC.Tests;

/// <summary>
/// 個人頁的文章列表：GET api/ContentApi/user/{userId}/posts。
/// 原本前端取全站最新一頁的主題再依作者過濾，只會顯示剛好在那一頁裡的文章。
/// </summary>
public class UserPostsApiTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public UserPostsApiTests(ApiFactory factory) => _factory = factory;

    private int NewUser() => _factory.Db.SeedUser($"{Guid.NewGuid():N}@example.com");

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

    private async Task<int> AddContent(int userId, int categoryId, int type, DateTime createdAt, int isActive = 1, int? parentId = null)
    {
        await using var context = _factory.Db.NewContext();
        var content = new Content
        {
            UserId = userId, CategoryId = categoryId, Type = type, ParentContentId = parentId,
            Title = $"t{type}-{createdAt:HHmmss}", Body = "/contents/x.html", IsActive = isActive,
            CreatedAt = createdAt, UpdatedAt = createdAt,
        };
        context.Content.Add(content);
        await context.SaveChangesAsync();
        return content.ContentId;
    }

    private static async Task<JsonElement> Json(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement;
    }

    [Fact]
    public async Task Lists_only_the_users_public_topics_newest_first_with_paging_and_without_login()
    {
        var author = NewUser();
        var other = NewUser();
        var categoryId = await NewCategory();
        var start = new DateTime(2026, 1, 1, 0, 0, 0);

        var topics = new List<int>();
        for (var i = 0; i < 12; i++)
            topics.Add(await AddContent(author, categoryId, ContentTypes.Post, start.AddMinutes(i)));
        // 其他人較新的主題（原本的做法會把作者的文章擠出第一頁）
        for (var i = 0; i < 15; i++)
            await AddContent(other, categoryId, ContentTypes.Post, start.AddDays(1).AddMinutes(i));
        // 作者自己的回覆、已刪除與已下架的主題不列出
        await AddContent(author, categoryId, ContentTypes.Reply, start.AddDays(2), parentId: topics[0]);
        await AddContent(author, categoryId, ContentTypes.Post, start.AddDays(2), isActive: ContentStatus.DeletedByAuthor);
        await AddContent(author, categoryId, ContentTypes.Post, start.AddDays(2), isActive: ContentStatus.RemovedByAdmin);

        var client = _factory.CreateAnonymousClient();
        var page1 = await Json(await client.GetAsync($"/api/ContentApi/user/{author}/posts?page=1&pageSize=10"));
        var page2 = await Json(await client.GetAsync($"/api/ContentApi/user/{author}/posts?page=2&pageSize=10"));

        Assert.Equal(12, page1.GetProperty("totalCount").GetInt32());
        Assert.Equal(2, page1.GetProperty("totalPages").GetInt32());
        var ids = page1.GetProperty("items").EnumerateArray().Concat(page2.GetProperty("items").EnumerateArray())
            .Select(item =>
            {
                Assert.Equal(author, item.GetProperty("userId").GetInt32());
                return item.GetProperty("contentId").GetInt32();
            })
            .ToList();
        topics.Reverse();
        Assert.Equal(topics, ids); // 由新到舊
    }

    [Fact]
    public async Task Unknown_user_gets_an_empty_list()
    {
        var json = await Json(await _factory.CreateAnonymousClient().GetAsync("/api/ContentApi/user/987654/posts"));
        Assert.Equal(0, json.GetProperty("totalCount").GetInt32());
        Assert.Empty(json.GetProperty("items").EnumerateArray());
    }

    [Fact]
    public async Task Includes_the_viewers_own_interactions_so_the_profile_can_show_bookmark_state()
    {
        var author = NewUser();
        var viewer = NewUser();
        var categoryId = await NewCategory();
        var bookmarked = await AddContent(author, categoryId, ContentTypes.Post, new DateTime(2026, 2, 1));
        var other = await AddContent(author, categoryId, ContentTypes.Post, new DateTime(2026, 2, 2));

        await using (var context = _factory.Db.NewContext())
            await InteractionSeed.EnsureCategoriesAsync(context);

        var viewerClient = await _factory.LoginAsync(viewer);
        var toggle = await viewerClient.PostAsJsonAsync("/api/ContentInteractionApi",
            new { contentId = bookmarked, interactionCategoryId = InteractionCategoryIds.Bookmark });
        Assert.Equal(HttpStatusCode.OK, toggle.StatusCode);

        bool BookmarkOf(JsonElement json, int contentId) => json.GetProperty("items").EnumerateArray()
            .Single(item => item.GetProperty("contentId").GetInt32() == contentId)
            .GetProperty("myInteractions").GetProperty("bookmark").GetBoolean();

        var asViewer = await Json(await viewerClient.GetAsync($"/api/ContentApi/user/{author}/posts"));
        Assert.True(BookmarkOf(asViewer, bookmarked));
        Assert.False(BookmarkOf(asViewer, other));

        // 未登入時一律 false
        var anonymous = await Json(await _factory.CreateAnonymousClient().GetAsync($"/api/ContentApi/user/{author}/posts"));
        Assert.False(BookmarkOf(anonymous, bookmarked));
    }

    private async Task AddEntrust(int userId, int contentId, string status)
    {
        await using var context = _factory.Db.NewContext();
        context.EntrustMission.Add(new EntrustMission
        {
            UserId = userId, ContentId = contentId, Title = "委託", Detail = "d", RewardPoints = 100,
            Category = "其他", Status = status, IsActive = true, CreatedAt = DateTime.Now,
        });
        await context.SaveChangesAsync();
    }

    private async Task<int> StatusOf(int contentId)
    {
        await using var context = _factory.Db.NewContext();
        return await context.Content.Where(c => c.ContentId == contentId).Select(c => c.IsActive).SingleAsync();
    }

    [Fact]
    public async Task Topic_with_an_open_entrust_cannot_be_deleted_so_the_reserved_points_are_not_stuck()
    {
        var author = NewUser();
        var topic = await AddContent(author, await NewCategory(), ContentTypes.Post, new DateTime(2026, 3, 1));
        await AddEntrust(author, topic, "open");

        var response = await (await _factory.LoginAsync(author)).DeleteAsync($"/api/ContentApi/{topic}");

        // 修正前：200，文章刪除後委託仍是徵求中、預扣點數卡住
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal(ContentStatus.Active, await StatusOf(topic));
    }

    [Fact]
    public async Task Topic_whose_entrust_is_closed_can_be_deleted()
    {
        var author = NewUser();
        var topic = await AddContent(author, await NewCategory(), ContentTypes.Post, new DateTime(2026, 3, 2));
        await AddEntrust(author, topic, "cancelled");

        var response = await (await _factory.LoginAsync(author)).DeleteAsync($"/api/ContentApi/{topic}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(ContentStatus.DeletedByAuthor, await StatusOf(topic));
    }

    // 修正紀錄 71：前端沒有呼叫的「我的回文 / 我的留言」已移除；「我的文章」仍可使用
    [Fact]
    public async Task My_replies_and_comments_endpoints_are_removed()
    {
        var client = await _factory.LoginAsync(NewUser());

        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/ContentApi/me/replies")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/ContentApi/me/comments")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/ContentApi/me/posts")).StatusCode);
    }
}
