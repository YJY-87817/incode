// 新版討論串頁的共用動作（按讚、收藏、刪除、開啟編輯器），由 ThreadView 提供給底下的貼文卡片與留言
import { inject, provide, type ComputedRef, type InjectionKey, type Ref } from "vue";
import type { ComposeTarget } from "@/components/contents/forum/ComposeDialog.vue";
import type { ThreadPost } from "@/types/contents";

export interface ThreadContext {
  topicId: Ref<number>;
  topicTitle: Ref<string>;
  currentUserId: ComputedRef<number | null>;
  /** 委託選出的最佳解答（沒有時為 null） */
  bestContentId: ComputedRef<number | null>;
  /** 一開始就展開留言的主題 / 回文（從留言的連結導向時，網址 ?open=） */
  openCommentsFor: ComputedRef<number | null>;
  /** 一開始就展開留言回覆的留言（從留言回覆的連結導向時，網址 ?comment=） */
  openRepliesFor: ComputedRef<number | null>;
  /** 正在處理互動的內容 ID（避免連點） */
  busyIds: Ref<Set<number>>;
  toggleLike: (post: ThreadPost) => Promise<void>;
  toggleBookmark: (post: ThreadPost) => Promise<void>;
  /** 隱藏（只影響自己看到的畫面）/ 檢舉（送給管理員審核）；再按一次取消 */
  toggleHide: (post: ThreadPost) => Promise<void>;
  toggleReport: (post: ThreadPost) => Promise<void>;
  /** 開啟打賞對話框 */
  openTip: (post: ThreadPost) => void;
  /** 委託人可以把這篇選為最佳解答（委託徵求中、還沒選過、不是自己的內容） */
  canSelectBest: (post: ThreadPost) => boolean;
  selectBest: (post: ThreadPost) => Promise<void>;
  /** 新增 / 刪除留言後調整顯示的留言數 */
  adjustCommentCount: (post: ThreadPost, delta: number) => void;
  /** 確認後刪除，成功時呼叫 onRemoved */
  removePost: (post: ThreadPost, onRemoved: () => void) => Promise<void>;
  /** 開啟編輯器，儲存成功時呼叫 onSaved */
  openEditor: (target: ComposeTarget, onSaved: (contentId: number) => void) => void;
}

const THREAD_CONTEXT: InjectionKey<ThreadContext> = Symbol("forum-thread");

export const provideThreadContext = (context: ThreadContext) => provide(THREAD_CONTEXT, context);

export const useThreadContext = (): ThreadContext => {
  const context = inject(THREAD_CONTEXT);
  if (!context) throw new Error("useThreadContext 必須在 ThreadView 底下使用");
  return context;
};
