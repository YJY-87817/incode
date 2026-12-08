import { beforeEach, describe, expect, it, vi } from "vitest";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/api/request", () => ({ default: { get, defaults: { baseURL: "https://api.test/api" } } }));

import { datePart, loadPostPreview, summarize } from "./postPreview";

// 要用大括號：beforeEach 回傳的函式會被當成清理函式在測試後執行（回傳 mock 會再呼叫一次 get）
beforeEach(() => {
  get.mockReset();
});

describe("loadPostPreview", () => {
  it("下載內文檔，取第一張圖（補成完整網址）與純文字", async () => {
    get.mockResolvedValue('<p>  哈囉 <b>世界</b> </p><img src="/img/fromApi/a.png"><img src="/img/b.png">');
    const preview = await loadPostPreview("/contents/c1.html");
    expect(get).toHaveBeenCalledWith("https://api.test/contents/c1.html", { responseType: "text" });
    expect(preview).toEqual({ image: "https://api.test/img/fromApi/a.png", text: "哈囉 世界", failed: false });
  });

  it("body 是 HTML 字串時直接解析、不下載", async () => {
    const preview = await loadPostPreview("<p>內文</p>");
    expect(get).not.toHaveBeenCalled();
    expect(preview).toEqual({ image: null, text: "內文", failed: false });
  });

  it("下載失敗時 failed 為 true", async () => {
    get.mockRejectedValue(new Error("404"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await loadPostPreview("/contents/x.html")).toEqual({ image: null, text: "", failed: true });
  });

  it("沒有內文", async () => {
    expect(await loadPostPreview(null)).toEqual({ image: null, text: "", failed: false });
  });
});

describe("summarize / datePart", () => {
  it("超過長度才加上 ...", () => {
    expect(summarize("一二三", 5)).toBe("一二三");
    expect(summarize("一二三四五六", 5)).toBe("一二三四五...");
  });

  it("取日期部分", () => {
    expect(datePart("2026-12-08T10:00:00")).toBe("2026-12-08");
    expect(datePart(null)).toBe("");
  });
});
