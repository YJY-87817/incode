using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using System;


namespace incode.MVC.ApiControllers.Contents
{
  [ApiController]
  [Route("api/[controller]")]
  public class ContentApiController : ControllerBase
  {
    private readonly IContentService _contentService;
    private readonly IContentEntrustMissionService _contentEntrustMissionService;
    private readonly IPointLogService _pointLogService;
    private readonly ILogger<ContentApiController> _logger;
    private readonly UploadQuota _quota;

    public ContentApiController(IContentService contentService, IContentEntrustMissionService contentEntrustMissionService, IPointLogService pointLogService, ILogger<ContentApiController> logger,
      UploadQuota quota)
    {
      _quota = quota;
      _contentService = contentService;
      _contentEntrustMissionService = contentEntrustMissionService;
      _pointLogService = pointLogService;
      _logger = logger;
    }

    //所有content
    //https://localhost:7190/api/ContentApi
    [HttpGet]
    public async Task<IActionResult> GetContents([FromQuery] int? categoryId, [FromQuery] string? keyword, [FromQuery] string? types, [FromQuery] string? sortBy, [FromQuery] int page = 1, [FromQuery] int pageSize = 10)
    {
      var userId = User.GetId();
      // 查詢條件與分頁交給 ContentService 統一處理
      var result = await _contentService.GetContents(categoryId, page, pageSize, userId > 0 ? userId : null, keyword, types, sortBy);
      return Ok(result);
    }

    // 取得單個content詳細資料
    // GET https://localhost:7190/api/ContentApi/{id}
    [HttpGet("{id}")]
    public async Task<IActionResult> GetContent(int id)
    {
      var userId = User.GetId();
      // 從 ContentService 取得完整內容與互動資料
      var content = await _contentService.GetContent(id, userId > 0 ? userId : null);
      if (content == null) return NotFound(new { message = "找不到此內容" });
      return Ok(content);
    }

    // 創立新的貼文
    // POST https://localhost:7190/api/ContentApi
    // Body: CreateContentDto
    [HttpPost]
    [Authorize] // 原本被註解掉，未登入時以 UserId 0 寫入而 500；現在未登入回 401
    [EnableRateLimiting(RateLimitPolicies.ContentWrite)]
    public async Task<IActionResult> CreateContent([FromBody] CreateContentDto dto)
    {
      //這行可以取得當下登入的user所有資料
      var userId = User.GetId();
      if (userId <= 0) return Unauthorized(new { message = "請先登入" });
      dto.UserId = userId;

      if (!ModelState.IsValid) return BadRequest(ModelState);
      if (!_quota.TryConsume(userId, UploadQuota.TextBytes(dto.Body))) return QuotaExceeded();
      // 建立貼文資料交由 ContentService 處理寫入（類型、父文章、分類不合法時丟 BusinessException）
      try
      {
        var content = await _contentService.CreateContent(dto);
        return CreatedAtAction(nameof(GetContent), new { id = content.ContentId }, content);
      }
      catch (BusinessException ex)
      {
        return BadRequest(new { message = ex.Message });
      }
    }

    // 創立新的貼文並視情況新增委託任務
    // POST https://localhost:7190/api/ContentApi/with-entrust-mission
    // Body: CreateContentWithEntrustMissionDto
    [HttpPost("with-entrust-mission")]
    [EnableRateLimiting(RateLimitPolicies.ContentWrite)]
    public async Task<IActionResult> CreateContentWithEntrustMission([FromBody] CreateContentWithEntrustMissionDto dto)
    {
      var userId = User.GetId();
      if (userId <= 0)
      {
        return Unauthorized(new { message = "請先登入" });
      }

      if (!ModelState.IsValid) return BadRequest(ModelState);
      if (!_quota.TryConsume(userId, UploadQuota.TextBytes(dto.Body))) return QuotaExceeded();

      // 同步建立貼文與委託任務，由 ContentEntrustMissionService 負責流程
      var result = await _contentEntrustMissionService.CreateContentWithEntrustMissionAsync(dto, userId);
      if (!result.Ok)
      {
        return StatusCode(result.Code, result);
      }

      return CreatedAtAction(nameof(GetContent), new { id = result.Data?.Content.ContentId }, result);
    }

    // 更新content內容
    // PUT https://localhost:7190/api/ContentApi/{id}
    // Body: UpdateContentDto
    // 需要登入，且只能更新自己的content
    [HttpPut("{id}")]
    [EnableRateLimiting(RateLimitPolicies.ContentWrite)]
    public async Task<IActionResult> UpdateContent(int id, [FromBody] UpdateContentDto dto)
    {
      //這行可以取得當下登入的user所有資料
      var currentUserId = User.GetId();
      //int.Parse(User.Claims.FirstOrDefault().Value);

      // 每次編輯都會寫一個新的內文檔（舊版本留給修改紀錄），計入每小時的寫入量
      if (currentUserId > 0 && !_quota.TryConsume(currentUserId, UploadQuota.TextBytes(dto.Body))) return QuotaExceeded();

      // 更新流程交給 ContentService 做權限與歷史紀錄處理
      var updated = await _contentService.UpdateContent(id, dto, currentUserId);
      if (updated == null) return NotFound(new { message = "找不到此內容" });
      return Ok(updated);
    }

