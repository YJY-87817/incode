namespace incode.MVC.Dtos.Contents
{
  public class ContentListItemDto
  {
    public int ContentId { get; set; }
    public int? ParentContentId { get; set; }
    public int UserId { get; set; }
    public string Username { get; set; }
    public int? CategoryId { get; set; }
    public string CategoryName { get; set; }
    public string Title { get; set; }
    public string Body { get; set; }
    public int? Type { get; set; }
    public DateTime? CreatedAt { get; set; }
    public int ReplyCount { get; set; }
    public int LikeCount { get; set; }
    public DateTime? LastReplyTime { get; set; }
    public string LastReplyUser { get; set; }
    public int? LastReplyUserId { get; set; }
    public string PreviewText { get; set; }
    public List<string> PreviewImages { get; set; } = new();
    public string PreviewHtml { get; set; }
    public bool HasEntrustMission { get; set; }
    /// <summary>內文的純文字摘要（最多 ContentExcerpt.MaxLength 字），列表卡片用</summary>
    public string Excerpt { get; set; } = "";
    /// <summary>內文第一張圖片（站內路徑或 http(s) 網址），沒有圖片為 null</summary>
    public string? ThumbnailUrl { get; set; }
    public string? AuthorAvatarUrl { get; set; }
    public string? LastReplyUserAvatarUrl { get; set; }
    public MyInteractionsDto MyInteractions { get; set; } = new();
  }
}
