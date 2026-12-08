import { toAbsoluteUrl } from "@/utils/contentBody.js";
import { normalizeRichContent } from "@/utils/sanitizeHtml.js";
import { resolveAuthorAvatar } from "@/stores/forum/avatars";
import { fetchBodyHtmlCached } from "@/stores/forum/contentHtml";
import { asRecord, pickFirst } from "@/stores/forum/loose";
import type { ReplyStats, ThreadItem } from "@/stores/forum/state";
import type { ContentDto } from "@/types/contents";

/**
 * 【數據轉換層】 API 回應（ContentDto）→ 回文 / 留言的顯示資料
 *
 * 下載內文檔並過濾 HTML，取出純文字與圖片網址。
 */
export const buildThreadItem = async (
  item: ContentDto,
  fallbackType: number | null = null,
): Promise<ThreadItem> => {
  const bodyHtml = await fetchBodyHtmlCached(item.body);
  const { sanitizedHtml, textContent, imageUrls } = normalizeRichContent(
    bodyHtml,
    toAbsoluteUrl,
  );

  return {
    id: item.contentId,
    userId: item.userId ?? null,
    author: item.username ?? "",
    authorAvatar: resolveAuthorAvatar(item),
    createdAt: item.createdAt ?? null,
    content: textContent,
    contentHtml: sanitizedHtml,
    contentText: textContent,
    imageUrls,
    type: item.type ?? fallbackType,
    parentContentId: item.parentContentId ?? null,
    categoryId: item.categoryId ?? null,
    title: item.title ?? "",
    likeCount: extractLikeCount(item),
  };
};

/**
 * 【數據提取】 從 API 回應中提取回覆統計資訊
 *
 * - replyCount: 此主題的回覆數量
 * - lastReplyTime: 最後回覆日期
 * - lastReplyUser: 最後回覆的使用者名稱
 * - lastReplyUserId: 最後回覆的使用者 ID
 */
export const extractReplyStats = (item: unknown): ReplyStats => {
  const record = asRecord(item);
  const lastReplyUser = record?.lastReplyUser ?? null;
  const lastReplyUserAvatar = toAbsoluteUrl(
    pickFirst(record, [
      "lastReplyUserAvatar",
      "last_reply_user_avatar",
      "lastReplyAvatar",
      "last_reply_avatar",
      "lastReplyUserImageUrl",
      "last_reply_user_image_url",
      "lastReplyImageUrl",
      "last_reply_image_url",
      "lastReplyImage",
      "last_reply_image",
      "lastReplyUserImage",
      "last_reply_user_image",
    ]) ??
      pickFirst(lastReplyUser, ["imageUrl", "avatarUrl"]) ??
      "",
  );

  return {
    replyCount: (record?.replyCount as number | null | undefined) ?? null,
    lastReplyTime: (record?.lastReplyTime as string | null | undefined) ?? null,
    lastReplyUser: (lastReplyUser as string | null) ?? null,
    lastReplyUserId: (record?.lastReplyUserId as number | null | undefined) ?? null,
    lastReplyUserAvatar,
  };
};

export const extractLikeCountFromInteractions = (item: unknown): number | null => {
  const interactions = pickFirst(item, [
    "interactions",
    "Interactions",
    "contentInteractions",
    "content_interactions",
  ]);

  if (!Array.isArray(interactions)) return null;

  const likeCount = interactions.filter(
    (interaction) => toInteractionCategoryId(interaction) === 1,
  ).length;

  return Math.max(0, likeCount);
};

/**
 * 【數據提取】 按讚數提取（fallback 鏈）
 *
 * 從不同的 API 回應格式中提取按讚數；欄位不存在時改用互動資料計算。
 */
export const extractLikeCount = (item: unknown): number => {
  const candidate =
    pickFirst(item, [
      "likeCount",
      "like_count",
      "likesCount",
      "likes_count",
      "likes",
      "totalLikes",
      "total_likes",
      "thumbsUpCount",
      "thumbs_up_count",
      "interactionLikeCount",
      "interaction_like_count",
    ]) ?? null;

  // 欄位不存在（null / 空字串）時不能直接 Number()：Number(null) 是 0，會讓下面的備援永遠不會執行
  if (candidate !== null && candidate !== "") {
    const value = Number(candidate);
    if (Number.isFinite(value)) return Math.max(0, value);
  }

  // 最後的 fallback：依據使用者互動資料一筆一筆計算點讚數。
  const fromInteractions = extractLikeCountFromInteractions(item);
  if (fromInteractions !== null && Number.isFinite(fromInteractions)) {
    return Math.max(0, fromInteractions);
  }

  return 0;
};

export interface PreviewPayload {
  previewHtml: string | null;
  previewText: string | null;
  previewImages: unknown;
}

export const extractPreviewPayload = (item: unknown): PreviewPayload | null => {
  const previewHtml =
    (pickFirst(item, [
      "previewHtml",
      "preview_html",
      "bodyPreviewHtml",
      "body_preview_html",
      "bodyHtml",
      "body_html",
    ]) as string | undefined) ?? null;
  const previewText =
    (pickFirst(item, [
      "previewText",
      "preview_text",
      "bodyPreviewText",
      "body_preview_text",
      "bodyText",
      "body_text",
    ]) as string | undefined) ?? null;
  const previewImages =
    pickFirst(item, [
      "previewImages",
      "preview_images",
      "imageUrls",
      "image_urls",
    ]) ?? null;

  if (!previewHtml && !previewText && !previewImages) return null;

  return {
    previewHtml,
    previewText,
    previewImages,
  };
};

export interface NormalizedCategory {
  id: number | undefined;
  name: string;
  description: string | null;
  postCount: number;
}

export const normalizeCategory = (
  raw: unknown,
  fallbackName = "",
): NormalizedCategory | null => {
  if (!raw) return null;
  const source = asRecord(raw)?.data ?? raw;
  if (Array.isArray(source)) return null;

  const id = pickFirst(source, [
    "id",
    "content_category_id",
    "categoryId",
    "category_id",
  ]) as number | undefined;
  const name =
    (pickFirst(source, ["name", "categoryName", "category_name"]) as
      | string
      | undefined) ?? fallbackName;

  if (!id && !name) return null;

  return {
    id,
    name,
    description: (asRecord(source)?.description as string | undefined) ?? null,
    postCount:
      (pickFirst(source, ["postCount", "post_count"]) as number | undefined) ?? 0,
  };
};

export const toInteractionCategoryId = (record: unknown): number | null => {
  const categoryId = Number(
    pickFirst(record, [
      "interactionCategoryId",
      "interaction_category_id",
      "categoryId",
      "category_id",
    ]) ?? null,
  );
  return Number.isFinite(categoryId) ? categoryId : null;
};