    // 超過每小時的寫入量上限（UploadQuota，第三次全專案檢查 50）
    private IActionResult QuotaExceeded()
      => StatusCode(StatusCodes.Status429TooManyRequests, new { message = _quota.ExceededMessage });

    // 軟刪除content
    // DELETE https://localhost:7190/api/ContentApi/{id}
    // 需要登入，且只能刪除自己的content
    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteContent(int id)
    {
      var currentUserId = User.GetId();
      if (currentUserId <= 0)
      {
        return Unauthorized(new { message = "請先登入" });
      }

      // 由 ContentService 執行軟刪除與權限檢查
      bool success;
      try
      {
        success = await _contentService.DeleteContent(id, currentUserId);
      }
      catch (BusinessException ex)
      {
        // 主題有徵求中的委託
        return Conflict(new { message = ex.Message });
      }
      if (!success) return NotFound(new { message = "找不到此內容或無權限刪除" });
      return Ok(new { message = "刪除成功" });
    }

    // 原本的 GET api/ContentApi/{id}/comments（全部回覆）實際上被分頁上限默默截在 100 筆，前端也沒有使用，已移除；
    // 請用下面的 children 分頁取得（第三次全專案檢查 54）

    // 取得指定content的子回覆 (分頁)
    // GET https://localhost:7190/api/ContentApi/{id}/children?types=2,3&page=1&pageSize=20
    [HttpGet("{id}/children")]
    public async Task<IActionResult> GetChildrenByContentId(int id, [FromQuery] string? types, [FromQuery] int page = 1, [FromQuery] int pageSize = 20)
    {
      var userId = User.GetId();
      // 子回覆分頁與互動資料由 ContentService 組合
      var result = await _contentService.GetChildrenByContentId(id, types, page, pageSize, userId > 0 ? userId : null);
      return Ok(result);
    }

    // 取得當前登入使用者的所有貼文 (type=1)
    // GET https://localhost:7190/api/ContentApi/me/posts?page=1&pageSize=10
    // 需要登入
    // 取得某位會員公開中的主題（個人頁用，不需登入），依建立時間由新到舊；登入時 myInteractions 為登入者自己的互動（收藏狀態）
    // GET https://localhost:7190/api/ContentApi/user/{userId}/posts?page=1&pageSize=12
    [HttpGet("user/{userId:int}/posts")]
    public async Task<IActionResult> GetUserPosts(int userId, [FromQuery] int page = 1, [FromQuery] int pageSize = 12)
    {
      var viewerId = User.GetId();
      var result = await _contentService.GetUserContents(userId, new[] { ContentTypes.Post }, page, pageSize, viewerId > 0 ? viewerId : null);
      return Ok(result);
    }

    [HttpGet("me/posts")]
    public async Task<IActionResult> GetMyPosts([FromQuery] int page = 1, [FromQuery] int pageSize = 10)
    {
      var userId = User.GetId();
      if (userId <= 0) return Unauthorized(new { message = "無法取得使用者ID" });

      // 交由 ContentService 依 type 篩選使用者貼文
      var result = await _contentService.GetUserContents(userId, new[] { 1 }, page, pageSize);
      
      // 轉換為包含舊欄位的格式以保持向下相容
      var resultObj = result as dynamic;
      return Ok(new
      {
        userId,
        type = 1,
        items = resultObj.items,
        count = resultObj.totalCount,
        totalCount = resultObj.totalCount,
        page = resultObj.page,
        pageSize = resultObj.pageSize,
        totalPages = resultObj.totalPages
      });
    }

    // 取得當前登入使用者的所有回覆 (type=2)
    // GET https://localhost:7190/api/ContentApi/me/replies?page=1&pageSize=10
    // 需要登入
    [HttpGet("me/replies")]
    public async Task<IActionResult> GetMyReplies([FromQuery] int page = 1, [FromQuery] int pageSize = 10)
    {
      var userId = User.GetId();
      if (userId <= 0) return Unauthorized(new { message = "無法取得使用者ID" });

      // 交由 ContentService 依 type 篩選使用者回覆
      var result = await _contentService.GetUserContents(userId, new[] { 2 }, page, pageSize);
      
      var resultObj = result as dynamic;
      return Ok(new
      {
        userId,
        type = 2,
        items = resultObj.items,
        count = resultObj.totalCount,
        totalCount = resultObj.totalCount,
        page = resultObj.page,
        pageSize = resultObj.pageSize,
        totalPages = resultObj.totalPages
      });
    }

