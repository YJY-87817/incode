using System.Net;
using System.Text.Json;

namespace incode.MVC.Tests;

/// <summary>第二次全專案檢查 29～31 的回歸測試（API 層，整個網站以 WebApplicationFactory 啟動）。</summary>
public class SecondAuditMediumTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public SecondAuditMediumTests(ApiFactory factory) => _factory = factory;

    private int NewUser() => _factory.Db.SeedUser($"{Guid.NewGuid():N}@example.com");

    private async Task EnsureInteractionCategoriesAsync()
    {
        await using var context = _factory.Db.NewContext();
        if (await context.InteractionCategory.AnyAsync()) return;
        // 與 docs/database/seed.sql 相同
        foreach (var (id, name) in new[] { (1, "like"), (2, "hide"), (3, "bookmark"), (4, "report"), (5, "best_answer"), (6, "tip") })
            context.InteractionCategory.Add(new InteractionCategory { InteractionCategoryId = id, Name = name, Description = name, IsActive = 1 });
        await context.SaveChangesAsync();
    }

    private async Task<int> AddContent(int userId, string title)
    {
        await using var context = _factory.Db.NewContext();
        var content = new Content { UserId = userId, Title = title, Body = "<p>b</p>", Type = 1, IsActive = 1, CreatedAt = DateTime.Now, UpdatedAt = DateTime.Now };
        context.Content.Add(content);
        await context.SaveChangesAsync();
        return content.ContentId;
    }

    private async Task AddInteraction(int userId, int contentId, int categoryId, string description = "")
    {
        await using var context = _factory.Db.NewContext();
        context.ContentInteraction.Add(new ContentInteraction
        {
            UserId = userId, ContentId = contentId, CategoryId = categoryId, Description = description, CreatedAt = DateTime.Now,
        });
        await context.SaveChangesAsync();
    }

    private static List<int> ContentIds(JsonElement items)
        => items.EnumerateArray().Select(i => i.GetProperty("contentId").GetInt32()).ToList();

    // ---------- 30「我的收藏」 ----------

    [Fact]
    public async Task My_bookmarks_returns_bookmarked_contents_not_hidden_ones()
    {
        await EnsureInteractionCategoriesAsync();
        var author = NewUser();
        var member = NewUser();
        var bookmarked = await AddContent(author, "收藏的文章");
        var hidden = await AddContent(author, "隱藏的文章");
        await AddInteraction(member, bookmarked, InteractionCategoryIds.Bookmark);
        await AddInteraction(member, hidden, InteractionCategoryIds.Hide);

        var client = await _factory.LoginAsync(member);
        var response = await client.GetAsync("/api/ContentApi/me/bookmarked-contents");
        var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement;

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var ids = ContentIds(body.GetProperty("items"));
        Assert.Contains(bookmarked, ids);
        Assert.DoesNotContain(hidden, ids);
    }

    // ---------- 31 互動紀錄不能匿名 / 查別人 ----------
    // 原本以權限檢查限制 GET api/ContentInteractionApi 等查詢端點；舊版論壇刪除後前端不再使用，端點已移除（修正紀錄 69）。
    // 確認任何人（含管理員）都不能再從前台 API 列出誰檢舉、隱藏、收藏了什麼

    [Fact]
    public async Task Interaction_listing_endpoints_are_removed()
    {
        await EnsureInteractionCategoriesAsync();
        var victim = NewUser();
        var contentId = await AddContent(NewUser(), "被檢舉的文章");
        await AddInteraction(victim, contentId, InteractionCategoryIds.Report);

        var clients = new[]
        {
            _factory.CreateAnonymousClient(),
            await _factory.LoginAsync(victim),
            await _factory.LoginAsync(NewUser(), admin: true),
        };
        var urls = new[]
        {
            $"/api/ContentInteractionApi?userId={victim}",
            $"/api/ContentInteractionApi?contentId={contentId}",
            "/api/ContentInteractionApi?interactionCategoryId=5&entrustMissionId=1",
            $"/api/ContentInteractionApi/content/{contentId}",
            $"/api/ContentInteractionApi/user/{contentId}",
            $"/api/ContentInteractionApi/stats/{contentId}",
            "/api/ContentInteractionApi/category",
            "/api/ContentInteractionApi/best-answer/1",
            "/api/ContentInteractionApi/best-answer?entrustMissionId=1",
        };

        foreach (var client in clients)
            foreach (var url in urls)
            {
                var status = (await client.GetAsync(url)).StatusCode;
                Assert.True(status is HttpStatusCode.NotFound or HttpStatusCode.MethodNotAllowed, $"{url} → {status}");
            }
    }
}
