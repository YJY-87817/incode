import { describe, expect, it } from "vitest";
import { AxiosError, AxiosHeaders } from "axios";
import { apiErrorMessage, apiErrorStatus } from "./apiError";

const axiosError = (status: number, data: unknown) =>
  new AxiosError("fail", "ERR", undefined, undefined, {
    status,
    statusText: "",
    headers: {},
    config: { headers: new AxiosHeaders() },
    data,
  });

describe("apiErrorMessage", () => {
  it("回傳後端的 message", () => {
    expect(apiErrorMessage(axiosError(400, { ok: false, message: "點數不足" }))).toBe("點數不足");
  });

  it("沒有 message 時取模型驗證錯誤的第一則", () => {
    const error = axiosError(400, { errors: { NewPassword: ["密碼需為 6～100 碼"], Email: ["格式錯誤"] } });
    expect(apiErrorMessage(error)).toBe("密碼需為 6～100 碼");
  });

  it("網路錯誤、非 axios 錯誤回傳 fallback", () => {
    expect(apiErrorMessage(new AxiosError("Network Error"), "連線失敗")).toBe("連線失敗");
    expect(apiErrorMessage(new Error("x"))).toBe("請稍後再試");
    expect(apiErrorMessage(axiosError(500, "<html>"), "錯誤")).toBe("錯誤");
  });
});

describe("apiErrorStatus", () => {
  it("取出狀態碼", () => {
    expect(apiErrorStatus(axiosError(401, {}))).toBe(401);
    expect(apiErrorStatus(new Error("x"))).toBeUndefined();
  });
});
