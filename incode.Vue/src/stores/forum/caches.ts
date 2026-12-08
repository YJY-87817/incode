import type { EntrustMissionMeta } from "@/stores/forum/entrustMeta";
import type { TopicItem, TopicPagination } from "@/stores/forum/state";

export const TOPIC_PAGE_CACHE_TTL_MS = 30000;

/** 一頁主題列表的結果（fetchTopics） */
export interface TopicPageResult {
  pagination: TopicPagination;
  topics: TopicItem[];
  serverReplyStatsProvided: boolean;
}

export const topicPageCache = new Map<
  string,
  { fetchedAt: number; data: TopicPageResult }
>();

export const topicPagePending = new Map<string, Promise<TopicPageResult>>();

/** 鍵為內文檔的完整網址 */
export const contentBodyCache = new Map<string, string>();

export const contentBodyPending = new Map<string, Promise<string>>();

/** 鍵為內容 ID */
export const entrustMissionByContentCache = new Map<number, EntrustMissionMeta>();

export const entrustMissionByContentPending = new Map<
  number,
  Promise<EntrustMissionMeta | null>
>();

export const interactionInitPending = new Map<number, Promise<void>>();

export const BEST_ANSWER_CACHE_KEY = "forum.bestAnswerByKey.v1";

/** 鍵為 `id:{userId}` 或 `name:{小寫暱稱}` */
export const userAvatarCache = new Map<string, string>();

export const userAvatarPending = new Map<string, Promise<string>>();
