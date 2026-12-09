using Microsoft.AspNetCore.Mvc;

namespace incode.MVC.ApiControllers.Contents
{
  /// <summary>新版討論串頁（不需登入；登入時 myInteractions 為登入者自己的互動）。回應為 ResultDTO，資料在 data</summary>
  [ApiController]
  [Route("api/[controller]")]
  public class ThreadApiController : ControllerBase
  {
    private readonly IThreadService _threadService;

    public ThreadApiController(IThreadService threadService)
    {
      _threadService = threadService;
    }

    // 主題（含內文 HTML）與委託摘要
    // GET api/ThreadApi/{id}
    [HttpGet("{id:int}")]
    public async Task<ActionResult<ResultDTO<ThreadDetailDto>>> GetThread(int id)
    {
      var thread = await _threadService.GetThreadAsync(id, ViewerId());
      return this.ToActionResult(thread == null
        ? ResultDTO<ThreadDetailDto>.Failure("找不到此主題", 404)
        : ResultDTO<ThreadDetailDto>.Success(thread));
    }

    // 某篇內容底下的回文 / 留言 / 留言回覆（type：2 回文、3 留言、4 留言回覆）
    // GET api/ThreadApi/{id}/posts?type=2&page=1&pageSize=20&order=oldest|newest
    [HttpGet("{id:int}/posts")]
    public async Task<ActionResult<ResultDTO<PagedResultDto<ThreadPostDto>>>> GetPosts(int id, [FromQuery] int type, [FromQuery] int page = 1, [FromQuery] int pageSize = 20, [FromQuery] string? order = null)
    {
      var newestFirst = string.Equals(order, "newest", StringComparison.OrdinalIgnoreCase);
      var result = await _threadService.GetPostsAsync(id, type, page, pageSize, newestFirst, ViewerId());
      return this.ToActionResult(result == null
        ? ResultDTO<PagedResultDto<ThreadPostDto>>.Failure("找不到此內容", 404)
        : ResultDTO<PagedResultDto<ThreadPostDto>>.Success(result));
    }

    // 某篇內容（主題 / 回文 / 留言 / 留言回覆）所屬的主題與回文頁碼：舊連結 /forum/{ID} 不一定是主題
    // GET api/ThreadApi/locate/{contentId}?pageSize=20
    [HttpGet("locate/{contentId:int}")]
    public async Task<ActionResult<ResultDTO<ThreadLocationDto>>> Locate(int contentId, [FromQuery] int pageSize = 20)
    {
      var location = await _threadService.LocateAsync(contentId, pageSize);
      return this.ToActionResult(location == null
        ? ResultDTO<ThreadLocationDto>.Failure("找不到此內容", 404)
        : ResultDTO<ThreadLocationDto>.Success(location));
    }

    private int? ViewerId()
    {
      var userId = User.GetId();
      return userId > 0 ? userId : null;
    }
  }
}
