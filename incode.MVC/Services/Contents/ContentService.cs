using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using System.Text;
using System.Text.RegularExpressions;

namespace incode.MVC.Services.Contents
{
  public class ContentService : IContentService
  {
    private readonly incodedatabaseContext _context;
    private readonly UploadStorage _storage;
    private readonly IContentInteractionService _contentInteractionService;
    private readonly IMissionService _missionService;
    private readonly ILogger<ContentService> _logger;
    private readonly IMemoryCache? _cache;

    public ContentService(incodedatabaseContext context, UploadStorage storage, IContentInteractionService contentInteractionService, IMissionService missionService,
      ILogger<ContentService>? logger = null, IMemoryCache? cache = null)
    {
      _cache = cache;
      _logger = logger ?? Microsoft.Extensions.Logging.Abstractions.NullLogger<ContentService>.Instance;
      _context = context;
      _storage = storage;
      _contentInteractionService = contentInteractionService;
      _missionService = missionService;
    }

    public async Task<ContentListResponseDto> GetContents(int? categoryId, int page, int pageSize, int? userId, string? keyword, string? types, string? sortBy)
    {
      (page, pageSize) = Paging.Normalize(page, pageSize, defaultPageSize: 10);

      var typeFilter = ParseTypes(types);
      if (types != null && typeFilter.Count == 0)
      {
        return new ContentListResponseDto
        {
          Items = new List<ContentListItemDto>(),
          TotalCount = 0,
          TotalPages = 0,
          CurrentPage = page,
          PageSize = pageSize,
          ReplyStatsIncluded = true
        };
      }

      var query = _context.Content
        .AsNoTracking()
        .Where(c => c.IsActive == 1)
        .AsQueryable();

      if (userId.HasValue && userId.Value > 0)
      {
        query = query.Where(c => !_context.ContentInteraction.Any(ci => ci.ContentId == c.ContentId && ci.UserId == userId.Value && ci.CategoryId == InteractionCategoryIds.Hide));
      }

      if (categoryId.HasValue)
      {
        query = query.Where(c => c.CategoryId == categoryId.Value);
      }

      if (typeFilter.Count > 0)
      {
        query = query.Where(c => typeFilter.Contains(c.Type));
      }

      // 關鍵字只比對標題：內文存成檔案（Body 只是 /contents/... 的路徑），資料庫裡沒有內文可以搜尋
      if (!string.IsNullOrWhiteSpace(keyword))
      {
        var normalizedKeyword = keyword.Trim();
        query = query.Where(c => c.Title.Contains(normalizedKeyword));
      }

      var normalizedSortBy = sortBy?.Trim().ToLowerInvariant();
      var replyTypes = new[] { 2, 3, 4 };

      query = normalizedSortBy switch
      {
        "latest-reply" or "latest_reply" or "reply-latest" => query
          .OrderByDescending(c => _context.Content
            .Where(r => r.IsActive == 1
              && r.ParentContentId == c.ContentId
              && replyTypes.Contains(r.Type))
            .Max(r => (DateTime?)r.CreatedAt))
          .ThenByDescending(c => c.CreatedAt),
        "most-replies" or "most_replies" or "reply-count" => query
          .OrderByDescending(c => _context.Content
            .Count(r => r.IsActive == 1
              && r.ParentContentId == c.ContentId
              && replyTypes.Contains(r.Type)))
          .ThenByDescending(c => c.CreatedAt),
        "most-likes" or "most_likes" or "like-count" => query
          .OrderByDescending(c => _context.ContentInteraction
            .Count(ci => ci.ContentId == c.ContentId && ci.CategoryId == 1))
          .ThenByDescending(c => c.CreatedAt),
        "latest" or null or "" => query.OrderByDescending(c => c.CreatedAt),
        _ => query.OrderByDescending(c => c.CreatedAt)
      };

      var totalCount = await query.CountAsync();
      var pageItems = await query
        .Skip((page - 1) * pageSize)
        .Take(pageSize)
        .Select(c => new
        {
          c.ContentId,
          c.ParentContentId,
          c.UserId,
          Username = c.User.Username,
          AuthorAvatarUrl = c.User.ImageUrl,
          c.CategoryId,
          CategoryName = c.Category != null ? c.Category.CategoryName : null,
          c.Title,
          c.Body,
          c.Type,
          c.CreatedAt
        })
        .ToListAsync();

      var contentIds = pageItems.Select(c => c.ContentId).ToList();
      var replyStats = new List<(int ContentId, int ReplyCount, DateTime? LastReplyTime, string LastReplyUser, int? LastReplyUserId, string? LastReplyUserAvatarUrl)>();
      var likeCounts = new Dictionary<int, int>();
      var entrustMissionContentIds = new HashSet<int>();
      if (contentIds.Count > 0)
      {
        var replyStatsRaw = await _context.Content
          .AsNoTracking()
          .Where(c => c.IsActive == 1
            && c.ParentContentId != null
            && contentIds.Contains(c.ParentContentId.Value)
            && new[] { 2, 3, 4 }.Contains(c.Type))
          .GroupBy(c => c.ParentContentId.Value)
          .Select(g => new
          {
            ContentId = g.Key,
            ReplyCount = g.Count(),
            LastReply = g.OrderByDescending(x => x.CreatedAt)
              .Select(x => new { x.CreatedAt, x.UserId })
              .FirstOrDefault()
          })
          .ToListAsync();

        var lastReplyUserIds = replyStatsRaw
          .Select(x => x.LastReply != null ? (int?)x.LastReply.UserId : null)
          .Where(x => x.HasValue)
          .Select(x => x.Value)
          .Distinct()
          .ToList();

        var userLookup = lastReplyUserIds.Count == 0
          ? new Dictionary<int, (string Username, string ImageUrl)>()
          : await _context.User
            .AsNoTracking()
            .Where(u => lastReplyUserIds.Contains(u.UserId))
            .Select(u => new { u.UserId, u.Username, u.ImageUrl })
            .ToDictionaryAsync(u => u.UserId, u => (u.Username, u.ImageUrl));

        replyStats = replyStatsRaw.Select(x =>
        {
          (string Username, string ImageUrl)? lastReplyUser = x.LastReply != null && userLookup.TryGetValue(x.LastReply.UserId, out var user)
            ? user
            : null;

          return new ValueTuple<int, int, DateTime?, string, int?, string?>(
            x.ContentId,
            x.ReplyCount,
            x.LastReply?.CreatedAt,
            lastReplyUser?.Username,
            x.LastReply != null ? (int?)x.LastReply.UserId : null,
            lastReplyUser?.ImageUrl);
        }).ToList();

        likeCounts = await _contentInteractionService.GetLikeCountsAsync(contentIds);

        var now = DateTime.Now;
        entrustMissionContentIds = await _context.EntrustMission
          .AsNoTracking()
          .Where(em => em.IsActive
            && (em.Status == "open" || em.Status == "in_progress")
            && (!em.Deadline.HasValue || em.Deadline.Value >= now)
            && contentIds.Contains(em.ContentId))
          .Select(em => em.ContentId)
          .Distinct()
          .ToHashSetAsync();
      }

      var replyLookup = replyStats.ToDictionary(x => x.ContentId, x => x);
      var excerpts = new Dictionary<int, (string Text, string? Image)>();
      foreach (var c in pageItems)
      {
        excerpts[c.ContentId] = await GetBodyExcerptAsync(c.Body);
      }
      var interactionLookup = await _contentInteractionService.GetUserInteractionLookupAsync(contentIds, userId);

      // 將查詢結果轉成 API 回傳用的 ContentListItemDto
      var items = pageItems.Select(c =>
      {
        replyLookup.TryGetValue(c.ContentId, out var stats);
        likeCounts.TryGetValue(c.ContentId, out var likeCount);
        interactionLookup.TryGetValue(c.ContentId, out var myCategories);
        var excerpt = excerpts[c.ContentId];
        return new ContentListItemDto
        {
          ContentId = c.ContentId,
          ParentContentId = c.ParentContentId,
          UserId = c.UserId,
          Username = c.Username,
          CategoryId = c.CategoryId,
          CategoryName = c.CategoryName,
          Title = c.Title,
          Body = c.Body,
          Type = c.Type,
          CreatedAt = c.CreatedAt,
          ReplyCount = stats.ContentId == 0 ? 0 : stats.ReplyCount,
          LikeCount = likeCount,
          LastReplyTime = stats.ContentId == 0 ? null : stats.LastReplyTime,
          LastReplyUser = stats.ContentId == 0 ? null : stats.LastReplyUser,
          LastReplyUserId = stats.ContentId == 0 ? null : stats.LastReplyUserId,
          PreviewText = BuildPreviewText(c.Title, c.Body, 120),
          PreviewImages = BuildPreviewImages(c.Body, 3),
          PreviewHtml = null,
          HasEntrustMission = entrustMissionContentIds.Contains(c.ContentId),
          Excerpt = excerpt.Text,
          ThumbnailUrl = excerpt.Image,
          AuthorAvatarUrl = string.IsNullOrWhiteSpace(c.AuthorAvatarUrl) ? null : c.AuthorAvatarUrl,
          LastReplyUserAvatarUrl = stats.ContentId == 0 || string.IsNullOrWhiteSpace(stats.LastReplyUserAvatarUrl) ? null : stats.LastReplyUserAvatarUrl,
          MyInteractions = BuildMyInteractions(myCategories)
        };
      }).ToList();

      return new ContentListResponseDto
      {
        Items = items,
        TotalCount = totalCount,
        CurrentPage = page,
        PageSize = pageSize,
        TotalPages = (int)Math.Ceiling(totalCount / (double)pageSize),
        ReplyStatsIncluded = true
      };
    }

