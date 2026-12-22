namespace incode.MVC.Dtos.Contents
{
  /// <summary>
  /// 新版討論串頁的一篇內容（主題、回文、留言、留言回覆）：內文 HTML 直接附在回應中（原本前端要另外逐篇下載內文檔），
  /// 並附上作者大頭貼、讚數、登入者自己的互動與下一層的數量
  /// </summary>
  public class ThreadPostDto
  {
    public int ContentId { get; set; }
    public int? ParentContentId { get; set; }
    public int Type { get; set; }
    public int UserId { get; set; }
    public string Username { get; set; } = "";
    public string? AuthorAvatarUrl { get; set; }
    public string Title { get; set; } = "";
    /// <summary>內文 HTML（未過濾，前端顯示前以 DOMPurify 過濾）；內文檔讀不到時為 null</summary>
    public string? BodyHtml { get; set; }
    public DateTime? CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
    public int LikeCount { get; set; }
    /// <summary>直接的回文數（只有主題有）</summary>
    public int ReplyCount { get; set; }
    /// <summary>直接的留言數：主題 / 回文底下的留言，留言底下的留言回覆</summary>
    public int CommentCount { get; set; }
    public MyInteractionsDto MyInteractions { get; set; } = new();
  }

  /// <summary>主題的委託（只列徵求中 / 進行中 / 已結案等狀態的摘要，詳情在任務頁）</summary>
  public class ThreadEntrustDto
  {
    public int EntrustMissionId { get; set; }
    public int UserId { get; set; }
    public string Title { get; set; } = "";
    public int RewardPoints { get; set; }
    public string Status { get; set; } = "";
    public DateTime? Deadline { get; set; }
    public int? BestContentId { get; set; }
  }

  /// <summary>某篇內容在討論串中的位置（舊連結 /forum/{回文或留言 ID} 導向所屬主題）</summary>
  public class ThreadLocationDto
  {
    public int TopicId { get; set; }
    /// <summary>所屬的回文（內容本身是回文，或是回文底下的留言 / 留言回覆）；直接掛在主題底下的留言為 null</summary>
    public int? ReplyId { get; set; }
    /// <summary>所屬的留言（內容本身是留言，或是留言底下的留言回覆）；主題與回文為 null</summary>
    public int? CommentId { get; set; }
    /// <summary>回文在「由舊到新」排序中的頁碼（沒有回文時為 1）</summary>
    public int Page { get; set; } = 1;
  }

  public class ThreadDetailDto
  {
    public ThreadPostDto Topic { get; set; } = new();
    public int? CategoryId { get; set; }
    public string? CategoryName { get; set; }
    public ThreadEntrustDto? EntrustMission { get; set; }
  }
}
