// 論壇編輯器的草稿：每種內容一份（新主題一份、每個主題的回文一份、每篇文章的編輯各一份），自動存在 localStorage。
// 以會員 ID 區分，換帳號登入不會看到別人的草稿；送出成功或按「捨棄草稿」時刪除，登出時全部刪除
export const DRAFT_STORAGE_PREFIX = "incode:forum-draft:";
const DRAFT_VERSION = 1;

/** 草稿對象：新主題（只有一份）、回覆某個主題（contentId 為主題）或編輯某篇文章 */
export type DraftTarget = { kind: "topic" } | { kind: "reply"; contentId: number } | { kind: "edit"; contentId: number };

export interface StoredDraft<T> {
  savedAt: string;
  data: T;
}

export type SaveDraftResult = "saved" | "quota-exceeded" | "unavailable";

export const draftStorageKey = (userId: number, target: DraftTarget): string =>
  `${DRAFT_STORAGE_PREFIX}${userId}:${target.kind === "topic" ? "topic" : `${target.kind}-${target.contentId}`}`;

const storage = (): Storage | null => {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    // 瀏覽器停用儲存空間時存取 localStorage 會丟例外
    return null;
  }
};

/** 讀取草稿；格式不符（舊版本、被手動改壞）時當成沒有草稿並刪除 */
export const loadDraft = <T>(userId: number, target: DraftTarget): StoredDraft<T> | null => {
  const store = storage();
  if (!store) return null;
  const key = draftStorageKey(userId, target);
  const raw = store.getItem(key);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { version?: unknown; savedAt?: unknown; data?: unknown };
    if (parsed?.version === DRAFT_VERSION && typeof parsed.savedAt === "string" && parsed.data && typeof parsed.data === "object") {
      return { savedAt: parsed.savedAt, data: parsed.data as T };
    }
  } catch {
    // 忽略，下面刪除
  }
  store.removeItem(key);
  return null;
};

export const saveDraft = <T>(userId: number, target: DraftTarget, data: T, now = new Date()): SaveDraftResult => {
  const store = storage();
  if (!store) return "unavailable";
  try {
    store.setItem(draftStorageKey(userId, target), JSON.stringify({ version: DRAFT_VERSION, savedAt: now.toISOString(), data }));
    return "saved";
  } catch (err) {
    // 內嵌 base64 圖片（上傳失敗時編輯器的備援）可能超過 localStorage 的容量
    console.warn("草稿儲存失敗:", err);
    return "quota-exceeded";
  }
};

export const clearDraft = (userId: number, target: DraftTarget): void => {
  storage()?.removeItem(draftStorageKey(userId, target));
};

/** 刪除這個瀏覽器裡所有會員的論壇草稿（登出時呼叫，共用電腦上不留下內容） */
export const clearAllDrafts = (): void => {
  const store = storage();
  if (!store) return;
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key?.startsWith(DRAFT_STORAGE_PREFIX)) keys.push(key);
  }
  keys.forEach((key) => store.removeItem(key));
};