    public async Task<ContentDto?> GetContent(int id, int? userId)
    {
      var content = await _context.Content
      .Include(c => c.User)
      .Include(c => c.Category)
      .Where(c => c.ContentId == id && c.IsActive == 1)
      .Select(c => new
      {
        c.ContentId,
        c.ParentContentId,
        c.Title,
        c.Body,
        c.Type,
        c.CreatedAt,
        c.UpdatedAt,
        Username = c.User.Username,
        CategoryName = c.Category.CategoryName,
        c.UserId,
        c.CategoryId
      })
      .FirstOrDefaultAsync();

      if (content == null)
        return null;

      // 計算回覆統計信息
      int replyCount = 0;
      DateTime? lastReplyTime = null;
      string lastReplyUser = null;
      int? lastReplyUserId = null;

      var replyStats = await _context.Content
        .AsNoTracking()
        .Where(c => c.IsActive == 1
          && c.ParentContentId == id
          && new[] { 2, 3, 4 }.Contains(c.Type))
        .OrderByDescending(x => x.CreatedAt)
        .Select(x => new { x.CreatedAt, x.UserId })
        .ToListAsync();

      if (replyStats.Count > 0)
      {
        replyCount = replyStats.Count;
        var lastReply = replyStats.First();
        lastReplyTime = lastReply.CreatedAt;
        lastReplyUserId = lastReply.UserId;

        // 取得最後回覆者的用戶名
        var lastReplyUserData = await _context.User
          .AsNoTracking()
          .Where(u => u.UserId == lastReply.UserId)
          .Select(u => u.Username)
          .FirstOrDefaultAsync();
        lastReplyUser = lastReplyUserData;
      }

      // 互動資訊從 ContentInteraction 資料表彙整
      var interactionLookup = await _contentInteractionService.GetUserInteractionLookupAsync(new[] { id }, userId);
      interactionLookup.TryGetValue(id, out var categories);
      var myInteractions = BuildMyInteractions(categories);
      var likeCount = await _contentInteractionService.GetLikeCountAsync(id);

      return new ContentDto
      {
        ContentId = content.ContentId,
        ParentContentId = content.ParentContentId,
        Title = content.Title,
        Body = content.Body,
        Type = content.Type,
        CreatedAt = (DateTime)content.CreatedAt,
        UpdatedAt = (DateTime)content.UpdatedAt,
        Username = content.Username,
        CategoryName = content.CategoryName,
        UserId = content.UserId,
        CategoryId = content.CategoryId,
        ReplyCount = replyCount,
        LikeCount = likeCount,
        LastReplyTime = lastReplyTime,
        LastReplyUser = lastReplyUser,
        LastReplyUserId = lastReplyUserId,
        MyInteractions = myInteractions
      };
    }

