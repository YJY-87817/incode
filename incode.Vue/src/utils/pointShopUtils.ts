// 點數商城共用工具
import { isAxiosError } from "axios";
import type { ResultDto } from "@/types/api";

export { escapeHtml } from "@/utils/html";

const baseUrl = import.meta.env.VITE_BASE_URL;

// 商品圖片網址，沒有圖片時顯示預設圖
export const productImageUrl = (imageName: string | null | undefined): string =>
  `${baseUrl}/img/product/${imageName || "NoImage.png"}`;

// 訂單狀態 (需與後端 / 後台一致)
export const ORDER_STATUS = Object.freeze({
  PENDING: "待處理",
  SHIPPED: "已出貨",
  COMPLETED: "已完成",
  CANCELED: "已取消",
  OTHER: "其他",
} as const);

export type OrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];

// 手機號碼去除 - 與空白
export const normalizePhone = (phone = ""): string => phone.trim().replace(/[- ]/g, "");

// 台灣手機號碼：09 開頭共 10 碼
export const isValidMobile = (phone: string): boolean => /^09\d{8}$/.test(normalizePhone(phone));

type DateInput = string | number | Date | null | undefined;

// 日期時間格式 (yyyy/MM/dd HH:mm)
export const formatDateTime = (value: DateInput): string =>
  value
    ? new Date(value).toLocaleString("zh-TW", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "";

export const formatDate = (value: DateInput): string =>
  value ? new Date(value).toLocaleDateString("zh-TW") : "";

// 後端業務失敗時回傳 HTTP 200 + ok:false，需要自行判斷
export class ApiFailError extends Error {}

/** 回傳 ResultDTO；ok 為 false 時丟出 ApiFailError（訊息為後端的 message） */
export const ensureOk = <T>(res: { data: ResultDto<T> }): ResultDto<T> => {
  if (!res.data.ok) throw new ApiFailError(res.data.message || "操作失敗");
  return res.data;
};

const responseOf = (error: unknown) =>
  isAxiosError<{ message?: unknown }>(error)
    ? error.response
    : (error as { response?: { status?: number; data?: { message?: unknown } } } | null)?.response;

// 業務失敗 (庫存 / 點數不足、訂單狀態已變更等)：
// 後端以 4xx + { ok:false, message } 回應，或舊版的 200 + ok:false
export const isBusinessError = (error: unknown): boolean => {
  if (error instanceof ApiFailError) return true;
  const status = responseOf(error)?.status;
  return status !== undefined && status >= 400 && status < 500 && status !== 401;
};

// 有後端訊息就顯示後端訊息，否則 (網路錯誤等) 顯示通用訊息
export const errorText = (error: unknown, fallback = "請稍後再試"): string => {
  if (error instanceof ApiFailError) return error.message;
  const message = responseOf(error)?.data?.message;
  return typeof message === "string" && message ? message : fallback;
};

export interface ShippingInput {
  name?: string;
  phone?: string;
  address?: string;
}

// 寄送資料驗證 (結帳、修改寄送資料共用)，回傳錯誤訊息，通過則回傳 null
export const validateShipping = ({ name = "", phone = "", address = "" }: ShippingInput): string | null => {
  if (!name.trim()) return "請填寫收件人姓名";
  if (!phone.trim()) return "請填寫聯絡電話";
  if (!address.trim()) return "請填寫寄送地址";
  if (!/^[一-龥a-zA-Z\s]{2,10}$/.test(name.trim()))
    return "姓名請輸入2-10個中文或英文字元";
  if (!isValidMobile(phone)) return "請輸入正確的手機號碼格式（09xxxxxxxx）";
  if (address.trim().length < 5) return "地址至少需要5個字元";
  return null;
};
