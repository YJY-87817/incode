using Microsoft.EntityFrameworkCore;

namespace incode.MVC.Services.Contents
{
  /// <summary>
  /// 新版討論串頁的查詢。原本前端先取子內容清單，再逐篇下載內文檔、逐篇查詢留言數（每頁數十個請求）；
  /// 這裡一次回傳內文 HTML、作者大頭貼、讚數、登入者的互動與下一層的數量。
  /// 只回傳公開中（is_active = 1）的內容，與內文檔的存取規則（ContentBodyAccess）一致
  /// </summary>
  public class ThreadService : IThreadService
  {
    private readonly incodedatabaseContext _context;
    private readonly UploadStorage _storage;
    private readonly IContentInteractionService _interactions;
    private readonly ILogger<ThreadService> _logger;

    public ThreadService(incodedatabaseContext context, UploadStorage storage, IContentInteractionService interactions, ILogger<ThreadService> logger)
    {
      _context = context;
      _storage = storage;
      _interactions = interactions;
      _logger = logger;
    }

    private sealed record Row(int ContentId, int? ParentContentId, int Type, int UserId, string Username, string? ImageUrl,
      string? Title, string? Body, DateTime? CreatedAt, DateTime? UpdatedAt, int? CategoryId, string? CategoryName);

    public async Task<ThreadDetailDto?> GetThreadAsync(int topicId, int? viewerId)
    {
      var row = await _context.Content
        .AsNoTracking()
        .Where(c => c.ContentId == topicId && c.IsActive == ContentStatus.Active && c.Type == ContentTypes.Post)
        .Select(c => new Row(c.ContentId, c.ParentContentId, c.Type, c.UserId, c.User.Username, c.User.ImageUrl,
          c.Title, c.Body, c.CreatedAt, c.UpdatedAt, c.CategoryId, c.Category != null ? c.Category.CategoryName : null))
        .FirstOrDefaultAsync();
      if (row == null) return null;

      var topic = (await BuildPostsAsync(new List<Row> { row }, viewerId))[0];

      // 同一篇主題可能有多筆委託（取消 / 過期後重新建立），顯示最新的一筆
      var entrust = await _context.EntrustMission
        .AsNoTracking()
        .Where(em => em.ContentId == topicId && em.IsActive)
        .OrderByDescending(em => em.EntrustMissionId)
        .Select(em => new ThreadEntrustDto
        {
          EntrustMissionId = em.EntrustMissionId,
          UserId = em.UserId,
          Title = em.Title,
          RewardPoints = em.RewardPoints,
          Status = em.Status,
          Deadline = em.Deadline,
          BestContentId = em.BestContentId,
        })
        .FirstOrDefaultAsync();

      return new ThreadDetailDto
      {
        Topic = topic,
        CategoryId = row.CategoryId,
        CategoryName = row.CategoryName,
        EntrustMission = entrust,
      };
    }

    public async Task<PagedResultDto<ThreadPostDto>?> GetPostsAsync(int parentId, int type, int page, int pageSize, bool newestFirst, int? viewerId)
    {
      if (!ContentTypes.AllowedParentTypes.TryGetValue(type, out var allowedParents)) return null;

      var parentType = await _context.Content
        .AsNoTracking()
        .Where(c => c.ContentId == parentId && c.IsActive == ContentStatus.Active)
        .Select(c => (int?)c.Type)
        .FirstOrDefaultAsync();
      if (parentType == null || !allowedParents.Contains(parentType.Value)) return null;

      (page, pageSize) = Paging.Normalize(page, pageSize, defaultPageSize: 20);

      var query = _context.Content
        .AsNoTracking()
        .Where(c => c.ParentContentId == parentId && c.IsActive == ContentStatus.Active && c.Type == type);

      var totalCount = await query.CountAsync();
      var ordered = newestFirst
        ? query.OrderByDescending(c => c.CreatedAt).ThenByDescending(c => c.ContentId)
        : query.OrderBy(c => c.CreatedAt).ThenBy(c => c.ContentId);

      var rows = await ordered
        .Skip((page - 1) * pageSize)
        .Take(pageSize)
        .Select(c => new Row(c.ContentId, c.ParentContentId, c.Type, c.UserId, c.User.Username, c.User.ImageUrl,
          c.Title, c.Body, c.CreatedAt, c.UpdatedAt, c.CategoryId, null))
        .ToListAsync();

      return new PagedResultDto<ThreadPostDto>
      {
        Items = await BuildPostsAsync(rows, viewerId),
        TotalCount = totalCount,
        TotalPages = (int)Math.Ceiling(totalCount / (double)pageSize),
        CurrentPage = page,
        PageSize = pageSize,
      };
    }