    public async Task<PagedResultDto<ContentDto>> GetChildrenByContentId(int contentId, string? types, int page, int pageSize, int? userId)
    {
      (page, pageSize) = Paging.Normalize(page, pageSize, defaultPageSize: 20);

      var typeFilter = ParseTypes(types);
      if (types != null && typeFilter.Count == 0)
      {
        return new PagedResultDto<ContentDto>
        {
          Items = new List<ContentDto>(),
          TotalCount = 0,
          TotalPages = 0,
          CurrentPage = page,
          PageSize = pageSize
        };
      }

      var query = _context.Content
        .AsNoTracking()
        .Include(c => c.User)
        .Include(c => c.Category)
        .Where(c => c.ParentContentId == contentId && c.IsActive == 1)
        .AsQueryable();

      if (typeFilter.Count > 0)
      {
        query = query.Where(c => typeFilter.Contains(c.Type));
      }

      var totalCount = await query.CountAsync();

      var items = await query
        .OrderByDescending(c => c.CreatedAt)
        .Skip((page - 1) * pageSize)
        .Take(pageSize)
        // 將子回覆資料投影成 ContentDto
        .Select(c => new ContentDto
        {
          ContentId = c.ContentId,
          ParentContentId = c.ParentContentId,
          UserId = c.UserId,
          Username = c.User.Username,
          CategoryId = c.CategoryId,
          CategoryName = c.Category != null ? c.Category.CategoryName : null,
          Title = c.Title,
          Body = c.Body,
          Type = c.Type,
          CreatedAt = (DateTime)c.CreatedAt,
          UpdatedAt = (DateTime)c.UpdatedAt,
          Ishidden = c.IsActive == 2
        })
        .ToListAsync();

      var contentIds = items.Select(item => item.ContentId).ToList();

      // Calculate like counts for each child content
      var likeCounts = new Dictionary<int, int>();
      if (contentIds.Count > 0)
      {
        likeCounts = await _contentInteractionService.GetLikeCountsAsync(contentIds);
      }

      // Populate like counts
      foreach (var item in items)
      {
        likeCounts.TryGetValue(item.ContentId, out var likeCount);
        item.LikeCount = likeCount;
      }

      var interactionLookup = await _contentInteractionService.GetUserInteractionLookupAsync(contentIds, userId);
      foreach (var item in items)
      {
        interactionLookup.TryGetValue(item.ContentId, out var categories);
        item.MyInteractions = BuildMyInteractions(categories);
      }

      return new PagedResultDto<ContentDto>
      {
        Items = items,
        TotalCount = totalCount,
        CurrentPage = page,
        PageSize = pageSize,
        TotalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
      };
    }

