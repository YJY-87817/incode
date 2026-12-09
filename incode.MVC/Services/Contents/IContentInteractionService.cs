
namespace incode.MVC.Services.Contents
{
  public interface IContentInteractionService
  {
    /// <summary>
    /// 新增或移除互動（Toggle）：已有該互動 -> 刪除（Data 為 null）；沒有 -> 新增（Data 為新增的互動）。
    /// 只接受 InteractionCategoryIds.MemberToggleable 的分類，其他回 400；內容不存在回 404
    /// </summary>
    Task<ResultDTO<ContentInteractionDto?>> AddOrUpdateInteraction(CreateContentInteractionDto dto);

    Task<Dictionary<int, HashSet<int>>> GetUserInteractionLookupAsync(IEnumerable<int> contentIds, int? userId);

    Task<Dictionary<int, int>> GetLikeCountsAsync(IEnumerable<int> contentIds);

    Task<int> GetLikeCountAsync(int contentId);

    Task<ResultDTO> SelectBestAnswerAsync(int entrustMissionId, int contentId, int selectorUserId);
  }
}
