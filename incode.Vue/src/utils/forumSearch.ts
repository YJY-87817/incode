// 論壇標題搜尋的關鍵字（網址 ?q=）。後端 GET api/ContentApi 的 keyword 只比對標題，所以長度不超過標題上限
import { TITLE_MAX_LENGTH } from "@/utils/forumCompose";

export const SEARCH_KEYWORD_MAX_LENGTH = TITLE_MAX_LENGTH;

/** 網址或輸入框的值 → 關鍵字；空白或沒有值時回傳 null */
export const normalizeSearchKeyword = (raw: unknown): string | null => {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, SEARCH_KEYWORD_MAX_LENGTH).trim();
  return trimmed ? trimmed : null;
};
