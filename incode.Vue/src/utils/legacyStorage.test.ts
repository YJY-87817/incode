import { describe, expect, it } from "vitest";
import { removeLegacyStorage } from "@/utils/legacyStorage";

describe("removeLegacyStorage", () => {
  it("只刪除舊版論壇的資料", () => {
    localStorage.setItem("forum", "{}");
    localStorage.setItem("incode:forum-draft:1:topic", "{}");
    localStorage.setItem("cart", "{}");
    removeLegacyStorage();
    expect(localStorage.getItem("forum")).toBeNull();
    expect(localStorage.getItem("incode:forum-draft:1:topic")).toBe("{}");
    expect(localStorage.getItem("cart")).toBe("{}");
  });
});
