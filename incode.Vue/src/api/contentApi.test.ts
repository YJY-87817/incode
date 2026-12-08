import { describe, it, expect, vi, beforeEach } from "vitest";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/api/request", () => ({ default: { get } }));

import contentApi from "./contentApi";

beforeEach(() => {
  get.mockReset();
});

describe("getUserPosts", () => {
  it("以會員 ID 查詢公開中的主題，預設每頁 12 筆", async () => {
    get.mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 12, totalPages: 0 });
    await contentApi.getUserPosts(8);
    expect(get).toHaveBeenCalledWith("/ContentApi/user/8/posts", { params: { page: 1, pageSize: 12 } });
  });

  it("可以指定頁碼", async () => {
    get.mockResolvedValue({ items: [], totalCount: 0, page: 2, pageSize: 12, totalPages: 0 });
    await contentApi.getUserPosts(8, { page: 2 });
    expect(get).toHaveBeenCalledWith("/ContentApi/user/8/posts", { params: { page: 2, pageSize: 12 } });
  });
});
