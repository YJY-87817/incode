import { describe, it, expect, vi, beforeEach } from "vitest";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/api/request", () => ({ default: { get } }));

import contentInteractionApi from "./contentInteractionApi";

beforeEach(() => {
  get.mockReset();
});

describe("getBestAnswerResolution", () => {
  it("後端有最佳解答：回傳該內容，isExplicit = true", async () => {
    get.mockResolvedValue({ entrustMissionId: 7, bestAnswerContentId: 42 });
    const result = await contentInteractionApi.getBestAnswerResolution({
      entrustMissionId: 7,
      fallbackBestAnswerContentId: 5,
    });
    expect(get).toHaveBeenCalledWith("/ContentInteractionApi/best-answer/7");
    expect(result).toEqual({ contentId: 42, isExplicit: true });
  });

  it("後端回答尚未選出（null）：contentId 為 null 且 isExplicit = true（不使用 fallback）", async () => {
    get.mockResolvedValue({ entrustMissionId: 7, bestAnswerContentId: null });
    const result = await contentInteractionApi.getBestAnswerResolution({
      entrustMissionId: 7,
      fallbackBestAnswerContentId: 5,
    });
    expect(result).toEqual({ contentId: null, isExplicit: true });
  });

  it("查詢失敗：回傳 fallback，isExplicit = false", async () => {
    get.mockRejectedValue(new Error("network"));
    const result = await contentInteractionApi.getBestAnswerResolution({
      entrustMissionId: 7,
      fallbackBestAnswerContentId: 5,
    });
    expect(result).toEqual({ contentId: 5, isExplicit: false });
  });

  it("沒有委託任務：不呼叫 API，回傳 fallback", async () => {
    const result = await contentInteractionApi.getBestAnswerResolution({
      entrustMissionId: null,
      fallbackBestAnswerContentId: null,
    });
    expect(get).not.toHaveBeenCalled();
    expect(result).toEqual({ contentId: null, isExplicit: false });
  });
});