    //創立貼文
    // 發文前的檢查（第二次全專案檢查 41）：類型只能是 1～4；主題不能有父文章、要有存在且未停用的分類；
    // 回覆類一定要有父文章，父文章與所屬主題都必須存在且未刪除，父文章的類型要符合 ContentTypes.AllowedParentTypes。
    // 原本都不檢查：可以發出沒有分類的主題、掛在已刪除文章或不存在 ID 底下的回覆（後者撞外鍵 → 500）
    private async Task ValidateNewContentAsync(CreateContentDto dto)
    {
      if (!ContentTypes.IsValid(dto.Type))
        throw new BusinessException("不支援的內容類型");

      if (dto.Type == ContentTypes.Post)
      {
        if (dto.ParentContentId.HasValue)
          throw new BusinessException("主題不能有父文章");
        if (!dto.CategoryId.HasValue)
          throw new BusinessException("請選擇分類");

        // 分類本身與上層分類都不能是停用的（停用分類底下的子分類也不能發新主題）
        bool categoryOk = await _context.ContentCategory.AnyAsync(c => c.ContentCategoryId == dto.CategoryId.Value)
          && !(await CategoryService.GetUnavailableCategoryIdsAsync(_context)).Contains(dto.CategoryId.Value);
        if (!categoryOk)
          throw new BusinessException("分類不存在或已停用");
        return;
      }

      if (!dto.ParentContentId.HasValue)
        throw new BusinessException("回覆必須指定要回覆的文章");

      var parent = await _context.Content
        .AsNoTracking()
        .Where(c => c.ContentId == dto.ParentContentId.Value)
        .Select(c => new { c.Type, c.IsActive, c.ParentContentId })
        .FirstOrDefaultAsync();
      if (parent == null || parent.IsActive != 1)
        throw new BusinessException("要回覆的文章不存在或已刪除");
      if (!ContentTypes.AllowedParentTypes[dto.Type].Contains(parent.Type))
        throw new BusinessException("回覆的類型與要回覆的文章不符");

      // 所屬主題也必須還在（主題刪除後，底下的回文 / 留言不能再回覆）
      var currentId = parent.ParentContentId;
      for (int depth = 0; currentId.HasValue && depth < 10; depth++)
      {
        var ancestor = await _context.Content
          .AsNoTracking()
          .Where(c => c.ContentId == currentId.Value)
          .Select(c => new { c.IsActive, c.ParentContentId })
          .FirstOrDefaultAsync();
        if (ancestor == null || ancestor.IsActive != 1)
          throw new BusinessException("要回覆的文章不存在或已刪除");
        currentId = ancestor.ParentContentId;
      }
    }

