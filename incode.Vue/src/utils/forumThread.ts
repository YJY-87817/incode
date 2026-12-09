// 新版討論串頁的顯示與送出用小工具
import { escapeHtml } from "@/utils/html";
import { TITLE_MAX_LENGTH } from "@/utils/forumCompose";

/** 回文 / 留言的標題：與舊版相同的「Re: 主題標題」（資料庫的 title 不能是 null），超過長度時截短 */
export const buildReplyTitle = (parentTitle: string | null | undefined): string => {
  const base = String(parentTitle ?? "").trim();
  const title = base ? `Re: ${base}` : "Re:";
  return title.length > TITLE_MAX_LENGTH ? `${title.slice(0, TITLE_MAX_LENGTH - 1)}…` : title;
};

/** 回文的標題是自動產生的「Re: …」時不顯示，會員自己寫的標題（舊版回文）才顯示 */
export const isAutoReplyTitle = (title: string | null | undefined): boolean => {
  const value = String(title ?? "").trim();
  return value === "" || /^re:/i.test(value);
};

/** 留言（純文字輸入）轉成內文 HTML：跳脫後保留換行 */
export const commentTextToHtml = (text: string): string =>
  `<p>${escapeHtml(text.trim()).replace(/\r?\n/g, "<br>")}</p>`;

/** 留言的長度上限（純文字，避免一則留言塞進大量內容；完整內文仍受後端 500 萬字元限制） */
export const COMMENT_MAX_LENGTH = 2000;

/** 編輯過：更新時間比建立時間晚超過 1 分鐘（建立時兩者幾乎相同） */
export const isEdited = (createdAt: string | null, updatedAt: string | null): boolean => {
  if (!createdAt || !updatedAt) return false;
  return new Date(updatedAt).getTime() - new Date(createdAt).getTime() > 60_000;
};

const ENTRUST_STATUS_LABELS: Record<string, string> = {
  open: "徵求中",
  in_progress: "進行中",
  completed: "已結案",
  cancelled: "已取消",
  expired: "已過期",
};

export const entrustStatusLabel = (status: string): string => ENTRUST_STATUS_LABELS[status] ?? status;

/** 委託仍在徵求解答（可以回覆爭取賞金） */
export const isEntrustOpen = (status: string): boolean => status === "open" || status === "in_progress";
