// 新版論壇列表頁的狀態（不 persist；查詢條件以網址的 query 為準，由 ForumHomeView 同步）
import { defineStore } from "pinia";
import { ref } from "vue";
import apiClient from "@/api/request";
import contentApi from "@/api/contentApi";
import contentInteractionApi from "@/api/contentInteractionApi";
import type { CategoryDto, ContentListItem } from "@/types/contents";

export type TopicSort = "latest" | "latest-reply" | "most-replies" | "most-likes";

export const TOPIC_SORTS: { value: TopicSort; label: string }[] = [
  { value: "latest", label: "最新發佈" },
  { value: "latest-reply", label: "最新回覆" },
  { value: "most-replies", label: "最多回覆" },
  { value: "most-likes", label: "最多按讚" },
];

export const isTopicSort = (value: unknown): value is TopicSort =>
  TOPIC_SORTS.some((sort) => sort.value === value);

export const TOPIC_PAGE_SIZE = 10;
/** 列表同時顯示主題與回文（與舊版相同）；回文會連到所屬主題 */
export const TOPIC_LIST_TYPES = "1,2";
/** 回覆數超過這個數字標示「熱門」（與舊版相同） */
export const HOT_REPLY_THRESHOLD = 10;
const LIKE_CATEGORY_ID = 1;

export interface TopicListQuery {
  categoryId: number | null;
  /** 標題搜尋（網址 ?q=），null 為不搜尋 */
  keyword: string | null;
  sort: TopicSort;
  page: number;
}

export const useTopicListStore = defineStore("topicList", () => {
  const categories = ref<CategoryDto[]>([]);
  const categoriesError = ref<string | null>(null);
  /** 分類已成功載入過（API 回傳空陣列時也是 true） */
  const categoriesLoaded = ref(false);

  const topics = ref<ContentListItem[]>([]);
  const totalCount = ref(0);
  const totalPages = ref(0);
  const loading = ref(false);
  const error = ref<string | null>(null);
  /** 目前列表對應的查詢條件（避免同樣的條件重複載入） */
  const loadedQuery = ref<TopicListQuery | null>(null);

  // 請求序號：快速切換分類 / 排序時，只採用最後一次請求的結果
  let requestSeq = 0;

  const fetchCategories = async (): Promise<void> => {
    categoriesError.value = null;
    try {
      categories.value = await apiClient.get<CategoryDto[]>("/CategoryApi");
      categoriesLoaded.value = true;
    } catch (err) {
      console.error("載入分類失敗:", err);
      categoriesError.value = "分類載入失敗";
    }
  };

  const fetchTopics = async (query: TopicListQuery): Promise<void> => {
    const seq = ++requestSeq;
    loading.value = true;
    error.value = null;
    try {
      const data = await contentApi.getContents({
        page: query.page,
        pageSize: TOPIC_PAGE_SIZE,
        types: TOPIC_LIST_TYPES,
        sortBy: query.sort,
        ...(query.categoryId ? { categoryId: query.categoryId } : {}),
        ...(query.keyword ? { keyword: query.keyword } : {}),
      });
      if (seq !== requestSeq) return;
      topics.value = data.items ?? [];
      totalCount.value = data.totalCount ?? 0;
      totalPages.value = data.totalPages ?? 0;
      loadedQuery.value = { ...query };
    } catch (err) {
      if (seq !== requestSeq) return;
      console.error("載入主題失敗:", err);
      error.value = "主題載入失敗，請稍後再試";
    } finally {
      if (seq === requestSeq) loading.value = false;
    }
  };

  /** 新增分類（會員可新增，後端檢查名稱長度與父分類）；成功後重新載入分類清單 */
  const createCategory = async (payload: {
    name: string;
    description: string | null;
    parentCategoryId: number | null;
  }): Promise<CategoryDto> => {
    const created = await apiClient.post<CategoryDto>("/CategoryApi", payload);
    await fetchCategories();
    return created;
  };

  /** 按讚 / 取消按讚（同一個 API 再送一次就是取消）；回傳是否已按讚 */
  const toggleLike = async (topic: ContentListItem): Promise<boolean> => {
    const res = await contentInteractionApi.postInteraction({
      interactionCategoryId: LIKE_CATEGORY_ID,
      contentId: topic.contentId,
    });
    const liked = !res.isRemoved;
    if (topic.myInteractions.like !== liked) {
      topic.likeCount = Math.max(0, topic.likeCount + (liked ? 1 : -1));
    }
    topic.myInteractions = { ...topic.myInteractions, like: liked };
    return liked;
  };

  return {
    categories,
    categoriesError,
    categoriesLoaded,
    topics,
    totalCount,
    totalPages,
    loading,
    error,
    loadedQuery,
    fetchCategories,
    fetchTopics,
    createCategory,
    toggleLike,
  };
});
