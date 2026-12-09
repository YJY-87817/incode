using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace incode.MVC.ApiControllers.Contents
{
  // ContentInteraction API
  // 基礎 URI: https://localhost:7190/api/contentinteractionapi
  // 所有端點都以此基礎 URI 開頭
  [ApiController]
  [Route("api/[controller]")]
  public class ContentInteractionApiController : ControllerBase
  {
    private readonly IContentInteractionService _contentInteractionService;

    public ContentInteractionApiController(IContentInteractionService contentInteractionService)
    {
      _contentInteractionService = contentInteractionService;
    }

    // 新增或切換互動（Toggle）
    // 同一個 content + user + category 按一次新增，再按一次移除
    // 不同互動類別彼此不互斥，可同時存在
    // POST https://localhost:7190/api/contentinteractionapi
    // Request Body:
    // {
    //   "interactionCategoryId": 1,  // 互動分類ID (1=讚, 2=收藏等)
    //   "contentId": 5               // 內容ID
    // }
    // Response: { message, isRemoved, data } 
    // - isRemoved=true 表示移除互動，isRemoved=false 表示新增互動
    // 需要登入，使用者ID自動從Claims取得
    // 範例: POST https://localhost:7190/api/contentinteractionapi
    [HttpPost]
    [Authorize]
    public async Task<IActionResult> AddOrUpdateInteraction([FromBody] CreateContentInteractionDto dto)
    {
      if (!ModelState.IsValid)
        return BadRequest(ModelState);

      // 從Claims 中取得當前使用者 ID
      var userId = User.GetId();
      if (userId == 0)
        return Unauthorized(new { message = "無法取得使用者ID" });

      // 驗證 ContentId 和 InteractionCategoryId
      if (dto.ContentId <= 0 || dto.InteractionCategoryId <= 0)
        return BadRequest(new { message = "ContentId 和 InteractionCategoryId 必須大於 0" });

      // 設定 userId，確保使用者只能互動自己的操作
      dto.UserId = userId;

      // 寫入/移除互動交由 ContentInteractionService 處理（只接受會員可設定的分類）
      var result = await _contentInteractionService.AddOrUpdateInteraction(dto);
      if (!result.Ok)
        return StatusCode(result.Code, new { message = result.Message });

      // 回傳新增互動或是移除互動
      return Ok(new
      {
        message = result.Message,
        isRemoved = result.Data == null,
        data = result.Data
      });
    }

    // 原本的 DELETE api/contentinteractionapi/{contentId}/{userId}/{interactionCategoryId} 沒有登入檢查、
    // userId 由網址指定（任何人都能刪除別人的互動，包含最佳解答紀錄），且前端沒有使用，已移除；取消互動請用 POST 切換

    // 指定最佳解答
    // POST https://localhost:7190/api/contentinteractionapi/best-answer
    [HttpPost("best-answer")]
    [Authorize]
    public async Task<IActionResult> SelectBestAnswer([FromBody] SelectBestAnswerDto dto)
    {
      if (!ModelState.IsValid)
        return BadRequest(ModelState);

      var userId = User.GetId();
      if (userId <= 0)
        return Unauthorized(new { message = "無法取得使用者ID" });

      if (dto.EntrustMissionId <= 0 || dto.ContentId <= 0)
        return BadRequest(new { message = "EntrustMissionId 和 ContentId 必須大於 0" });

      // 最佳解答流程由 ContentInteractionService 處理（含點數與任務狀態）
      var result = await _contentInteractionService.SelectBestAnswerAsync(dto.EntrustMissionId, dto.ContentId, userId);

      if (!result.Ok)
      {
        return result.Code switch
        {
          400 => BadRequest(result),
          401 => Unauthorized(result),
          403 => StatusCode(403, result),
          404 => NotFound(result),
          409 => Conflict(result),
          _ => StatusCode(500, result)
        };
      }

      return Ok(result);
    }

    // 舊版論壇使用的查詢端點已移除（修正紀錄 69）：GET content/{id}、user/{id}、category、stats/{id}、best-answer/{id}、best-answer?、
    // 以及依條件查詢互動的 GET api/contentinteractionapi。新版討論串以 GET api/ThreadApi 一次取得讚數、登入者自己的互動與最佳解答
  }
}
