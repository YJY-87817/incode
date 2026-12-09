import apiClient from "@/api/request";

export const getContentBaseUrl = () =>
  (apiClient.defaults?.baseURL || "").replace(/\/api$/, "");

/** 後端的相對路徑（/img/...、/contents/...）轉成完整網址；已是 http(s) 網址時不變 */
export const toAbsoluteUrl = (url: unknown): string => {
  if (typeof url !== "string") return "";
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  const baseUrl = getContentBaseUrl();
  if (url.startsWith("/")) return `${baseUrl}${url}`;
  return `${baseUrl}/${url}`;
};