    public async Task<Content> CreateContent(CreateContentDto dto)
    {
      await ValidateNewContentAsync(dto);

      int? categoryId = dto.CategoryId;

      // 如果有父內容 ID（回文/留言/留言回覆），則繼承父內容的 CategoryId
      if (dto.ParentContentId.HasValue)
      {
        var parentContent = await _context.Content
          .Where(c => c.ContentId == dto.ParentContentId.Value)
          .Select(c => new { c.CategoryId })
          .FirstOrDefaultAsync();

        if (parentContent != null)
        {
          categoryId = parentContent.CategoryId;
        }
      }

      // 內文寫入檔案後，Body 僅保存檔案路徑
      var bodyUri = await SaveContentBodyAsync(dto.Body);

      var content = new Content
      {
        UserId = dto.UserId,
        CategoryId = categoryId,
        ParentContentId = dto.ParentContentId,
        Title = dto.Title,
        Body = bodyUri,
        Type = dto.Type,
        CreatedAt = DateTime.Now,
        UpdatedAt = DateTime.Now,
        IsActive = 1
      };

      _context.Content.Add(content);
      await _context.SaveChangesAsync();

            // 任務觸發邏輯───────────────────────────────────────────
            /// 1. 原創貼文（每天發一篇文章 200 字以上）
            if (!dto.ParentContentId.HasValue && dto.Type == 1)
            {
                var contentLength = dto.Body?.Length ?? 0;
                if (contentLength >= 200)
                {
                    await TriggerMissionSafelyAsync(dto.UserId, "post");
                }
            }

            // 2. 留言 / 回覆（每天留言 10 次）
            // 條件：有 ParentContentId（不是原創貼文），且 Type 是留言相關類型
            if (dto.ParentContentId.HasValue && new[] { 2, 3, 4 }.Contains(dto.Type))
            {
                // 留言不需要額外字數限制（除非你業務要加）
                // 若要加最低字數，可在此判斷 dto.Body?.Length >= 某值
                await TriggerMissionSafelyAsync(dto.UserId, "comment");
            }
            // ───────────────────────────────────────

            return content;
    }

