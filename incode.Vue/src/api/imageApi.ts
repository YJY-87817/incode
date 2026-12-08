import apiClient from "@/api/request";
import { toAbsoluteUrl } from "@/utils/contentBody.js";

/** POST /api/images/upload 的回應（後端 ImageApiController.Upload） */
interface ImageUploadResponse {
  urls: string[];
}

/**
 * 上傳論壇圖片（需登入；後端檢查格式與大小、計入每小時上傳量）。
 * 傳入單一 File 時回傳一個網址，傳入多個檔案時回傳網址陣列（都已轉為絕對路徑）。
 */
export async function uploadImage(files: File): Promise<string>;
export async function uploadImage(
  files: FileList | File[],
): Promise<string[]>;
export async function uploadImage(
  files: File | FileList | File[],
): Promise<string | string[]> {
  const formData = new FormData();
  const isSingleFile = files instanceof File;

  if (isSingleFile) {
    formData.append("files", files);
  } else {
    Array.from(files).forEach((file) => formData.append("files", file));
  }

  try {
    const response = await apiClient.post<ImageUploadResponse>(
      "/images/upload",
      formData,
      { headers: { "Content-Type": "multipart/form-data" } },
    );

    const urls = (response?.urls ?? [])
      .map((u) => (typeof u === "string" ? u.trim() : ""))
      .filter(Boolean)
      .map(toAbsoluteUrl);

    if (urls.length === 0) {
      throw new Error("後端未回傳圖片網址");
    }

    return isSingleFile ? urls[0] : urls;
  } catch (error) {
    console.error("圖片上傳失敗:", error);
    throw error;
  }
}
