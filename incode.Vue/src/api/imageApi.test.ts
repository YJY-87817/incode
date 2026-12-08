import { describe, it, expect, vi, beforeEach } from "vitest";

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock("@/api/request", () => ({ default: { post } }));
vi.mock("@/utils/contentBody.js", () => ({
  toAbsoluteUrl: (url: string) => `https://api.test${url}`,
}));

import { uploadImage } from "./imageApi";

beforeEach(() => {
  post.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const file = (name: string) => new File(["x"], name, { type: "image/png" });

describe("uploadImage", () => {
  it("單一檔案回傳一個絕對網址", async () => {
    post.mockResolvedValue({ urls: ["/img/fromApi/a.png"] });
    await expect(uploadImage(file("a.png"))).resolves.toBe(
      "https://api.test/img/fromApi/a.png",
    );
    const form = post.mock.calls[0][1] as FormData;
    expect(form.getAll("files")).toHaveLength(1);
  });

  it("多個檔案回傳網址陣列", async () => {
    post.mockResolvedValue({ urls: ["/img/fromApi/a.png", " /img/fromApi/b.png "] });
    await expect(uploadImage([file("a.png"), file("b.png")])).resolves.toEqual([
      "https://api.test/img/fromApi/a.png",
      "https://api.test/img/fromApi/b.png",
    ]);
  });

  it("後端沒有回傳網址時丟出錯誤", async () => {
    post.mockResolvedValue({ urls: [] });
    await expect(uploadImage(file("a.png"))).rejects.toThrow("後端未回傳圖片網址");
  });
});
