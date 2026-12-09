import { describe, expect, it } from "vitest";
import { SEARCH_KEYWORD_MAX_LENGTH, normalizeSearchKeyword } from "@/utils/forumSearch";

describe("normalizeSearchKeyword", () => {
  it("去掉前後空白，空白或沒有值時為 null", () => {
    expect(normalizeSearchKeyword("  Vue 3  ")).toBe("Vue 3");
    expect(normalizeSearchKeyword("   ")).toBeNull();
    expect(normalizeSearchKeyword("")).toBeNull();
    expect(normalizeSearchKeyword(undefined)).toBeNull();
    expect(normalizeSearchKeyword(null)).toBeNull();
    expect(normalizeSearchKeyword(3)).toBeNull();
  });

  it("網址重複的參數取第一個", () => {
    expect(normalizeSearchKeyword(["a", "b"])).toBe("a");
    expect(normalizeSearchKeyword([null, "b"])).toBeNull();
  });

  it("超過標題長度時截短", () => {
    expect(normalizeSearchKeyword("x".repeat(SEARCH_KEYWORD_MAX_LENGTH + 50))).toHaveLength(SEARCH_KEYWORD_MAX_LENGTH);
  });
});
