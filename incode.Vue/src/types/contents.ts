// 論壇（對照 incode.MVC/Dtos/Contents/*）
import type { IsoDateTime, PagedResult, ResultDto } from "@/types/api";

/** 內容類型（對照後端 Constants/ContentTypes）：1 主題、2 回文、3 留言、4 留言回覆 */
export type ContentType = 1 | 2 | 3 | 4;

/** 互動分類 ID（對照後端 Constants/InteractionCategoryIds）：會員可切換的 1 讚、2 隱藏、3 收藏、4 檢舉 */
export type MemberInteractionCategoryId = 1 | 2 | 3 | 4;

/** 後端 MyInteractionsDto：登入者對該內容的互動（未登入時全部為 false） */
export interface MyInteractions {
  like: boolean;
  hide: boolean;
  bookmark: boolean;
  report: boolean;
  categories: number[];
  /** 鍵為互動分類 ID 字串（"1"～"4"） */
  map: Record<string, boolean>;
}

/** 後端 ContentDto（GET ContentApi/{id}、children 的項目） */
export interface ContentDto {
  contentId: number;
  parentContentId: number | null;
  userId: number;
  username: string | null;
  categoryId: number | null;
  categoryName: string | null;
  title: string | null;
  /** 內文檔路徑（/contents/xxx.html） */
  body: string | null;
  type: number | null;
  createdAt: IsoDateTime | null;
  updatedAt: IsoDateTime | null;
  ishidden: boolean | null;
  replyCount: number;
  likeCount: number;
  lastReplyTime: IsoDateTime | null;
  lastReplyUser: string | null;
  lastReplyUserId: number | null;
  myInteractions: MyInteractions;
}

/** 後端 ContentListItemDto（GET ContentApi 的項目） */
export interface ContentListItem {
  contentId: number;
  parentContentId: number | null;
  userId: number;
  username: string | null;
  categoryId: number | null;
  categoryName: string | null;
  title: string | null;
  body: string | null;
  type: number | null;
  createdAt: IsoDateTime | null;
  replyCount: number;
  likeCount: number;
  lastReplyTime: IsoDateTime | null;
  lastReplyUser: string | null;
  lastReplyUserId: number | null;
  previewText: string | null;
  previewImages: string[];
  previewHtml: string | null;
  hasEntrustMission: boolean;
  /** 內文的純文字摘要（後端從內文檔產生，最多 150 字） */
  excerpt: string;
  /** 內文第一張圖片（站內路徑或 http(s) 網址） */
  thumbnailUrl: string | null;
  authorAvatarUrl: string | null;
  lastReplyUserAvatarUrl: string | null;
  /** 登入者自己的互動（未登入時全部為 false） */
  myInteractions: MyInteractions;
}

/** 後端 ContentListResponseDto（GET ContentApi） */
export interface ContentListResponse extends PagedResult<ContentListItem> {
  replyStatsIncluded: boolean;
}

/** GET ContentApi 的查詢參數 */
export interface ContentListQuery {
  categoryId?: number | null;
  keyword?: string;
  /** 以逗號分隔的內容類型，例如 "1,2" */
  types?: string;
  sortBy?: string;
  page?: number;
  pageSize?: number;
}

/** GET ContentApi/{id}/children 的查詢參數 */
export interface ContentChildrenQuery {
  /** 以逗號分隔的內容類型 */
  types?: string;
  page?: number;
  pageSize?: number;
}

/** POST ContentApi 的內容（後端 CreateContentDto；UserId 由後端以登入者設定） */
export interface CreateContentPayload {
  parentContentId?: number | null;
  categoryId?: number | null;
  title: string;
  /** 內文 HTML（後端存成檔案） */
  body: string;
  type: ContentType;
}

/** POST ContentApi 的回應：建立的 Content 實體 */
export interface CreatedContent {
  contentId: number;
  parentContentId: number | null;
  categoryId: number | null;
  userId: number;
  title: string | null;
  body: string | null;
  type: number;
  createdAt: IsoDateTime | null;
  updatedAt: IsoDateTime | null;
  isActive: number;
}

/** 後端 CreateEntrustMissionDto */
export interface CreateEntrustMissionPayload {
  title: string;
  detail: string;
  rewardPoints: number;
  category?: string;
  deadline?: IsoDateTime | null;
  isUrgent?: boolean;
}

