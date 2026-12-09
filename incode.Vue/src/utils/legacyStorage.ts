// 刪除已移除功能留在瀏覽器的資料
// - "forum"：舊版論壇 store（forumStore，pinia-plugin-persistedstate）的資料，含舊版的多份草稿。
//   論壇重寫後（修正紀錄 68）已沒有程式讀取；新版編輯器的草稿在 incode:forum-draft:*（utils/forumDraft.ts）
const LEGACY_KEYS = ["forum"];

export const removeLegacyStorage = (storage: Storage | null = typeof window !== "undefined" ? window.localStorage : null): void => {
  if (!storage) return;
  for (const key of LEGACY_KEYS) {
    try {
      storage.removeItem(key);
    } catch {
      // 瀏覽器停用儲存空間時忽略
    }
  }
};
