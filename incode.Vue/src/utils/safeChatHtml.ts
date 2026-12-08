import DOMPurify from "dompurify";
import { escapeHtml } from "@/utils/html";

/** 聊天訊息中決定顯示方式的欄位 */
export interface ChatMessageLike {
  role?: string;
  text?: string | null;
}

// 聊天訊息顯示前（v-html）一律經過這裡：
// - 使用者輸入一律當純文字（跳脫 HTML）
// - AI / 客服 / 系統訊息允許格式（Markdown 轉出的 HTML），但先用 DOMPurify 移除 script、事件屬性、javascript: 連結等
export const toSafeHtml = (msg: ChatMessageLike | null | undefined): string => {
  if (!msg?.text) return "";
  if (msg.role === "user") return escapeHtml(msg.text);
  return DOMPurify.sanitize(msg.text, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ["target"],
  });
};
