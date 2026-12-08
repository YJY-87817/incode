import apiClient from "@/api/request";
import type { ResultDto } from "@/types/api";
import type {
  BestAnswerResponse,
  SelectBestAnswerData,
  SelectBestAnswerPayload,
  ToggleInteractionPayload,
  ToggleInteractionResponse,
  UserInteractionsResponse,
} from "@/types/contents";

/** getBestAnswerResolution 的參數 */
export interface BestAnswerResolutionOptions {
  entrustMissionId?: number | null;
  /** 查不到時使用的最佳解答（例如委託資料或本機快取中的值） */
  fallbackBestAnswerContentId?: number | null;
}

/**
 * getBestAnswerResolution 的結果。
 * isExplicit = true 表示後端明確回答了（contentId 為 null 代表尚未選出最佳解答，不要再用快取的值）
 */
export interface BestAnswerResolution {
  contentId: number | null;
  isExplicit: boolean;
}

const toPositiveIdOrNull = (value: unknown): number | null => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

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

  /** 登入者對指定內容的所有互動（需登入，未登入 401） */
  getUserInteraction(contentId: number) {
    return apiClient.get<UserInteractionsResponse>(
      `/ContentInteractionApi/user/${contentId}`,
    );
  },

  /**
   * 查詢委託任務目前的最佳解答。
   * 沒有委託任務或查詢失敗時回傳 fallback（isExplicit = false），由呼叫端決定是否改用快取
   */
  async getBestAnswerResolution({
    entrustMissionId = null,
    fallbackBestAnswerContentId = null,
  }: BestAnswerResolutionOptions = {}): Promise<BestAnswerResolution> {
    const fallback: BestAnswerResolution = {
      contentId: toPositiveIdOrNull(fallbackBestAnswerContentId),
      isExplicit: false,
    };

    const missionId = toPositiveIdOrNull(entrustMissionId);
    if (!missionId) return fallback;

    try {
      const payload = await apiClient.get<BestAnswerResponse>(
        `/ContentInteractionApi/best-answer/${missionId}`,
      );
      return {
        contentId: toPositiveIdOrNull(payload?.bestAnswerContentId),
        isExplicit: true,
      };
    } catch {
      return fallback;
    }
  },
};

export default contentInteractionApi;
