// 新版論壇編輯器（ComposeDialog）的表單、檢查與送出內容（與後端 DTO 的長度規則相同）
import type { CreateEntrustMissionPayload } from "@/types/contents";

/** 後端 ContentLimits.MaxTitleLength */
export const TITLE_MAX_LENGTH = 200;
/** 後端 CreateEntrustMissionDto 的 [StringLength] */
export const ENTRUST_TITLE_MAX_LENGTH = 150;
export const ENTRUST_DETAIL_MAX_LENGTH = 500;
export const ENTRUST_CATEGORY_MAX_LENGTH = 50;
/** 後端 CreateCategoryDto（ContentCategoryStatus） */
export const CATEGORY_NAME_MIN_LENGTH = 2;
export const CATEGORY_NAME_MAX_LENGTH = 50;
export const CATEGORY_DESCRIPTION_MAX_LENGTH = 200;

export interface EntrustForm {
  title: string;
  detail: string;
  /** 輸入框的值（字串），送出時轉成整數 */
  rewardPoints: string;
  category: string;
  /** yyyy-MM-dd，空字串為沒有截止日期 */
  deadline: string;
}

export interface ComposeForm {
  categoryId: number | null;
  title: string;
  body: string;
  entrustEnabled: boolean;
  entrust: EntrustForm;
}

export const emptyEntrustForm = (): EntrustForm => ({ title: "", detail: "", rewardPoints: "", category: "", deadline: "" });

export const emptyComposeForm = (categoryId: number | null = null): ComposeForm => ({
  categoryId,
  title: "",
  body: "",
  entrustEnabled: false,
  entrust: emptyEntrustForm(),
});

/** 內文是否有內容：有文字，或有圖片 / 影片（只有空段落的 HTML 不算） */
export const bodyHasContent = (html: string): boolean => {
  if (!html || !html.trim()) return false;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const text = (doc.body.textContent || "").replace(/\u00a0/g, " ").trim();
  return text.length > 0 || doc.body.querySelector("img, video, audio, iframe") !== null;
};

/** 表單是否有任何使用者輸入（沒有時不保留草稿）；預先帶入的分類不算 */
export const composeHasInput = (form: ComposeForm): boolean =>
  form.title.trim().length > 0 ||
  bodyHasContent(form.body) ||
  (form.entrustEnabled && Object.values(form.entrust).some((value) => value.trim().length > 0));

const isPositiveInteger = (value: string): boolean => /^\d+$/.test(value.trim()) && Number(value) >= 1 && Number(value) <= 2147483647;

/** 今天（使用者時區）的 yyyy-MM-dd，截止日期最早只能選今天 */
export const todayDateString = (now = new Date()): string => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

export type ComposeMode = "post" | "reply" | "edit";

/**
 * 檢查表單，回傳第一個錯誤訊息（沒有錯誤回傳 null）。
 * 只有發新主題要選分類、可以建立委託；requireTitle 為 false（回文、編輯回文 / 留言）時不檢查標題
 */
export const validateCompose = (
  form: ComposeForm,
  mode: ComposeMode,
  now = new Date(),
  { requireTitle = mode !== "reply" }: { requireTitle?: boolean } = {},
): string | null => {
  if (mode === "post" && !form.categoryId) return "請選擇分類";
  const title = form.title.trim();
  if (requireTitle && !title) return "請輸入標題";
  if (title.length > TITLE_MAX_LENGTH) return `標題最多 ${TITLE_MAX_LENGTH} 字`;
  if (!bodyHasContent(form.body)) return "請輸入內文";

  if (mode === "post" && form.entrustEnabled) {
    const e = form.entrust;
    if (!e.title.trim()) return "請輸入委託標題";
    if (e.title.trim().length > ENTRUST_TITLE_MAX_LENGTH) return `委託標題最多 ${ENTRUST_TITLE_MAX_LENGTH} 字`;
    if (!e.category.trim()) return "請輸入委託類別";
    if (e.category.trim().length > ENTRUST_CATEGORY_MAX_LENGTH) return `委託類別最多 ${ENTRUST_CATEGORY_MAX_LENGTH} 字`;
    if (!isPositiveInteger(e.rewardPoints)) return "賞金必須是大於 0 的整數";
    if (!e.detail.trim()) return "請輸入委託說明";
    if (e.detail.trim().length > ENTRUST_DETAIL_MAX_LENGTH) return `委託說明最多 ${ENTRUST_DETAIL_MAX_LENGTH} 字`;
    if (e.deadline && e.deadline < todayDateString(now)) return "截止日期不能是過去的日期";
  }
  return null;
};

/**
 * 委託的送出內容。截止日期是「那一天結束前」：後端以時間比對，只送日期會變成當天 00:00，
 * 選今天時一律被判定為過去時間
 */
export const buildEntrustPayload = (entrust: EntrustForm): CreateEntrustMissionPayload => ({
  title: entrust.title.trim(),
  detail: entrust.detail.trim(),
  rewardPoints: Number(entrust.rewardPoints.trim()),
  category: entrust.category.trim(),
  deadline: entrust.deadline ? `${entrust.deadline}T23:59:59` : null,
});

const str = (value: unknown): string => (typeof value === "string" ? value : "");

/** 從草稿還原表單（localStorage 的資料不一定完整，缺少或型別不符的欄位用空值） */
export const normalizeComposeForm = (raw: unknown): ComposeForm => {
  const value = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const entrust = (value.entrust && typeof value.entrust === "object" ? value.entrust : {}) as Record<string, unknown>;
  const categoryId = Number(value.categoryId);
  return {
    categoryId: Number.isInteger(categoryId) && categoryId > 0 ? categoryId : null,
    title: str(value.title),
    body: str(value.body),
    entrustEnabled: value.entrustEnabled === true,
    entrust: {
      title: str(entrust.title),
      detail: str(entrust.detail),
      rewardPoints: typeof entrust.rewardPoints === "number" ? String(entrust.rewardPoints) : str(entrust.rewardPoints),
      category: str(entrust.category),
      deadline: str(entrust.deadline),
    },
  };
};
