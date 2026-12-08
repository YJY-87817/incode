// 論壇 store 的 state 型別與初始值（forumStore 有 persist，欄位名稱與結構不要隨意變更）
import { CONTENT_TYPES } from "@/stores/forum/constants";
import type { IsoDateTime } from "@/types/api";

/** 主題的回覆統計（後端 ContentDto / ContentListItemDto 提供） */
export interface ReplyStats {
  replyCount: number | null;
  lastReplyTime: IsoDateTime | null;
  lastReplyUser: string | null;
  lastReplyUserId: number | null;
  lastReplyUserAvatar: string;
}

/** threadReplyStats 快取的一筆 */
export interface CachedReplyStats extends ReplyStats {
  replyCount: number;
  fetchedAt: number;
}

/** 需要補大頭貼的項目（主題列表、回文、留言共用） */
export interface AvatarFields {
  userId?: number | null;
  author?: string | null;
  authorAvatar?: string;
  lastReplyUser?: string | null;
  lastReplyUserId?: number | null;
  lastReplyUserAvatar?: string;
}

/** 回文 / 留言（normalizers.buildThreadItem 的結果） */
export interface ThreadItem extends AvatarFields {
  id: number;
  userId: number | null;
  author: string;
  authorAvatar: string;
  createdAt: IsoDateTime | null;
  content: string;
  contentHtml: string;
  contentText: string;
  imageUrls: string[];
  type: number | null;
  parentContentId: number | null;
  categoryId: number | null;
  title: string;
  likeCount: number;
}

/** 主題列表的一筆 */
export interface TopicItem extends AvatarFields {
  id: number;
  userId: number | null;
  title: string | null;
  content: string;
  contentText: string;
  contentHtml: string;
  imageUrls: string[];
  author: string | null;
  authorAvatar: string;
  categoryName: string | null;
  categoryId: number | null;
  parentContentId: number | null;
  createdAt: IsoDateTime | null;
  type: number | null;
  likeCount: number;
  replyCount: number;
  lastReplyTime: IsoDateTime | null;
  lastReplyUser: string | null;
  lastReplyUserId: number | null;
  lastReplyUserAvatar: string;
  isHot: boolean;
  hasEntrustMission: boolean;
}

/** 主題詳情；關閉詳情時只重設部分欄位，所以統計 / 大頭貼欄位是選填 */
export interface ThreadDetail extends AvatarFields {
  id: number | null;
  userId?: number | null;
  title: string | null;
  author: string | null;
  authorAvatar?: string;
  createdAt: IsoDateTime | null;
  content: string;
  contentHtml: string;
  contentText: string;
  imageUrls: string[];
  categoryId: number | null;
  categoryName: string | null;
  parentContentId: number | null;
  type: number | null;
  isHot: boolean;
  hasEntrustMission: boolean;
  likeCount: number;
  replyCount?: number;
  lastReplyTime?: IsoDateTime | null;
  lastReplyUser?: string | null;
  lastReplyUserId?: number | null;
  lastReplyUserAvatar?: string;
  entrustMissionId: number | null;
  entrustMissionUserId: number | null;
  rewardPoints: number;
  bestAnswerContentId: number | null;
  bestAnswerSelected: boolean;
}

/** 後端 CategoryDto（GET CategoryApi） */
export interface ForumCategory {
  id: number;
  parentCategoryId: number | null;
  name: string;
  description: string | null;
  topicCount: number;
  postCount: number;
}