    // 任務進度是附帶效果：文章已經存好，任務更新失敗只記錄，不讓發文回 500（使用者重試會重複發文）
    private async Task TriggerMissionSafelyAsync(int userId, string actionType)
    {
      try
      {
        await _missionService.TriggerMissionAsync(userId, actionType, 1);
      }
      catch (Exception ex)
      {
        _logger.LogError(ex, "發文後觸發任務失敗 - UserId: {UserId}, Action: {Action}", userId, actionType);
      }
    }

    //修改content
    public async Task<UpdateContentDto?> UpdateContent(int id, UpdateContentDto dto, int currentUserId)
    {
      var content = await _context.Content.FindAsync(id);
      if (content == null) return null;

      // 驗證擁有者；已刪除（IsActive != 1）的文章不能再編輯，與找不到相同（Controller 回 404）
      if (content.UserId != currentUserId || content.IsActive != 1)
      {
        return null;
      }

      var history = new ContentHistory
      {
        ContentId = content.ContentId,
        UserId = content.UserId,
        OldTitle = content.Title,
        OldBody = content.Body,
        CreatedAt = DateTime.Now
      };
      _context.ContentHistory.Add(history);

      // 更新內容時同步覆寫檔案內容
      var bodyUri = await SaveContentBodyAsync(dto.Body);
      var oldBody = content.Body;

      content.Title = dto.Title;
      content.Body = bodyUri;
      content.UpdatedAt = DateTime.Now;

      await _context.SaveChangesAsync();
      // 舊版本只留給後台的修改紀錄，不再公開提供（ContentBodyAccess）
      ContentBodyAccess.Evict(_cache, oldBody);

      return new UpdateContentDto
      {
        Title = content.Title,
        Body = content.Body,
        UpdatedAt = content.UpdatedAt  // 添加更新時間
      };
    }

    public async Task<bool> DeleteContent(int id, int currentUserId)
    {
      var content = await _context.Content.FindAsync(id);
      if (content == null) return false;

      // 添加權限檢查
      if (content.UserId != currentUserId)
      {
        return false; // 不是作者，無權刪除
      }

      // 主題還有徵求中的委託時不能刪除：刪除後委託仍是徵求中、預扣的點數會卡住（沒有截止日期的委託永遠不會過期退款）。
      // 不在這裡自動退款：已有其他會員回覆的委託不能取消（取消規則見 EntrustMissionService），刪除文章不能成為繞過的方式
      if (await _context.EntrustMission.AnyAsync(em => em.ContentId == id && em.IsActive && em.Status == "open"))
      {
        throw new BusinessException("此主題有徵求中的委託，請先到「我的任務」取消委託後再刪除");
      }

      content.IsActive = 2;
      content.UpdatedAt = DateTime.Now;
      await _context.SaveChangesAsync();
      ContentBodyAccess.Evict(_cache, content.Body); // 刪除後內文檔不再公開提供
      return true;
    }

