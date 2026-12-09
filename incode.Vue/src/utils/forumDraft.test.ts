import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearAllDrafts, clearDraft, draftStorageKey, loadDraft, saveDraft } from "@/utils/forumDraft";

describe("forumDraft", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("每種內容一份，並以會員區分", () => {
    expect(draftStorageKey(7, { kind: "topic" })).toBe("incode:forum-draft:7:topic");
    expect(draftStorageKey(7, { kind: "edit", contentId: 12 })).toBe("incode:forum-draft:7:edit-12");
    expect(draftStorageKey(7, { kind: "reply", contentId: 12 })).toBe("incode:forum-draft:7:reply-12");

    saveDraft(7, { kind: "topic" }, { title: "a" }, new Date("2026-12-09T01:02:03Z"));
    saveDraft(7, { kind: "topic" }, { title: "b" });
    expect(loadDraft<{ title: string }>(7, { kind: "topic" })?.data.title).toBe("b");
    expect(loadDraft(8, { kind: "topic" })).toBeNull();
    expect(loadDraft(7, { kind: "edit", contentId: 12 })).toBeNull();
  });

  it("保存時間與刪除", () => {
    saveDraft(1, { kind: "edit", contentId: 3 }, { body: "x" }, new Date("2026-12-09T01:02:03Z"));
    expect(loadDraft(1, { kind: "edit", contentId: 3 })?.savedAt).toBe("2026-12-09T01:02:03.000Z");
    clearDraft(1, { kind: "edit", contentId: 3 });
    expect(loadDraft(1, { kind: "edit", contentId: 3 })).toBeNull();
  });

  it("格式不符的資料當成沒有草稿並刪除", () => {
    const key = draftStorageKey(1, { kind: "topic" });
    for (const raw of ["not json", '{"version":99,"savedAt":"x","data":{}}', '{"version":1,"data":{}}', "null"]) {
      localStorage.setItem(key, raw);
      expect(loadDraft(1, { kind: "topic" })).toBeNull();
      expect(localStorage.getItem(key)).toBeNull();
    }
  });

  it("超過容量時回報失敗而不丟例外", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(saveDraft(1, { kind: "topic" }, { body: "x" })).toBe("quota-exceeded");
    spy.mockRestore();
  });

  it("clearAllDrafts 刪除所有會員的草稿，不動其他資料", () => {
    saveDraft(7, { kind: "topic" }, { title: "a" });
    saveDraft(8, { kind: "edit", contentId: 3 }, { title: "b" });
    localStorage.setItem("auth", "keep");
    clearAllDrafts();
    expect(loadDraft(7, { kind: "topic" })).toBeNull();
    expect(loadDraft(8, { kind: "edit", contentId: 3 })).toBeNull();
    expect(localStorage.getItem("auth")).toBe("keep");
  });
});
