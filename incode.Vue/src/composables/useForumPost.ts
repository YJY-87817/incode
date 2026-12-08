import { isAxiosError } from "axios";
import Swal from "sweetalert2";
import { CONTENT_TYPES, useForumStore } from "@/stores/forumStore";
import { useLoginGuardAlert } from "@/composables/useLoginGuardAlert";
import contentApi from "@/api/contentApi";
import type { ComposeMode } from "@/stores/forum/state";
import type { ContentType, CreateEntrustMissionPayload } from "@/types/contents";

/** 發文 / 編輯的參數（NewTopicModal、NewTopicSidebar） */
export interface PostParams {
  title: string;
  body: string;
  categoryId?: number | null;
  parentContentId?: number | null;
  contentType?: ContentType | null;
  /** 有值時建立文章並同時建立委託（同一個交易） */
  entrustMission?: CreateEntrustMissionPayload | null;
  /** 編輯模式：要修改的內容 ID */
  editingContentId?: number | null;
}

export interface SubmitResult {
  success: boolean;
  error?: unknown;
}

const LOGIN_REQUIRED = "LOGIN_REQUIRED";

/**
 * 顯示 SweetAlert 時暫時降低論壇編輯器 modal 的 z-index，避免提示框被蓋住
 */
const withModalBackdropLowered = async <T>(show: () => Promise<T>): Promise<T> => {
  const modalBackdrop = document.querySelector<HTMLElement>(".custom-modal-backdrop");
  if (modalBackdrop) modalBackdrop.style.zIndex = "500";
  try {
    return await show();
  } finally {
    if (modalBackdrop) modalBackdrop.style.zIndex = "2000";
  }
};

const showWarning = (text: string) =>
  withModalBackdropLowered(() =>
    Swal.fire({
      icon: "warning",
      title: "提醒",
      text,
      confirmButtonText: "確定",
      confirmButtonColor: "var(--incode-dark)",
    }),
  );

// 後端回傳的錯誤訊息（例如「上傳量已達上限…」「分類不存在或已停用」），沒有時用預設文字
const backendErrorMessage = (error: unknown, fallback: string): string => {
  const message = isAxiosError<{ message?: unknown }>(error)
    ? error.response?.data?.message
    : undefined;
  return typeof message === "string" && message.trim() ? message : fallback;
};

/**
 * Forum 發文相關的共用邏輯
 * 用於 NewTopicModal 和 NewTopicSidebar 組件
 */