    public async Task<object> GetUserContents(int userId, IEnumerable<int>? types, int page, int pageSize, int? viewerId = null)
    {
      (page, pageSize) = Paging.Normalize(page, pageSize, defaultPageSize: 10);

      var typeList = types?.Distinct().ToList();
      if (types != null && (typeList == null || typeList.Count == 0))
      {
        return new
        {
          items = new List<ContentDto>(),
          totalCount = 0,
          page,
          pageSize,
          totalPages = 0
        };
      }

      var query = _context.Content
        .Include(c => c.User)
        .Include(c => c.Category)
        .Where(c => c.UserId == userId && c.IsActive == 1)
        .OrderByDescending(c => c.CreatedAt)
        .AsQueryable();

      if (typeList != null && typeList.Count > 0)
      {
        query = query.Where(c => typeList.Contains(c.Type));
      }

      var totalCount = await query.CountAsync();

      var items = await query
        .Skip((page - 1) * pageSize)
        .Take(pageSize)
        .Select(c => new ContentDto
        {
          ContentId = c.ContentId,
          ParentContentId = c.ParentContentId,
          UserId = c.UserId,
          Username = c.User.Username,
          CategoryId = c.CategoryId,
          CategoryName = c.Category != null ? c.Category.CategoryName : null,
          Title = c.Title,
          Body = c.Body,
          Type = c.Type,
          CreatedAt = (DateTime)c.CreatedAt,
          UpdatedAt = (DateTime)c.UpdatedAt,
          Ishidden = c.IsActive == 2 ? true : false
        })
        .ToListAsync();

      if (viewerId > 0 && items.Count > 0)
      {
        var interactionLookup = await _contentInteractionService.GetUserInteractionLookupAsync(items.Select(item => item.ContentId), viewerId);
        foreach (var item in items)
        {
          interactionLookup.TryGetValue(item.ContentId, out var categories);
          item.MyInteractions = BuildMyInteractions(categories);
        }
      }

      return new
      {
        items,
        totalCount,
        page,
        pageSize,
        totalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
      };
    }

    public async Task<object> GetUserInteractedContents(int userId, int? interactionCategoryId, IEnumerable<string> interactionCategoryNames, int page, int pageSize)
    {
      (page, pageSize) = Paging.Normalize(page, pageSize, defaultPageSize: 10);

      var resolvedCategoryId = interactionCategoryId;
      if (!resolvedCategoryId.HasValue)
      {
        var normalizedNames = interactionCategoryNames
          .Where(name => !string.IsNullOrWhiteSpace(name))
          .Select(name => name.Trim().ToLowerInvariant())
          .Distinct()
          .ToList();

        if (normalizedNames.Count > 0)
        {
          resolvedCategoryId = await _context.InteractionCategory
            .Where(ic => normalizedNames.Contains(ic.Name.ToLower()))
            .Select(ic => (int?)ic.InteractionCategoryId)
            .FirstOrDefaultAsync();
        }
      }

      if (!resolvedCategoryId.HasValue)
      {
        return new
        {
          items = new List<ContentDto>(),
          totalCount = 0,
          page,
          pageSize,
          totalPages = 0
        };
      }

      var query = _context.Content
        .Include(c => c.User)
        .Include(c => c.Category)
        .Where(c => c.IsActive == 1)
        .Where(c => _context.ContentInteraction.Any(ci => ci.ContentId == c.ContentId && ci.UserId == userId && ci.CategoryId == resolvedCategoryId.Value))
        .OrderByDescending(c => c.CreatedAt);

      var totalCount = await query.CountAsync();

      var items = await query
        .Skip((page - 1) * pageSize)
        .Take(pageSize)
        .Select(c => new ContentDto
        {
          ContentId = c.ContentId,
          ParentContentId = c.ParentContentId,
          UserId = c.UserId,
          Username = c.User.Username,
          CategoryId = c.CategoryId,
          CategoryName = c.Category != null ? c.Category.CategoryName : null,
          Title = c.Title,
          Body = c.Body,
          Type = c.Type,
          CreatedAt = (DateTime)c.CreatedAt,
          UpdatedAt = (DateTime)c.UpdatedAt,
          Ishidden = c.IsActive == 2 ? true : false
        })
        .ToListAsync();

      return new
      {
        items,
        totalCount,
        page,
        pageSize,
        totalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
      };
    }

