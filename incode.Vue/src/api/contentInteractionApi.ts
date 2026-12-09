import apiClient from "@/api/request";
import type { ResultDto } from "@/types/api";
import type {
  SelectBestAnswerData,
  SelectBestAnswerPayload,
  ToggleInteractionPayload,
  ToggleInteractionResponse,
} from "@/types/contents";

/**
 * 論壇互動 API（ContentInteractionApi；回應不是 ResultDTO，除了選擇最佳解答）。
 * 互動分類：1 讚、2 隱藏、3 收藏、4 檢舉；同一分類再送一次就是取消（toggle）
 */
const contentInteractionApi = {
  /** 新增或取消互動（需登入） */
  postInteraction({ interactionCategoryId, contentId }: ToggleInteractionPayload) {
    return apiClient.post<ToggleInteractionResponse>("/ContentInteractionApi", {
      interactionCategoryId,
      contentId,
    });
  },

  /** 委託人選擇最佳解答（需登入；失敗時 HTTP 狀態碼為 ResultDTO 的 code） */
  bestAnswer({ entrustMissionId, contentId }: SelectBestAnswerPayload) {
    return apiClient.post<ResultDto<SelectBestAnswerData>>(
      "/ContentInteractionApi/best-answer",
      { entrustMissionId, contentId },
    );
  },
};

export default contentInteractionApi;
