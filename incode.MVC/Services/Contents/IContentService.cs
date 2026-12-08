
namespace incode.MVC.Services.Contents
{
  public interface IContentService
  {
    Task<ContentListResponseDto> GetContents(int? categoryId, int page, int pageSize, int? userId, string? keyword, string? types, string? sortBy);
    Task<ContentDto?> GetContent(int id, int? userId);
    Task<Content> CreateContent(CreateContentDto dto);
    Task<UpdateContentDto?> UpdateContent(int id, UpdateContentDto dto, int currentUserId);
    Task<bool> DeleteContent(int id, int currentUserId);
    Task<PagedResultDto<ContentDto>> GetChildrenByContentId(int contentId, string? types, int page, int pageSize, int? userId);
    /// <summary>某位會員公開中的內容（由新到舊）；有 viewerId 時一併回傳該登入者對每篇的互動（MyInteractions）</summary>
    Task<object> GetUserContents(int userId, IEnumerable<int>? types, int page, int pageSize, int? viewerId = null);
    Task<object> GetUserInteractedContents(int userId, int? interactionCategoryId, IEnumerable<string> interactionCategoryNames, int page, int pageSize);
  }
}
