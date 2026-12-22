using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace incode.MVC.Tests;

/// <summary>
/// 新版討論串頁的 API（GET api/ThreadApi/{id}、/{id}/posts）：內文 HTML、作者大頭貼、讚數、登入者的互動與下一層的數量一次回傳，
/// 只回傳公開中的內容，類型必須能掛在父內容底下
/// </summary>
public class ThreadApiTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public ThreadApiTests(ApiFactory factory) => _factory = factory;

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

    private static async Task<int> Create(HttpClient client, object payload)
    {
        var response = await client.PostAsJsonAsync("/api/ContentApi", payload);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.GetProperty("contentId").GetInt32();
    }

    private static async Task<JsonElement> GetJson(HttpClient client, string url)
    {
        var response = await client.GetAsync(url);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var root = JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement;
        Assert.True(root.GetProperty("ok").GetBoolean());
        return root.GetProperty("data");
    }

    private static List<int> Ids(JsonElement page)
        => page.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("contentId").GetInt32()).ToList();

    [Fact]
    public async Task Thread_returns_the_topic_with_body_html_avatar_and_counts()
    {
        var author = await _factory.LoginAsync(NewUser("/img/user/a.png"));
        var categoryId = await NewCategory();
        var topicId = await Create(author, new { title = "主題", body = "<p>主題內文</p>", type = ContentTypes.Post, categoryId });
        var other = await _factory.LoginAsync(NewUser());
        await Create(other, new { title = "", body = "<p>回文</p>", type = ContentTypes.Reply, parentContentId = topicId });
        await Create(other, new { title = "Re:", body = "留言", type = ContentTypes.Comment, parentContentId = topicId });

        var thread = await GetJson(_factory.CreateAnonymousClient(), $"/api/ThreadApi/{topicId}");
        var topic = thread.GetProperty("topic");
        Assert.Equal("主題", topic.GetProperty("title").GetString());
        Assert.Equal("<p>主題內文</p>", topic.GetProperty("bodyHtml").GetString());
        Assert.Equal("/img/user/a.png", topic.GetProperty("authorAvatarUrl").GetString());
        Assert.Equal(1, topic.GetProperty("replyCount").GetInt32());
        Assert.Equal(1, topic.GetProperty("commentCount").GetInt32());
        Assert.Equal(categoryId, thread.GetProperty("categoryId").GetInt32());
        Assert.Equal(JsonValueKind.Null, thread.GetProperty("entrustMission").ValueKind);
    }

    [Fact]
    public async Task Posts_are_paged_ordered_and_include_comment_counts_and_viewer_interactions()
    {
        var author = await _factory.LoginAsync(NewUser());
        var categoryId = await NewCategory();
        var topicId = await Create(author, new { title = "主題", body = "<p>x</p>", type = ContentTypes.Post, categoryId });
        var replies = new List<int>();
        for (var i = 0; i < 3; i++)
            replies.Add(await Create(author, new { title = "", body = $"<p>回文 {i}</p>", type = ContentTypes.Reply, parentContentId = topicId }));
        var commentId = await Create(author, new { title = "Re:", body = "留言", type = ContentTypes.Comment, parentContentId = replies[0] });
        await Create(author, new { title = "Re:", body = "留言回覆", type = ContentTypes.CommentReply, parentContentId = commentId });

        var viewerId = NewUser();
        var viewer = await _factory.LoginAsync(viewerId);
        await using (var context = _factory.Db.NewContext())
            await InteractionSeed.EnsureCategoriesAsync(context);
        var like = await viewer.PostAsJsonAsync("/api/ContentInteractionApi",
            new { contentId = replies[0], interactionCategoryId = InteractionCategoryIds.Like });
        Assert.Equal(HttpStatusCode.OK, like.StatusCode);

        var oldest = await GetJson(viewer, $"/api/ThreadApi/{topicId}/posts?type={ContentTypes.Reply}&pageSize=2");
        Assert.Equal(replies.Take(2), Ids(oldest));
        Assert.Equal(3, oldest.GetProperty("totalCount").GetInt32());
        Assert.Equal(2, oldest.GetProperty("totalPages").GetInt32());
        var first = oldest.GetProperty("items")[0];
        Assert.Equal("<p>回文 0</p>", first.GetProperty("bodyHtml").GetString());
        Assert.Equal(1, first.GetProperty("commentCount").GetInt32());
        Assert.Equal(1, first.GetProperty("likeCount").GetInt32());
        Assert.True(first.GetProperty("myInteractions").GetProperty("like").GetBoolean());

        var newest = await GetJson(viewer, $"/api/ThreadApi/{topicId}/posts?type={ContentTypes.Reply}&order=newest");
        Assert.Equal(Enumerable.Reverse(replies), Ids(newest));

        // 留言底下的數量是留言回覆
        var comments = await GetJson(_factory.CreateAnonymousClient(), $"/api/ThreadApi/{replies[0]}/posts?type={ContentTypes.Comment}");
        Assert.Equal(new[] { commentId }, Ids(comments));
        Assert.Equal(1, comments.GetProperty("items")[0].GetProperty("commentCount").GetInt32());
        Assert.False(comments.GetProperty("items")[0].GetProperty("myInteractions").GetProperty("like").GetBoolean());
    }

    [Fact]
    public async Task Deleted_content_and_wrong_types_are_not_returned()
    {
        var author = await _factory.LoginAsync(NewUser());
        var categoryId = await NewCategory();
        var topicId = await Create(author, new { title = "主題", body = "<p>x</p>", type = ContentTypes.Post, categoryId });
        var keep = await Create(author, new { title = "", body = "<p>a</p>", type = ContentTypes.Reply, parentContentId = topicId });
        var removed = await Create(author, new { title = "", body = "<p>b</p>", type = ContentTypes.Reply, parentContentId = topicId });
        Assert.Equal(HttpStatusCode.OK, (await author.DeleteAsync($"/api/ContentApi/{removed}")).StatusCode);

        var anonymous = _factory.CreateAnonymousClient();
        var page = await GetJson(anonymous, $"/api/ThreadApi/{topicId}/posts?type={ContentTypes.Reply}");
        Assert.Equal(new[] { keep }, Ids(page));
        Assert.Equal(1, (await GetJson(anonymous, $"/api/ThreadApi/{topicId}")).GetProperty("topic").GetProperty("replyCount").GetInt32());

        // 回文不是主題；留言回覆不能直接掛在主題底下；刪除的主題不提供
        Assert.Equal(HttpStatusCode.NotFound, (await anonymous.GetAsync($"/api/ThreadApi/{keep}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anonymous.GetAsync($"/api/ThreadApi/{topicId}/posts?type={ContentTypes.CommentReply}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anonymous.GetAsync($"/api/ThreadApi/{removed}/posts?type={ContentTypes.Comment}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await author.DeleteAsync($"/api/ContentApi/{topicId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anonymous.GetAsync($"/api/ThreadApi/{topicId}")).StatusCode);
    }

    [Fact]
    public async Task Locate_maps_replies_and_comments_to_their_topic_and_reply_page()
    {
        var author = await _factory.LoginAsync(NewUser());
        var categoryId = await NewCategory();
        var topicId = await Create(author, new { title = "主題", body = "<p>x</p>", type = ContentTypes.Post, categoryId });
        var replies = new List<int>();
        for (var i = 0; i < 3; i++)
            replies.Add(await Create(author, new { title = "", body = $"<p>{i}</p>", type = ContentTypes.Reply, parentContentId = topicId }));
        var commentId = await Create(author, new { title = "Re:", body = "c", type = ContentTypes.Comment, parentContentId = replies[2] });
        var commentReplyId = await Create(author, new { title = "Re:", body = "cr", type = ContentTypes.CommentReply, parentContentId = commentId });
        var topicCommentId = await Create(author, new { title = "Re:", body = "tc", type = ContentTypes.Comment, parentContentId = topicId });

        var anonymous = _factory.CreateAnonymousClient();
        var ofTopic = await GetJson(anonymous, $"/api/ThreadApi/locate/{topicId}");
        Assert.Equal(topicId, ofTopic.GetProperty("topicId").GetInt32());
        Assert.Equal(JsonValueKind.Null, ofTopic.GetProperty("replyId").ValueKind);

        var ofCommentReply = await GetJson(anonymous, $"/api/ThreadApi/locate/{commentReplyId}?pageSize=2");
        Assert.Equal(topicId, ofCommentReply.GetProperty("topicId").GetInt32());
        Assert.Equal(replies[2], ofCommentReply.GetProperty("replyId").GetInt32());
        Assert.Equal(2, ofCommentReply.GetProperty("page").GetInt32()); // 第 3 篇回文，每頁 2 篇
        Assert.Equal(commentId, ofCommentReply.GetProperty("commentId").GetInt32()); // 留言回覆所屬的留言

        var ofComment = await GetJson(anonymous, $"/api/ThreadApi/locate/{commentId}");
        Assert.Equal(commentId, ofComment.GetProperty("commentId").GetInt32());

        var ofFirstReply = await GetJson(anonymous, $"/api/ThreadApi/locate/{replies[0]}?pageSize=2");
        Assert.Equal(1, ofFirstReply.GetProperty("page").GetInt32());
        Assert.Equal(JsonValueKind.Null, ofFirstReply.GetProperty("commentId").ValueKind);

        var ofTopicComment = await GetJson(anonymous, $"/api/ThreadApi/locate/{topicCommentId}");
        Assert.Equal(JsonValueKind.Null, ofTopicComment.GetProperty("replyId").ValueKind);

        // 主題被刪除後，底下的內容也找不到所屬主題
        Assert.Equal(HttpStatusCode.OK, (await author.DeleteAsync($"/api/ContentApi/{topicId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anonymous.GetAsync($"/api/ThreadApi/locate/{commentId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anonymous.GetAsync("/api/ThreadApi/locate/999999")).StatusCode);
    }
}