export function useForumPost() {
  const forumStore = useForumStore();
  const { getCurrentUserId, showLoginRequiredAlert } = useLoginGuardAlert();

  /** 模式對應的標題 */
  const getModeTitle = (mode: ComposeMode | string | null | undefined): string => {
    switch (mode) {
      case "edit":
        return "編輯內容";
      case "comment":
        return "詳細留言";
      case "reply":
        return "詳細回文";
      case "commentReply":
        return "詳細回覆";
      default:
        return "新主題";
    }
  };

  /** 沒有指定內容類型時：有父內容為回文，否則為主題 */
  const resolveContentType = (
    parentContentId: number | null | undefined,
    contentType: ContentType | null = null,
  ): ContentType => {
    return (
      contentType ??
      (parentContentId ? CONTENT_TYPES.REPLY : CONTENT_TYPES.POST)
    );
  };

  /**
   * 驗證發文內容（編輯模式不檢查分類，因為分類已經綁定）
   * @returns 是否驗證通過
   */
  const validatePost = async (
    title: string,
    body: string,
    categoryId: number | null | undefined,
    parentContentId: number | null | undefined,
    isEdit = false,
  ): Promise<boolean> => {
    if (!title || !body) {
      await showWarning("請輸入標題與內容");
      return false;
    }

    if (isEdit) {
      return true;
    }

    // 如果不是回文，需要檢查分類
    if (!parentContentId && !categoryId) {
      await showWarning("請選擇分類");
      return false;
    }

    return true;
  };

  /** 送出發文（後端以登入者作為作者） */
  const submitPost = async ({
    title,
    body,
    categoryId,
    parentContentId,
    contentType,
    entrustMission = null,
  }: PostParams): Promise<SubmitResult> => {
    // 新人提醒：這裡是「真正送出到後端」的最後一站。
    // modal/sidebar 都會走到這裡，所以你要改發文 DTO，優先改這段。
    const resolvedType = resolveContentType(parentContentId, contentType);

    if (!getCurrentUserId()) {
      return {
        success: false,
        error: new Error(LOGIN_REQUIRED),
      };
    }

    const dto = {
      categoryId,
      parentContentId,
      title,
      body,
      type: resolvedType,
    };

    try {
      if (entrustMission) {
        await contentApi.createContentWithEntrustMission({
          ...dto,
          entrustMission,
        });
      } else {
        await contentApi.createContent(dto);
      }
      return { success: true };
    } catch (error) {
      console.error("[useForumPost] 發佈失敗:", error);
      return { success: false, error };
    }
  };

  /** 發文成功後刷新資料 */
  const refreshAfterPost = async (
    parentContentId: number | null | undefined,
  ): Promise<void> => {
    // 新人提醒：送出成功後不直接「手動塞資料」進列表，
    // 而是清快取 + 重抓，避免多個畫面狀態不同步。
    forumStore.clearContentCaches();

    // 重置分頁並重新載入主題列表
    forumStore.pagination.currentPage = 1;
    await forumStore.fetchTopics();

    // 如果是回文，刷新當前討論串
    if (parentContentId && forumStore.selectedThread) {
      await forumStore.fetchThreadDetail(forumStore.selectedThread);
    }
  };

  const showSuccessMessage = async (title = "發佈成功"): Promise<void> => {
    await withModalBackdropLowered(() =>
      Swal.fire({
        icon: "success",
        title,
        showConfirmButton: false,
        timer: 1500,
        position: "center",
        allowOutsideClick: true,
        allowEscapeKey: true,
      }),
    );
  };

  const showErrorMessage = async (
    error: unknown,
    title = "發佈失敗",
    fallback = "發佈失敗，請稍後再試",
  ): Promise<void> => {
    await withModalBackdropLowered(() =>
      Swal.fire({
        icon: "error",
        title,
        text: backendErrorMessage(error, fallback),
        confirmButtonText: "確定",
        confirmButtonColor: "var(--incode-dark)",
      }),
    );
  };

  /**
   * 檢查是否有草稿內容（標題、內文的文字或圖片 / 影片，或其他欄位）
   * @param extraValues 其他欄位的值（例如委託的賞金），有任何一個有值就算有內容
   */
  const hasDraftContent = (
    title: string | null | undefined,
    body: string | null | undefined,
    extraValues: readonly unknown[] = [],
  ): boolean => {
    const hasTitle = Boolean(title && title.trim().length > 0);
    const hasExtra = Array.isArray(extraValues)
      ? extraValues.some((value) => {
          if (value === null || value === undefined) return false;
          if (typeof value === "boolean") return value;
          if (typeof value === "number") {
            return Number.isFinite(value) && value !== 0;
          }
          const normalized = String(value)
            .replace(/\u00a0/g, " ")
            .trim();
          return normalized.length > 0;
        })
      : false;

    if (!body || !body.trim()) {
      return hasTitle || hasExtra;
    }

    const raw = body.trim();
    const looksLikeHtml = /<[^>]+>/.test(raw);

    if (!looksLikeHtml) {
      const text = raw.replace(/\u00a0/g, " ").trim();
      return hasTitle || text.length > 0 || hasExtra;
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(raw, "text/html");
    const text = (doc.body.textContent || "").replace(/\u00a0/g, " ").trim();
    const hasMedia =
      doc.body.querySelector("img, video, audio, iframe") !== null;

    if (hasTitle || text.length > 0 || hasMedia) return true;

    return hasExtra;
  };

  /**
   * 更新內容（編輯模式）
   * @returns 是否更新成功
   */
  const updatePost = async (params: PostParams): Promise<boolean> => {
    // 驗證 - 編輯模式下不驗證分類
    const isValid = await validatePost(
      params.title,
      params.body,
      params.categoryId,
      params.parentContentId,
      true,
    );

    if (!isValid || !params.editingContentId) {
      return false;
    }

    try {
      await contentApi.updateContent(params.editingContentId, {
        title: params.title,
        body: params.body,
      });

      forumStore.clearContentCaches();

      // 刷新資料
      await refreshAfterPost(params.parentContentId);

      const selectedThreadId = forumStore.selectedThread;

      // 如果當前在查看討論串詳情，無論編輯的是主文還是嵌套內容，都需要刷新
      if (selectedThreadId) {
        await forumStore.fetchThreadDetail(selectedThreadId);
      }

      await showSuccessMessage("更新成功");

      // 清除編輯模式
      forumStore.clearEditMode();

      return true;
    } catch (error) {
      console.error("[useForumPost] 更新失敗:", error);
      await showErrorMessage(error, "更新失敗", "更新失敗，請稍後再試");
      return false;
    }
  };

  /**
   * 完整的發文流程（含驗證、提交、刷新、提示）
   * @returns 是否發佈成功
   */
  const publishPost = async (params: PostParams, isEdit = false): Promise<boolean> => {
    // 如果是編輯模式，調用編輯 API
    if (isEdit && params.editingContentId) {
      return await updatePost(params);
    }

    const isValid = await validatePost(
      params.title,
      params.body,
      params.categoryId,
      params.parentContentId,
    );

    if (!isValid) {
      return false;
    }

    const result = await submitPost(params);

    if (!result.success) {
      if (result.error instanceof Error && result.error.message === LOGIN_REQUIRED) {
        await showLoginRequiredAlert("請先登入後操作");
        return false;
      }
      await showErrorMessage(result.error);
      return false;
    }

    await refreshAfterPost(params.parentContentId);

    await showSuccessMessage();

    return true;
  };

  return {
    getModeTitle,
    resolveContentType,
    validatePost,
    submitPost,
    updatePost,
    refreshAfterPost,
    showSuccessMessage,
    showErrorMessage,
    hasDraftContent,
    publishPost,
  };
}