    // 取得當前登入使用者的所有評論 (type=3,4)
    // GET https://localhost:7190/api/ContentApi/me/comments?page=1&pageSize=10
    // 需要登入
    [HttpGet("me/comments")]
    public async Task<IActionResult> GetMyComments([FromQuery] int page = 1, [FromQuery] int pageSize = 10)
    {
      var userId = User.GetId();
      if (userId <= 0) return Unauthorized(new { message = "無法取得使用者ID" });

      // 交由 ContentService 依 type 篩選使用者評論
      var result = await _contentService.GetUserContents(userId, new[] { 3, 4 }, page, pageSize);
      
      var resultObj = result as dynamic;
      return Ok(new
      {
        userId,
        type = new[] { 3, 4 },
        items = resultObj.items,
        count = resultObj.totalCount,
        totalCount = resultObj.totalCount,
        page = resultObj.page,
        pageSize = resultObj.pageSize,
        totalPages = resultObj.totalPages
      });
    }

    // 取得當前登入使用者按讚的所有content
    // GET https://localhost:7190/api/ContentApi/me/liked-contents?page=1&pageSize=10
    // 需要登入
    [HttpGet("me/liked-contents")]
    public async Task<IActionResult> GetMyLikedContents([FromQuery] int page = 1, [FromQuery] int pageSize = 10)
    {
      var userId = User.GetId();
      if (userId <= 0) return Unauthorized(new { message = "無法取得使用者ID" });

      // 交由 ContentService 查詢互動類別為 like 的內容
      var result = await _contentService.GetUserInteractedContents(userId, InteractionCategoryIds.Like, new[] { "like" }, page, pageSize);
      
      var resultObj = result as dynamic;
      return Ok(new
      {
        userId,
        interactionCategoryId = InteractionCategoryIds.Like,
        items = resultObj.items,
        count = resultObj.totalCount,
        totalCount = resultObj.totalCount,
        page = resultObj.page,
        pageSize = resultObj.pageSize,
        totalPages = resultObj.totalPages
      });
    }

    // 取得當前登入使用者收藏的所有content
    // GET https://localhost:7190/api/ContentApi/me/bookmarked-contents?page=1&pageSize=10
    // 需要登入
    [HttpGet("me/bookmarked-contents")]
    public async Task<IActionResult> GetMyBookmarkedContents([FromQuery] int page = 1, [FromQuery] int pageSize = 10)
    {
      var userId = User.GetId();
      if (userId <= 0) return Unauthorized(new { message = "無法取得使用者ID" });

      // 交由 ContentService 查詢互動類別為 bookmark 的內容
      // 原本寫成 2（隱藏），「我的收藏」顯示的是隱藏的文章
      var result = await _contentService.GetUserInteractedContents(userId, InteractionCategoryIds.Bookmark, new[] { "bookmark" }, page, pageSize);
      
      var resultObj = result as dynamic;
      return Ok(new
      {
        userId,
        interactionCategoryId = InteractionCategoryIds.Bookmark,
        items = resultObj.items,
        count = resultObj.totalCount,
        totalCount = resultObj.totalCount,
        page = resultObj.page,
        pageSize = resultObj.pageSize,
        totalPages = resultObj.totalPages
      });
    }

        // 打賞貼文
        // POST https://localhost:7190/api/ContentApi/{id}/tip
        [HttpPost("{id}/tip")]
        [Authorize]
        public async Task<IActionResult> TipContent(int id, [FromBody] TipContentDto dto)
        {
            var fromUserId = User.GetId();
            if (fromUserId <= 0)
                return Unauthorized(new { message = "請先登入" });

            if (dto == null || dto.Amount <= 0)
                return BadRequest(new { message = "打賞點數必須大於 0" });

            var content = await _contentService.GetContent(id,fromUserId);
            if (content == null)
                return NotFound(new { message = "找不到此內容" });

            if (content.UserId == fromUserId)
                return BadRequest(new { message = "不能打賞自己" });

            try
            {
                await _pointLogService.TipAsync(
                    fromUserId,
                    content.UserId,
                    id,
                    dto.Amount
                );

                return Ok(new
                {
                    message = "打賞成功",
                    amount = dto.Amount,
                    toUserId = content.UserId,
                    contentId = id
                });
            }
            catch (BusinessException ex)
            {
                // 點數不足等業務規則：訊息可以直接給使用者
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "打賞失敗 - ContentId: {ContentId}, FromUserId: {FromUserId}", id, fromUserId);
                return StatusCode(500, new { message = "打賞失敗，請稍後再試" });
            }
        }
    }
}