/** POST ContentApi/with-entrust-mission 的內容（後端 CreateContentWithEntrustMissionDto） */
export interface CreateContentWithEntrustMissionPayload {
  parentContentId?: number | null;
  categoryId?: number | null;
  title: string;
  body: string;
  type: ContentType;
  entrustMission?: CreateEntrustMissionPayload | null;
}

/** 後端 CreateContentWithEntrustMissionResultDto */
export interface CreateContentWithEntrustMissionResult {
  content: ContentDto;
  entrustMission: ResultDto<unknown>;
}

/** PUT ContentApi/{id} 的內容與回應（後端 UpdateContentDto） */
export interface UpdateContentPayload {
  title: string;
  body: string;
  updatedAt?: IsoDateTime | null;
}

export type ContentChildrenResponse = PagedResult<ContentDto>;

// ===== 互動（ContentInteractionApi） =====

/** 後端 ContentInteractionDto */
export interface ContentInteraction {
  contentInteractionId: number;
  interactionCategoryId: number;
  interactionCategoryName: string | null;
  contentId: number;
  userId: number;
  createdAt: IsoDateTime;
}

/**
 * GET ContentInteractionApi/user/{contentId}（需登入）。
 * 沒有互動時只有 message 與空的 interactions
 */
export interface UserInteractionsResponse {
  message?: string;
  contentId?: number;
  userId?: number;
  interactions: ContentInteraction[];
  count?: number;
}

/** POST ContentInteractionApi 的內容（後端 CreateContentInteractionDto；UserId 由後端以登入者設定） */
export interface ToggleInteractionPayload {
  interactionCategoryId: MemberInteractionCategoryId;
  contentId: number;
}

/** POST ContentInteractionApi 的回應：isRemoved = true 表示這次是取消互動 */
export interface ToggleInteractionResponse {
  message: string | null;
  isRemoved: boolean;
  data: ContentInteraction | null;
}

/** POST ContentInteractionApi/best-answer 的內容（後端 SelectBestAnswerDto） */
export interface SelectBestAnswerPayload {
  entrustMissionId: number;
  contentId: number;
}

/** GET ContentInteractionApi/best-answer/{entrustMissionId} */
export interface BestAnswerResponse {
  entrustMissionId: number;
  /** 尚未選出最佳解答時為 null */
  bestAnswerContentId: number | null;
}

/** POST ContentInteractionApi/best-answer 成功時的 data */
export interface SelectBestAnswerData {
  entrustMissionId: number;
  bestContentId: number;
  /** 獲得賞金的會員（最佳解答的作者） */
  bestUserId: number;
  rewardPoints: number;
  selectedAt: IsoDateTime | null;
}

/** GET ContentApi/user/{userId}/posts（某位會員公開中的主題，由新到舊） */
export interface UserPostsResponse {
  items: ContentDto[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** 後端 CategoryDto（GET CategoryApi；只列出可以使用的分類，停用的不列出） */
export interface CategoryDto {
  id: number;
  parentCategoryId: number | null;
  name: string;
  description: string | null;
  /** 這個分類（不含子分類）的主題數 */
  topicCount: number;
  postCount: number;
}

// ===== 新版討論串頁（ThreadApi） =====

/** 後端 ThreadPostDto：主題 / 回文 / 留言 / 留言回覆，內文 HTML 直接附上（未過濾，顯示前要經 sanitize） */
export interface ThreadPost {
  contentId: number;
  parentContentId: number | null;
  type: ContentType;
  userId: number;
  username: string;
  authorAvatarUrl: string | null;
  title: string;
  /** 內文檔讀不到時為 null */
  bodyHtml: string | null;
  createdAt: IsoDateTime | null;
  updatedAt: IsoDateTime | null;
  likeCount: number;
  /** 直接的回文數（只有主題有） */
  replyCount: number;
  /** 直接的留言數（留言的話為留言回覆數） */
  commentCount: number;
  myInteractions: MyInteractions;
}

/** 後端 ThreadEntrustDto */
export interface ThreadEntrust {
  entrustMissionId: number;
  userId: number;
  title: string;
  rewardPoints: number;
  status: string;
  deadline: IsoDateTime | null;
  bestContentId: number | null;
}

/** 後端 ThreadDetailDto */
export interface ThreadDetail {
  topic: ThreadPost;
  categoryId: number | null;
  categoryName: string | null;
  entrustMission: ThreadEntrust | null;
}

export type ThreadPostOrder = "oldest" | "newest";
