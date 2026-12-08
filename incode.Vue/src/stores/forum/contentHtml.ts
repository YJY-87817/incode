import { fetchBodyHtml, toAbsoluteUrl } from "@/utils/contentBody.js";
import { contentBodyCache, contentBodyPending } from "@/stores/forum/caches";

export const isHtml = (value: string | null | undefined): boolean => /<[^>]+>/.test(value || "");

export const escapeHtml = (value: unknown): string =>
  String(value ?? "").replace(/[&<>"']/g, (char) => {
    switch (char) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return char;
    }
  });

export const buildPreviewHtml = (
  textContent: unknown,
  imageUrls: readonly string[] = [],
): string => {
  const safeText = escapeHtml(textContent).replace(/\n/g, "<br />");
  const images = (Array.isArray(imageUrls) ? imageUrls : [])
    .filter(Boolean)
    .map((url) => `<img src="${escapeHtml(url)}" alt="preview" />`)
    .join("");
  const result =
    safeText && images
      ? `${safeText}<br />${images}`
      : safeText || images || "";
  return result;
};

/** 取得內文 HTML：body 本身是 HTML 時直接回傳，是內文檔路徑時下載（同一個網址只下載一次） */
export const fetchBodyHtmlCached = async (
  body: string | null | undefined,
): Promise<string> => {
  if (!body) {
    return "";
  }
  if (isHtml(body)) {
    return body;
  }

  const url = toAbsoluteUrl(body);
  if (!url) {
    return "";
  }

  const cached = contentBodyCache.get(url);
  if (cached !== undefined) {
    return cached;
  }

  const pending = contentBodyPending.get(url);
  if (pending) {
    return pending;
  }

  const request = (async () => {
    const html: string = await fetchBodyHtml(body);
    contentBodyCache.set(url, html);
    return html;
  })();

  contentBodyPending.set(url, request);
  try {
    const result = await request;
    return result;
  } finally {
    contentBodyPending.delete(url);
  }
};