export interface TopicPagination {
  currentPage: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface ThreadPagination extends TopicPagination {
  isLoading: boolean;
}

export interface ChildReplies extends ThreadPagination {
  items: ThreadItem[];
  loaded: boolean;
}

export interface ChildRepliesCount {
  totalCount: number | null;
  isLoading: boolean;
}

/** 發文表單上的委託欄位（輸入框的值，送出前才轉換） */
export interface EntrustMissionForm {
  title: string;
  detail: string;
  rewardPoints: string | number;
  category: string;
  deadline: string;
}

/** post 新主題、comment 詳細留言、reply 詳細回文、commentReply 詳細回覆、edit 編輯 */
export type ComposeMode = "post" | "comment" | "reply" | "commentReply" | "edit";

/** 正在回覆的內容（顯示在編輯器上方，元件會放入不同來源的資料） */
export interface ReplyingToContentData {
  id?: number | null;
  title?: string | null;
  author?: string | null;
  createdAt?: IsoDateTime | null;
  contentText?: string;
  [key: string]: unknown;
}

export interface NewTopicForm {
  title: string;
  body: string;
  categoryId: number | null;
  parentContentId: number | null;
  categorySearch: string;
  mode: ComposeMode;
  contentType: number;
  /** 正在編輯的內容 ID */
  editingContentId: number | null;
  showEntrustMission: boolean;
  entrustMission: EntrustMissionForm;
}

export interface Draft {
  id: number;
  title: string;
  body: string;
  categoryId: number | null;
  parentContentId: number | null;
  categorySearch: string;
  mode: ComposeMode;
  contentType: number;
  editingContentId: number | null;
  isMinimized: boolean;
  replyingToContentId: number | null;
  replyingToContentData: ReplyingToContentData | null;
  replyingToThreadId: number | null;
  showEntrustMission: boolean;
  entrustMission: EntrustMissionForm;
}

export type DraftOptions = Partial<Omit<Draft, "id" | "isMinimized">>;

/** 互動狀態：鍵為互動分類 ID（1 讚、2 隱藏、3 收藏、4 檢舉） */
export type InteractionFlags = Record<number, boolean>;

export interface QuickReplyState {
  content: string;
  isSubmitting: boolean;
  show: boolean;
}

export const createEmptyEntrustMissionForm = (): EntrustMissionForm => ({
  title: "",
  detail: "",
  rewardPoints: "",
  category: "",
  deadline: "",
});

export const createEmptyInteractionFlags = (): InteractionFlags => ({
  1: false,
  2: false,
  3: false,
  4: false,
});

export const createThreadPagination = (pageSize: number): ThreadPagination => ({
  currentPage: 1,
  pageSize,
  totalCount: 0,
  totalPages: 0,
  isLoading: false,
});

export interface ForumState {
  windowWidth: number;
  categories: ForumCategory[];
  selectedCategory: number | null;
  topics: TopicItem[];
  threadReplyStats: Record<number, CachedReplyStats>;
  replyStatsCacheTtlMs: number;
  replyStatsFallbackEnabled: boolean;
  isLoading: boolean;
  searchKeyword: string;
  pagination: TopicPagination;
  sortOption: string;
  selectedThread: number | null;
  threadDetail: ThreadDetail;
  threadPosts: ThreadItem[];
  threadComments: ThreadItem[];
  threadCurrentPage: number;
  threadItemsPerPage: number;
  threadCommentsCurrentPage: number;
  threadCommentsItemsPerPage: number;
  threadRepliesPagination: ThreadPagination;
  threadCommentsPagination: ThreadPagination;
  childRepliesByParentId: Record<number, ChildReplies>;
  /** 預先載入的子回覆數量 */
  childRepliesCountByParentId: Record<number, ChildRepliesCount>;
  showNewTopicBox: boolean;
  newTopic: NewTopicForm;
  isSubmittingNewTopic: boolean;
  isUploadingNewTopicImages: boolean;
  drafts: Draft[];
  nextDraftId: number;
  /** 目前在 modal 中編輯的草稿 ID */
  currentEditingDraftId: number | null;
  showNewTopicModal: boolean;
  showNewTopicSidebar: boolean;
  isNewTopicSidebarMinimized: boolean;
  lastRefreshTime: number;
  replyingToContentId: number | null;
  replyingToContentData: ReplyingToContentData | null;
  replyingToThreadId: number | null;
  pendingScrollTargetId: number | null;
  currentInteractionContentId: number | null;
  currentInteractionAuthorUserId: number | null;
  interactionStates: Record<number, InteractionFlags>;
  interactionLoadingStates: Record<number, InteractionFlags>;
  interactionStateInitialized: Record<number, boolean>;
  interactionInitBatchSize: number;
  quickReplies: Record<number, QuickReplyState>;
  /** 目前打開「更多」選單的內容 ID */
  openMoreMenuId: number | null;
}

export const createForumState = (): ForumState => ({
  // ========== 全局狀態 ==========
  windowWidth: typeof window !== "undefined" ? window.innerWidth : 1024,

  // ========== 分類相關 ==========
  categories: [],
  selectedCategory: null,

  // ========== 主題列表 ==========
  topics: [],
  threadReplyStats: {},
  replyStatsCacheTtlMs: 60000,
  replyStatsFallbackEnabled: false,
  isLoading: false,
  searchKeyword: "",
  pagination: {
    currentPage: 1,
    pageSize: 10,
    totalCount: 0,
    totalPages: 0,
  },
  sortOption: "latest",

  // ========== 帖文詳情 ==========
  selectedThread: null,
  threadDetail: {
    id: null,
    title: "",
    author: "",
    createdAt: "",
    content: "",
    contentHtml: "",
    contentText: "",
    imageUrls: [],
    categoryId: null,
    categoryName: null,
    parentContentId: null,
    type: null,
    isHot: false,
    hasEntrustMission: false,
    likeCount: 0,
    entrustMissionId: null,
    entrustMissionUserId: null,
    rewardPoints: 0,
    bestAnswerContentId: null,
    bestAnswerSelected: false,
  },
  threadPosts: [],
  threadComments: [],
  threadCurrentPage: 1,
  threadItemsPerPage: 5,
  threadCommentsCurrentPage: 1,
  threadCommentsItemsPerPage: 5,
  threadRepliesPagination: createThreadPagination(5),
  threadCommentsPagination: createThreadPagination(5),
  childRepliesByParentId: {},
  childRepliesCountByParentId: {},

  // ========== 新主題表單 ==========
  showNewTopicBox: false,
  newTopic: {
    title: "",
    body: "",
    categoryId: null,
    parentContentId: null,
    categorySearch: "",
    mode: "post",
    contentType: CONTENT_TYPES.POST,
    editingContentId: null,
    showEntrustMission: false,
    entrustMission: createEmptyEntrustMissionForm(),
  },
  isSubmittingNewTopic: false,
  isUploadingNewTopicImages: false,

  // ========== 多個草稿相關 ==========
  drafts: [],
  nextDraftId: 1,
  currentEditingDraftId: null,

  // ========== 其他 ==========
  showNewTopicModal: false,
  showNewTopicSidebar: false,
  isNewTopicSidebarMinimized: false,
  lastRefreshTime: 0,

  // ========== 視覺連結 ==========
  replyingToContentId: null,
  replyingToContentData: null,
  replyingToThreadId: null,
  pendingScrollTargetId: null,

  // ========== 互動按鈕相關 ==========
  currentInteractionContentId: null,
  currentInteractionAuthorUserId: null,
  interactionStates: {},
  interactionLoadingStates: {},
  interactionStateInitialized: {},
  interactionInitBatchSize: 5,

  // ========== 快速回覆相關 ==========
  quickReplies: {},

  // ========== 更多菜單相關 ==========
  openMoreMenuId: null,
});
