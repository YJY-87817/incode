// 後端 API 共用的回應格式（對照 incode.MVC/Dtos/ResultDTO.cs、PagedResultDto.cs）。
// 後端 System.Text.Json 預設輸出 camelCase，欄位名稱一律小寫開頭；DateTime 為 ISO 字串。

/** 後端 ResultDTO<T>：成功 HTTP 200（Code 為 204 時也是 200），失敗以 code 作為 HTTP 狀態碼 */
export interface ResultDto<T> {
  ok: boolean;
  code: number;
  message: string | null;
  data: T | null;
}

/** 後端 PagedResultDto<T> */
export interface PagedResult<T> {
  items: T[];
  totalCount: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

/** 只帶訊息的回應（錯誤、刪除成功等），例如 `{ message: "找不到此內容" }` */
export interface MessageResponse {
  message: string;
}

/** ISO 8601 日期時間字串（後端 DateTime） */
export type IsoDateTime = string;

/** ISO 8601 日期字串 yyyy-MM-dd（後端 DateOnly） */
export type IsoDate = string;
