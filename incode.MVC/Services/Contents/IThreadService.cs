namespace incode.MVC.Services.Contents
{
  /// <summary>新版討論串頁的查詢（只讀公開中的內容）</summary>
  public interface IThreadService
  {
    /// <summary>主題與委託摘要；不存在、不是主題或不是公開中時回傳 null</summary>
    Task<ThreadDetailDto?> GetThreadAsync(int topicId, int? viewerId);

    /// <summary>
    /// 某篇內容底下指定類型的子內容（分頁）：主題 → 回文 / 留言、回文 → 留言、留言 → 留言回覆。
    /// 父內容不存在 / 不是公開中，或類型不能掛在父內容底下時回傳 null
    /// </summary>
    /// <summary>某篇公開中的內容所屬的主題、回文與頁碼；內容或主題不是公開中時回傳 null</summary>
    Task<ThreadLocationDto?> LocateAsync(int contentId, int pageSize);

    Task<PagedResultDto<ThreadPostDto>?> GetPostsAsync(int parentId, int type, int page, int pageSize, bool newestFirst, int? viewerId);
  }
}