    public async Task<ThreadLocationDto?> LocateAsync(int contentId, int pageSize)
    {
      (_, pageSize) = Paging.Normalize(1, pageSize, defaultPageSize: 20);

      // 往上找到主題（主題 → 回文 → 留言 → 留言回覆，最多 4 層；每一層都要是公開中）
      int? replyId = null;
      int? commentId = null;
      var currentId = contentId;
      for (var depth = 0; depth < 4; depth++)
      {
        var node = await _context.Content
          .AsNoTracking()
          .Where(c => c.ContentId == currentId && c.IsActive == ContentStatus.Active)
          .Select(c => new { c.ContentId, c.Type, c.ParentContentId, c.CreatedAt })
          .FirstOrDefaultAsync();
        if (node == null) return null;
        if (node.Type == ContentTypes.Post)
        {
          var location = new ThreadLocationDto { TopicId = node.ContentId, ReplyId = replyId, CommentId = commentId };
          if (replyId.HasValue) location.Page = await ReplyPageAsync(node.ContentId, replyId.Value, pageSize);
          return location;
        }
        if (node.Type == ContentTypes.Reply) replyId = node.ContentId;
        if (node.Type == ContentTypes.Comment) commentId = node.ContentId;
        if (!node.ParentContentId.HasValue) return null;
        currentId = node.ParentContentId.Value;
      }
      return null;
    }

    /// <summary>回文在「由舊到新」（建立時間、ID）排序中的頁碼</summary>
    private async Task<int> ReplyPageAsync(int topicId, int replyId, int pageSize)
    {
      var reply = await _context.Content.AsNoTracking()
        .Where(c => c.ContentId == replyId)
        .Select(c => new { c.CreatedAt })
        .FirstAsync();
      var before = await _context.Content.AsNoTracking()
        .CountAsync(c => c.ParentContentId == topicId && c.IsActive == ContentStatus.Active && c.Type == ContentTypes.Reply
          && (c.CreatedAt < reply.CreatedAt || (c.CreatedAt == reply.CreatedAt && c.ContentId < replyId)));
      return before / pageSize + 1;
    }

    private async Task<List<ThreadPostDto>> BuildPostsAsync(List<Row> rows, int? viewerId)
    {
      var ids = rows.Select(r => r.ContentId).ToList();
      if (ids.Count == 0) return new List<ThreadPostDto>();

      // 下一層的數量（只算公開中的），依父內容與類型分組一次查出
      var childCounts = await _context.Content
        .AsNoTracking()
        .Where(c => c.ParentContentId.HasValue && ids.Contains(c.ParentContentId.Value) && c.IsActive == ContentStatus.Active)
        .GroupBy(c => new { ParentId = c.ParentContentId!.Value, c.Type })
        .Select(g => new { g.Key.ParentId, g.Key.Type, Count = g.Count() })
        .ToListAsync();
      int CountOf(int parentId, int childType)
        => childCounts.Where(x => x.ParentId == parentId && x.Type == childType).Sum(x => x.Count);

      var likeCounts = await _interactions.GetLikeCountsAsync(ids);
      var myLookup = await _interactions.GetUserInteractionLookupAsync(ids, viewerId);

      var result = new List<ThreadPostDto>(rows.Count);
      foreach (var r in rows)
      {
        likeCounts.TryGetValue(r.ContentId, out var likeCount);
        myLookup.TryGetValue(r.ContentId, out var mine);
        result.Add(new ThreadPostDto
        {
          ContentId = r.ContentId,
          ParentContentId = r.ParentContentId,
          Type = r.Type,
          UserId = r.UserId,
          Username = r.Username,
          AuthorAvatarUrl = string.IsNullOrWhiteSpace(r.ImageUrl) ? null : r.ImageUrl,
          Title = r.Title ?? "",
          BodyHtml = await ReadBodyAsync(r.Body),
          CreatedAt = r.CreatedAt,
          UpdatedAt = r.UpdatedAt,
          LikeCount = likeCount,
          ReplyCount = r.Type == ContentTypes.Post ? CountOf(r.ContentId, ContentTypes.Reply) : 0,
          CommentCount = CountOf(r.ContentId, r.Type == ContentTypes.Comment ? ContentTypes.CommentReply : ContentTypes.Comment),
          MyInteractions = ContentService.BuildMyInteractions(mine ?? new HashSet<int>()),
        });
      }
      return result;
    }

    /// <summary>內文：存成檔案（/contents/...）時讀檔，舊資料直接存 HTML 時原樣回傳；讀不到時回傳 null</summary>
    private async Task<string?> ReadBodyAsync(string? body)
    {
      if (string.IsNullOrWhiteSpace(body)) return "";
      if (!body.StartsWith("/contents/", StringComparison.OrdinalIgnoreCase)) return body;
      try
      {
        return await _storage.ReadTextAsync(UploadFolders.ContentBodies, body);
      }
      catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
      {
        _logger.LogWarning(ex, "讀取內文檔失敗：{Body}", body);
        return null;
      }
    }
  }
}
