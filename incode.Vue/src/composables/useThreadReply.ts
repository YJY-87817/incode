import { computed, ref } from "vue";
import Swal from "sweetalert2";
import contentApi from "@/api/contentApi";
import { CONTENT_TYPES, useForumStore } from "@/stores/forumStore";
import { useLoginGuardAlert } from "@/composables/useLoginGuardAlert";

/** 詳情頁的留言 / 回文：簡易留言框、詳細留言 / 回文草稿、「正在回覆此內容」高亮 */
export function useThreadReply() {
  const forumStore = useForumStore();
  const { ensureLoggedIn, getCurrentUserId } = useLoginGuardAlert();

  // ========== 留言/回文輸入狀態 ==========
  const showQuickReply = ref(false);

  const replyTab = ref<"quick" | "detailed" | null>(null);

  /**
   * 留言/回文輸入框相關
   */
  const selectQuickReply = async () => {
    const canContinue = await ensureLoggedIn("請先登入後操作");
    if (!canContinue) return;

    // Toggle功能：如果已經是簡易留言模式，則切換展開/縮合狀態
    if (replyTab.value === "quick" && showQuickReply.value) {
      showQuickReply.value = false;
      replyTab.value = null;
    } else {
      replyTab.value = "quick";
      showQuickReply.value = true;
    }
  };

  const selectDetailedComment = async () => {
    const canContinue = await ensureLoggedIn("請先登入後操作");
    if (!canContinue) return;

    replyTab.value = "detailed";
    if (showQuickReply.value && forumStore.threadDetail?.id) {
      forumStore.clearQuickReply(forumStore.threadDetail.id);
    }
    showQuickReply.value = false;
    openDetailedComment();
  };

  const closeQuickReply = () => {
    showQuickReply.value = false;
    replyTab.value = null;
    if (forumStore.threadDetail?.id) {
      forumStore.cancelQuickReply(forumStore.threadDetail.id);
    }
  };

  const submitQuickReply = async () => {
    if (!forumStore.threadDetail?.id) {
      await Swal.fire({
        icon: "warning",
        title: "提醒",
        text: "未找到對應的主題，請重新嘗試",
        confirmButtonText: "確定",
        confirmButtonColor: "var(--incode-dark)",
      });
      return;
    }

    const quickReplyContent = forumStore.getQuickReplyContent(
      forumStore.threadDetail.id,
    );

    if (!quickReplyContent.trim()) {
      await Swal.fire({
        icon: "warning",
        title: "提醒",
        text: "請輸入內容",
        confirmButtonText: "確定",
        confirmButtonColor: "var(--incode-dark)",
      });
      return;
    }

    const isSubmitting = forumStore.getQuickReplySubmitting(
      forumStore.threadDetail.id,
    );
    if (isSubmitting) return;

    const canContinue = await ensureLoggedIn("請先登入後操作");
    if (!canContinue) return;
    if (!getCurrentUserId()) return;

    const threadId = forumStore.threadDetail.id;
    forumStore.setQuickReplySubmitting(threadId, true);

    try {
      await contentApi.createContent({
        categoryId: forumStore.threadDetail.categoryId,
        parentContentId: threadId,
        title: buildReplyTitle(forumStore.threadDetail.title),
        body: quickReplyContent.trim(),
        type: CONTENT_TYPES.COMMENT,
      });
      await Swal.fire({
        icon: "success",
        title: "已送出！",
        text: "簡易留言已成功送出",
        timer: 1500,
        showConfirmButton: false,
      });

      // 直接调用 store 重新获取详情
      if (forumStore.selectedThread) {
        await forumStore.fetchThreadDetail(forumStore.selectedThread);
      }

      forumStore.clearQuickReply(threadId);
      showQuickReply.value = false;
      replyTab.value = null;
    } catch (error) {
      console.error("送出留言/回文失敗:", error);
      await Swal.fire({
        icon: "error",
        title: "送出失敗",
        text: "送出失敗，請稍後再試",
        confirmButtonText: "確定",
        confirmButtonColor: "var(--incode-dark)",
      });
    } finally {
      forumStore.setQuickReplySubmitting(threadId, false);
    }
  };

  function autoResizeTextarea(event: Event): void {
    const textarea = event?.target as HTMLTextAreaElement | null;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${textarea.scrollHeight}px`;
  }

  const buildReplyTitle = (parentTitle: string | null | undefined): string => {
    const base = String(parentTitle ?? "").trim();
    return base ? `Re: ${base}` : "Re:";
  };

  /** 主題所屬分類的顯示名稱（子分類顯示上層分類的名稱，與發文表單的分類搜尋框相同） */
  const resolveCategorySearchName = (categoryId: number | null): string => {
    const categories = forumStore.categories || [];
    const findById = (id: number | null | undefined) =>
      id ? categories.find((cat) => String(cat.id) === String(id)) : undefined;

    const matchedCategory = findById(categoryId);
    const parentCategory = findById(matchedCategory?.parentCategoryId);
    return (parentCategory ?? matchedCategory)?.name ?? "";
  };

  /**
   * 開啟主文的詳細留言（comment）或詳細回文（reply）草稿：
   * 已有草稿就展開它，否則建立新的草稿；其他展開中的草稿一律最小化
   */
  const openDetailedDraft = (mode: "comment" | "reply"): void => {
    const thread = forumStore.threadDetail;
    if (!thread?.id) {
      console.error(`[openDetailedDraft:${mode}] No threadDetail.id found`);
      return;
    }
    const threadId = thread.id;

    const existingDraft = forumStore.drafts.find(
      (draft) => draft.replyingToContentId === threadId && draft.mode === mode,
    );

    forumStore.drafts.forEach((draft) => {
      if (draft.id !== existingDraft?.id && !draft.isMinimized) {
        forumStore.toggleDraftMinimize(draft.id, true);
      }
    });

    if (existingDraft) {
      forumStore.toggleDraftMinimize(existingDraft.id, false);
      return;
    }

    const threadCategoryId = thread.categoryId ?? null;
    forumStore.selectedCategory = threadCategoryId;

    forumStore.createDraft({
      title: mode === "comment" ? buildReplyTitle(thread.title) : "",
      body: "",
      categoryId: threadCategoryId,
      parentContentId: threadId,
      categorySearch: resolveCategorySearchName(threadCategoryId),
      mode,
      contentType: mode === "comment" ? CONTENT_TYPES.COMMENT : CONTENT_TYPES.REPLY,
      replyingToContentId: threadId,
      replyingToContentData: {
        id: threadId,
        title: thread.title,
        author: thread.author,
        createdAt: thread.createdAt,
        contentText: thread.contentText,
      },
      replyingToThreadId: threadId,
    });
  };

  const openDetailedComment = (): void => openDetailedDraft("comment");

  const openDetailedReply = (): void => openDetailedDraft("reply");

  // 主文是否為正在回覆的目標（檢查所有草稿）
  const isThreadReplyingTarget = computed(() => {
    const targetId = forumStore.threadDetail?.id;
    if (!targetId) return false;
    return forumStore.drafts.some(
      (draft) => draft.replyingToContentId === targetId,
    );
  });

  // 點擊高亮的"正在回覆此內容"切換對應草稿的展開/最小化狀態
  function handleThreadReplyingTargetClick(): void {
    if (!isThreadReplyingTarget.value) return;

    const targetId = forumStore.threadDetail?.id;
    if (!targetId) return;

    const targetDraft = forumStore.drafts.find(
      (draft) => draft.replyingToContentId === targetId,
    );

    if (targetDraft) {
      forumStore.toggleDraftMinimize(targetDraft.id, !targetDraft.isMinimized);
    }
  }

  return {
    showQuickReply,
    replyTab,
    selectQuickReply,
    selectDetailedComment,
    closeQuickReply,
    submitQuickReply,
    autoResizeTextarea,
    openDetailedReply,
    isThreadReplyingTarget,
    handleThreadReplyingTargetClick,
  };
}