    /// <summary>
    /// 列表卡片的摘要與縮圖。內文檔只會新增不會修改（編輯時寫新檔），所以以檔案路徑為鍵快取；檔案讀不到時摘要為空字串
    /// </summary>
    private async Task<(string Text, string? Image)> GetBodyExcerptAsync(string? body)
    {
      if (!IsBodyPath(body)) return ContentExcerpt.FromHtml(body);

      var cacheKey = "content-excerpt:" + body;
      if (_cache != null && _cache.TryGetValue(cacheKey, out (string Text, string? Image) cached)) return cached;

      string? html = null;
      try
      {
        html = await _storage.ReadTextAsync(UploadFolders.ContentBodies, body!);
      }
      catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
      {
        _logger.LogWarning(ex, "讀取內文檔失敗：{Body}", body);
      }

      var result = ContentExcerpt.FromHtml(html);
      if (html != null)
      {
        _cache?.Set(cacheKey, result, new MemoryCacheEntryOptions { SlidingExpiration = TimeSpan.FromHours(6) });
      }
      return result;
    }

    private async Task<string> SaveContentBodyAsync(string htmlBody)
    {
      // 內文存成 HTML 檔（UploadStorage，網站目錄外），資料庫只存網址 /contents/xxx.html
      var fileName = $"content-{Guid.NewGuid():N}.html";
      return await _storage.SaveTextAsync(UploadFolders.ContentBodies, fileName, htmlBody);
    }

    private static List<int> ParseTypes(string? types)
    {
      if (string.IsNullOrWhiteSpace(types))
      {
        return new List<int>();
      }

      return types
        .Split(',', StringSplitOptions.RemoveEmptyEntries)
        .Select(value => int.TryParse(value.Trim(), out var parsed) ? (int?)parsed : null)
        .Where(value => value.HasValue)
        .Select(value => value.Value)
        .Distinct()
        .ToList();
    }

    private static bool IsBodyPath(string body)
      => !string.IsNullOrWhiteSpace(body) && body.StartsWith("/contents/", StringComparison.OrdinalIgnoreCase);

    private static string BuildPreviewText(string title, string body, int maxLength)
    {
      if (IsBodyPath(body))
      {
        return title ?? string.Empty;
      }

      var stripped = Regex.Replace(body ?? string.Empty, "<.*?>", string.Empty).Trim();
      if (string.IsNullOrWhiteSpace(stripped))
      {
        return title ?? string.Empty;
      }

      return stripped.Length <= maxLength ? stripped : stripped[..maxLength];
    }

    private static List<string> BuildPreviewImages(string body, int maxImages)
    {
      if (IsBodyPath(body) || string.IsNullOrWhiteSpace(body))
      {
        return new List<string>();
      }

      var matches = Regex.Matches(body, "<img[^>]+src\\s*=\\s*['\"](?<src>[^'\"]+)['\"]", RegexOptions.IgnoreCase);
      return matches
        .Select(match => match.Groups["src"].Value)
        .Where(value => !string.IsNullOrWhiteSpace(value))
        .Distinct()
        .Take(maxImages)
        .ToList();
    }

    internal static MyInteractionsDto BuildMyInteractions(IReadOnlyCollection<int> categories)
    {
      var categorySet = categories ?? new List<int>();
      var interactions = new MyInteractionsDto
      {
        Like = categorySet.Contains(1),
        Hide = categorySet.Contains(2),
        Bookmark = categorySet.Contains(3),
        Report = categorySet.Contains(4),
        Categories = categorySet.OrderBy(value => value).ToList()
      };

      foreach (var categoryId in categorySet)
      {
        var key = categoryId.ToString();
        if (interactions.Map.ContainsKey(key))
        {
          interactions.Map[key] = true;
        }
      }

      return interactions;
    }
  }
}
