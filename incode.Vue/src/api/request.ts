import axios, { type AxiosInstance, type AxiosRequestConfig } from "axios";
import { installAuthInterceptor } from "@/api/authInterceptor";

/**
 * apiClient 的回應攔截器直接回傳 response.data，呼叫端拿到的是 body 而不是 AxiosResponse。
 * axios 本身的型別不知道這件事，所以以這個介面描述：T 為後端回傳的 body 型別。
 */
export interface ApiClient {
  get<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T>;
  delete<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T>;
  post<T = unknown>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig,
  ): Promise<T>;
  put<T = unknown>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig,
  ): Promise<T>;
  interceptors: AxiosInstance["interceptors"];
  defaults: AxiosInstance["defaults"];
}

const instance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api",
  // 在這裡改timeout時間
  timeout: 500000,
  headers: { "Content-Type": "application/json" },
  // 帶上登入 Cookie (後端圖片上傳等 API 需要登入)；
  // axios.create 建立時就複製預設值，不會吃到 main.js 之後才設定的 axios.defaults.withCredentials
  withCredentials: true,
});

// 401：登入逾時時清除登入狀態並導向登入頁（未登入時交給呼叫端，見 authInterceptor.ts）
installAuthInterceptor(instance);

// 回傳 response.data（使用 apiClient 的呼叫端直接拿到 body）
instance.interceptors.response.use((response) => response.data);

const apiClient = instance as unknown as ApiClient;

export default apiClient;
