// 編輯器內容自動存成草稿（停止輸入一段時間後儲存；關閉頁面 / 元件卸載時立即儲存）
import { onScopeDispose, ref, watch, type Ref } from "vue";
import { clearDraft, saveDraft, type DraftTarget } from "@/utils/forumDraft";

export type AutosaveStatus = "idle" | "saved" | "quota-exceeded" | "unavailable";

export interface DraftAutosaveOptions<T> {
  /** 目前登入的會員；沒有時不儲存 */
  userId: Ref<number | null>;
  target: Ref<DraftTarget | null>;
  data: Ref<T>;
  /** 是否值得保留（沒有輸入或與原文相同時刪除草稿） */
  shouldKeep: (data: T) => boolean;
  /** false 時不儲存（例如載入原文中、已送出） */
  enabled: Ref<boolean>;
  delayMs?: number;
}

export function useDraftAutosave<T>(options: DraftAutosaveOptions<T>) {
  const { userId, target, data, shouldKeep, enabled, delayMs = 800 } = options;
  const status = ref<AutosaveStatus>("idle");
  const savedAt = ref<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending = false;

  const cancelTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const flush = () => {
    cancelTimer();
    if (!pending) return;
    pending = false;
    const uid = userId.value;
    const tgt = target.value;
    if (!uid || !tgt || !enabled.value) return;
    if (!shouldKeep(data.value)) {
      clearDraft(uid, tgt);
      status.value = "idle";
      savedAt.value = null;
      return;
    }
    const now = new Date();
    const result = saveDraft(uid, tgt, data.value, now);
    status.value = result === "saved" ? "saved" : result;
    if (result === "saved") savedAt.value = now.toISOString();
  };

  /** 放棄尚未儲存的變更並清除狀態，不刪除已存的草稿（登出 / 換帳號時：userId 已經不是原本的會員） */
  const reset = () => {
    cancelTimer();
    pending = false;
    status.value = "idle";
    savedAt.value = null;
  };

  /** 刪除草稿，並放棄尚未儲存的變更 */
  const discard = () => {
    reset();
    if (userId.value && target.value) clearDraft(userId.value, target.value);
  };

  watch(
    data,
    () => {
      if (!enabled.value) return;
      pending = true;
      cancelTimer();
      timer = setTimeout(flush, delayMs);
    },
    { deep: true },
  );

  const onPageHide = () => flush();
  if (typeof window !== "undefined") window.addEventListener("pagehide", onPageHide);

  onScopeDispose(() => {
    flush();
    if (typeof window !== "undefined") window.removeEventListener("pagehide", onPageHide);
  });

  return { status, savedAt, flush, reset, discard };
}
