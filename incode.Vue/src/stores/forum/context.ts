// 論壇 store 的 actions 分散在 actions/*.ts，每個方法以 `this: ForumStoreContext` 參數取得 store 的型別。
// actions 之間互相呼叫形成型別循環，所以每個方法都要標註回傳型別（新增 action 時也要標註）。
import type { categoryActions } from "@/stores/forum/actions/categoryActions";
import type { composeActions } from "@/stores/forum/actions/composeActions";
import type { interactionActions } from "@/stores/forum/actions/interactionActions";
import type { threadActions } from "@/stores/forum/actions/threadActions";
import type { topicActions } from "@/stores/forum/actions/topicActions";
import type { uiActions } from "@/stores/forum/actions/uiActions";
import type { ForumCategory, ForumState, ThreadItem } from "@/stores/forum/state";

/** forumStore 的 getters（定義在 forumStore.ts） */
export interface ForumGetters {
  readonly threadTotalPages: number;
  readonly threadCommentsTotalPages: number;
  readonly paginatedThreadPosts: ThreadItem[];
  readonly paginatedThreadComments: ThreadItem[];
  readonly displayPages: number[];
  readonly selectedCategoryName: string | null;
  readonly categoriesWithStats: ForumCategory[];
}

export type ForumActions = typeof categoryActions &
  typeof topicActions &
  typeof threadActions &
  typeof composeActions &
  typeof interactionActions &
  typeof uiActions;

/** actions 的 this：state + getters + 所有 actions */
export interface ForumStoreContext
  extends ForumState,
    ForumGetters,
    ForumActions {}
