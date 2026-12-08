import { defineStore } from "pinia";

import { categoryActions } from "@/stores/forum/actions/categoryActions";
import { topicActions } from "@/stores/forum/actions/topicActions";
import { threadActions } from "@/stores/forum/actions/threadActions";
import { composeActions } from "@/stores/forum/actions/composeActions";
import { interactionActions } from "@/stores/forum/actions/interactionActions";
import { uiActions } from "@/stores/forum/actions/uiActions";
import type { ForumGetters } from "@/stores/forum/context";
import { createForumState, type ForumCategory } from "@/stores/forum/state";

// 其他檔案從這裡匯入 CONTENT_TYPES（定義在 forum/constants.ts）
export { CONTENT_TYPES } from "@/stores/forum/constants";

// state 的型別與初始值在 forum/state.ts，actions 在 forum/actions/（以 ThisType<ForumStoreContext> 取得 store 型別）
export const useForumStore = defineStore("forum", {
  state: createForumState,

  getters: {
    /**
     * 計算帖文詳情的總頁數
     */
    threadTotalPages: (state) => {
      return state.threadRepliesPagination.totalPages || 0;
    },

    /**
     * 計算留言的總頁數
     */
    threadCommentsTotalPages: (state) => {
      return state.threadCommentsPagination.totalPages || 0;
    },

    /**
     * 當前頁的回文列表
     */
    paginatedThreadPosts: (state) => {
      return state.threadPosts;
    },

    /**
     * 當前頁的留言列表
     */
    paginatedThreadComments: (state) => {
      return state.threadComments;
    },

    /**
     * 分頁顯示計算
     */
    displayPages: (state): number[] => {
      const { currentPage, totalPages } = state.pagination;
      const pages: number[] = [];
      const maxDisplay = 5;

      if (totalPages <= 1) return pages;

      let start = Math.max(1, currentPage - Math.floor(maxDisplay / 2));
      const end = Math.min(totalPages, start + maxDisplay - 1);

      if (end - start < maxDisplay - 1) {
        start = Math.max(1, end - maxDisplay + 1);
      }

      for (let i = start; i <= end; i++) pages.push(i);
      return pages;
    },

    /**
     * 目前選擇的分類名稱
     */
    selectedCategoryName: (state) => {
      const category = state.categories.find(
        (c) => c.id === state.selectedCategory,
      );
      return category?.name || null;
    },

    /**
     * 帶實時統計的分類列表
     * 根據所有可見的主題自動計算每個分類的主題數和回文數
     */
    categoriesWithStats: (state): ForumCategory[] => {
      if (!state.categories || state.categories.length === 0) {
        return [];
      }

      return state.categories.map((category) => ({
        ...category,
        postCount: category.postCount ?? 0,
      }));
    },
  },

  actions: {
    ...categoryActions,
    ...topicActions,
    ...threadActions,
    ...composeActions,
    ...interactionActions,
    ...uiActions,
  },

  persist: true,
});

// getters 的實際型別要與 forum/context.ts 的 ForumGetters 一致（actions 以 ForumGetters 讀取 getters）
type ForumStoreGetters = Pick<
  ReturnType<typeof useForumStore>,
  keyof ForumGetters
>;
export type ForumGettersMatch = ForumStoreGetters extends ForumGetters
  ? true
  : never;
const _gettersMatch: ForumGettersMatch = true;
void _gettersMatch;
