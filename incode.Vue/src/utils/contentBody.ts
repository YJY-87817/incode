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

const looksLikeHtml = (value: string | null | undefined): boolean => /<[^>]+>/.test(value || "");

/** 取得內文 HTML：body 是 HTML 時直接回傳，是內文檔路徑時下載（失敗回傳空字串） */
export const fetchBodyHtml = async (
  body: string | null | undefined,
): Promise<string> => {
  if (!body) return "";
  if (looksLikeHtml(body)) return body;

  const url = toAbsoluteUrl(body);
  try {
    const response = await apiClient.get<string>(url, { responseType: "text" });
    return response;
  } catch (error) {
    console.error("讀取內容 HTML 失敗:", error);
    return "";
  }
};

/**
 * 解析貼文內容，提取文字和圖片URLs
 *
 * 功能：
 * 1. 使用正則表達式萃取 HTTP/HTTPS 圖片URL
 * 2. 支援 .png, .jpg, .jpeg, .gif, .webp, .bmp 格式
 * 3. 移除重複的URL
 * 4. 清理純文字部分 (移除URL、多餘換行)
 * 5. 若無文字但有圖片，顯示 "(已附圖片)"
 *
 */
export const parseBodyContent = (
  body: string | null | undefined,
): { textContent: string; imageUrls: string[] } => {
  const raw = body || "";

  // 正則：完整的 http/https 圖片 URL
  // 支援的格式：.png, .jpe?g, .gif, .webp, .bmp
  const absolutePattern =
    /https?:\/\/[^\s()[\]]+\.(?:png|jpe?g|gif|webp|bmp)/gi;
  const rootRelativePattern =
    /(?:^|\s)(\/[^\s()[\]]+\.(?:png|jpe?g|gif|webp|bmp))/gi;

  const absoluteMatches = raw.match(absolutePattern) || [];
  const rootMatches = Array.from(raw.matchAll(rootRelativePattern)).map(
    (match) => match[1],
  );
  const matches = [...absoluteMatches, ...rootMatches];

  // 去重：保留唯一的圖片URL
  const uniqueImages = Array.from(new Set(matches));
  const imageUrls = uniqueImages
    .map((url) => url.trim())
    .filter(Boolean)
    .map(toAbsoluteUrl);

  // 清理文字：移除URL、多餘換行
  const textContent = raw
    .replace(absolutePattern, "")
    .replace(rootRelativePattern, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();

  // 若無文字但有圖片，顯示提示
  const displayText = textContent || (imageUrls.length ? "(已附圖片)" : "");

  return {
    textContent: displayText,
    imageUrls,
  };
};

/**
 * 日期格式化 - 顯示完整日期時間
 *
 * @returns YYYY-MM-DD HH:MM 格式
 */
export const formatDate = (date: string | Date | null | undefined): string => {
  if (!date) return "";
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hours = String(d.getHours()).padStart(2, "0");
  const minutes = String(d.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day} ${hours}:${minutes}`;
};
