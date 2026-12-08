// 從 axios 錯誤取出後端給使用者看的訊息（ResultDTO 的 message，或 ASP.NET 模型驗證錯誤的第一則）
import { isAxiosError } from "axios";

interface ErrorBody {
  message?: unknown;
  /** ASP.NET [ApiController] 模型驗證失敗：{ errors: { 欄位: [訊息] } } */
  errors?: Record<string, unknown>;
}

/** 後端回應的訊息；沒有時（網路錯誤、非 axios 錯誤）回傳 fallback */
export const apiErrorMessage = (error: unknown, fallback = "請稍後再試"): string => {
  if (!isAxiosError<ErrorBody>(error)) return fallback;
  const data = error.response?.data;
  if (typeof data?.message === "string" && data.message) return data.message;
  const first = data?.errors ? Object.values(data.errors).flat()[0] : undefined;
  return typeof first === "string" && first ? first : fallback;
};

/** HTTP 狀態碼（非 axios 錯誤或沒有回應時為 undefined） */
export const apiErrorStatus = (error: unknown): number | undefined =>
  isAxiosError(error) ? error.response?.status : undefined;
