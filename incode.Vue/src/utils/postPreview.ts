// 文章卡片的預覽：第一張圖與純文字（會員中心的我的文章 / 按讚 / 收藏、個人頁共用）
import apiClient from "@/api/request";
import { toAbsoluteUrl } from "@/utils/contentBody";

export interface PostPreview {
  /** 內文第一張圖片的完整網址，沒有圖片時為 null */
  image: string | null;
  /** 內文的純文字（已去除前後空白） */
  text: string;
  /** 內文檔下載失敗 */
  failed: boolean;
}

/** 文章卡片沒有圖片時的預設圖 */
export const DEFAULT_POST_IMAGE = "https://cdn.vuetifyjs.com/images/cards/forest.jpg";

/** body 是內文檔路徑（/contents/xxx.html）時下載後解析，是 HTML 字串時直接解析 */
export const loadPostPreview = async (body: string | null | undefined): Promise<PostPreview> => {
  if (!body) return { image: null, text: "", failed: false };

  let html = body;
  if (body.toLowerCase().endsWith(".html")) {
    try {
      html = await apiClient.get<string>(toAbsoluteUrl(body), { responseType: "text" });
    } catch (error) {
      console.warn("無法讀取文章內容:", body, error);
      return { image: null, text: "", failed: true };
    }
  }

  const doc = new DOMParser().parseFromString(html, "text/html");
  const src = doc.querySelector("img")?.getAttribute("src");
  return {
    image: src ? toAbsoluteUrl(src) : null,
    text: (doc.body.textContent || "").trim(),
    failed: false,
  };
};

/** 摘要：超過 maxLength 字時截斷並加上「...」 */
export const summarize = (text: string, maxLength: number): string =>
  text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;

/** ISO 日期時間的日期部分（yyyy-MM-dd） */
export const datePart = (value: string | null | undefined): string =>
  value ? value.split("T")[0] : "";

/** 文章卡片需要的文章欄位（ContentDto / ContentListItem 都有） */
export interface PostSource {
  contentId: number;
  title: string | null;
  categoryName: string | null;
  createdAt: string | null;
  body: string | null;
}

export interface PostCard {
  id: number;
  title: string;
  category: string;
  /** yyyy-MM-dd */
  date: string;
  img: string;
  /** 摘要 */
  content: string;
  /** 完整純文字 */
  details: string;
}

/** 下載內文並組成文章卡片（失敗時摘要顯示 failedText） */
export const buildPostCard = async (
  post: PostSource,
  { maxLength = 60, failedText = "無法讀取內容" }: { maxLength?: number; failedText?: string } = {},
): Promise<PostCard> => {
  const preview = await loadPostPreview(post.body);
  let content: string;
  if (preview.failed) content = failedText;
  else if (preview.text) content = summarize(preview.text, maxLength);
  else content = preview.image ? "本篇文章僅包含圖片" : "";

  return {
    id: post.contentId,
    title: post.title || "",
    category: post.categoryName || "",
    date: datePart(post.createdAt),
    img: preview.image || DEFAULT_POST_IMAGE,
    content,
    details: preview.failed ? "內容載入失敗" : preview.text,
  };
};
