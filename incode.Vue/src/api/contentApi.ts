import apiClient from "@/api/request";
import type { MessageResponse, ResultDto } from "@/types/api";
import type {
  ContentChildrenQuery,
  ContentChildrenResponse,
  ContentDto,
  ContentListQuery,
  ContentListResponse,
  CreateContentPayload,
  CreateContentWithEntrustMissionPayload,
  CreateContentWithEntrustMissionResult,
  CreatedContent,
  UpdateContentPayload,
} from "@/types/contents";

// 論壇內容 API（ContentApi 的回應不是 ResultDTO，成功直接回傳資料，失敗為 { message }）
const contentApi = {
  getContents(params: ContentListQuery = {}) {
    return apiClient.get<ContentListResponse>("/ContentApi", { params });
  },

  getContent(contentId: number) {
    return apiClient.get<ContentDto>(`/ContentApi/${contentId}`);
  },

  getChildren(
    contentId: number,
    { types, page = 1, pageSize = 20 }: ContentChildrenQuery = {},
  ) {
    const params: ContentChildrenQuery = { page, pageSize };
    if (types) params.types = types;
    return apiClient.get<ContentChildrenResponse>(
      `/ContentApi/${contentId}/children`,
      { params },
    );
  },

  createContent(payload: CreateContentPayload) {
    return apiClient.post<CreatedContent>("/ContentApi", payload);
  },

  /** 成功時回傳 ResultDTO（HTTP 201）；委託失敗時文章也不會建立 */
  createContentWithEntrustMission(
    payload: CreateContentWithEntrustMissionPayload,
  ) {
    return apiClient.post<ResultDto<CreateContentWithEntrustMissionResult>>(
      "/ContentApi/with-entrust-mission",
      payload,
    );
  },

  updateContent(contentId: number, payload: UpdateContentPayload) {
    return apiClient.put<UpdateContentPayload>(
      `/ContentApi/${contentId}`,
      payload,
    );
  },

  deleteContent(contentId: number) {
    return apiClient.delete<MessageResponse>(`/ContentApi/${contentId}`);
  },
};

export default contentApi;
