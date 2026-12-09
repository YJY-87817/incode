// 舊版發文視窗（NewTopicModal）關閉時若有內容會存成草稿，草稿顯示在側欄（NewTopicSidebar）。
// 只剩舊版討論串頁（ForumView）使用；新版編輯器（ComposeDialog）的草稿見 utils/forumDraft.ts。討論串頁換成新版時一起移除
import { computed } from "vue";
import { CONTENT_TYPES, useForumStore } from "@/stores/forumStore";
import { useForumPost } from "@/composables/useForumPost";
import type { Draft } from "@/stores/forum/state";

export function useDraftSidebar() {
  const forumStore = useForumStore();
  const { hasDraftContent } = useForumPost();

  const isCommentLikeDraft = (draft: Draft) =>
    draft.contentType === CONTENT_TYPES.COMMENT || draft.contentType === CONTENT_TYPES.COMMENT_REPLY;

  const draftExtraValues = (draft: Draft) => {
    if (!draft.showEntrustMission) return [];
    const data = draft.entrustMission || {};
    return [data.title, data.detail, data.rewardPoints, data.category, data.deadline];
  };

  const hasVisibleDraftContent = (draft: Draft) =>
    hasDraftContent(isCommentLikeDraft(draft) ? "" : draft.title, draft.body, draftExtraValues(draft));

  /** 有展開中的草稿編輯器 */
  const hasExpandedDraft = computed(() => (forumStore.drafts || []).some((draft) => !draft.isMinimized));

  /** 有展開中的編輯器，或有內容的最小化草稿時顯示側欄 */
  const shouldShowSidebar = computed(() =>
    (forumStore.drafts || []).some((draft) => !draft.isMinimized || hasVisibleDraftContent(draft)),
  );

  return { hasExpandedDraft, shouldShowSidebar };
}
