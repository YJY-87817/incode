import DOMPurify from "dompurify";

export interface RichContent {
  sanitizedHtml: string;
  textContent: string;
  imageUrls: string[];
}

/**
 * 過濾論壇內容的 HTML（DOMPurify），並整理圖片網址（去重）與連結（新分頁開啟、noopener）
 * @param normalizeUrl 圖片網址的轉換（例如相對路徑轉成後端完整網址）
 */
export function normalizeRichContent(
  html: string | null | undefined,
  normalizeUrl?: (url: string) => string,
): RichContent {
  const clean = DOMPurify.sanitize(html || "", {
    USE_PROFILES: { html: true },
    ADD_ATTR: ["target", "rel"],
  });

  if (!clean) {
    return { sanitizedHtml: "", textContent: "", imageUrls: [] };
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(clean, "text/html");
  const images: string[] = [];
  const seenImages = new Set<string>();

  doc.querySelectorAll("img").forEach((img) => {
    const original = img.getAttribute("src") || "";
    const normalized = typeof normalizeUrl === "function"
      ? normalizeUrl(original)
      : original;

    if (normalized) {
      if (seenImages.has(normalized)) {
        img.remove();
        return;
      }
      img.setAttribute("src", normalized);
      images.push(normalized);
      seenImages.add(normalized);
    } else {
      img.removeAttribute("src");
    }
  });

  doc.querySelectorAll("a").forEach((anchor) => {
    const rel = anchor.getAttribute("rel") || "";
    const relTokens = new Set(rel.split(/\s+/).filter(Boolean));
    relTokens.add("noopener");
    relTokens.add("noreferrer");
    anchor.setAttribute("rel", Array.from(relTokens).join(" "));
    if (!anchor.getAttribute("target")) {
      anchor.setAttribute("target", "_blank");
    }
  });

  return {
    sanitizedHtml: doc.body.innerHTML,
    textContent: doc.body.textContent?.trim() || "",
    imageUrls: Array.from(new Set(images)),
  };
}
