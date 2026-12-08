// 讀取欄位名稱不固定的舊資料（論壇的 normalizers / avatars / entrustMeta 用）。
// 新程式請直接使用 src/types/ 的 DTO 型別，不要再增加欄位名稱的備援。

export type LooseRecord = Record<string, unknown>;

export const asRecord = (value: unknown): LooseRecord | null =>
  value !== null && typeof value === "object" ? (value as LooseRecord) : null;

/** 依序取第一個不是 null / undefined 的欄位（等同 `a ?? b ?? c`），都沒有時回傳 undefined */
export const pickFirst = (source: unknown, keys: readonly string[]): unknown => {
  const record = asRecord(source);
  if (!record) return undefined;
  for (const key of keys) {
    const value = record[key];
    if (value !== null && value !== undefined) return value;
  }
  return undefined;
};
