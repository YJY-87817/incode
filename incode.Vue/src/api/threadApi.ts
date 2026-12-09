import apiClient from "@/api/request";
import type { PagedResult, ResultDto } from "@/types/api";
import type { ContentType, ThreadDetail, ThreadPost, ThreadPostOrder } from "@/types/contents";

// 新版討論串頁（ThreadApi，不需登入；登入時 myInteractions 為自己的互動）。回應為 ResultDTO，這裡取出 data
const threadApi = {
  async getThread(topicId: number): Promise<ThreadDetail> {
    const res = await apiClient.get<ResultDto<ThreadDetail>>(`/ThreadApi/${topicId}`);
    if (!res.data) throw new Error(res.message || "找不到此主題");
    return res.data;
  },

  /** 某篇內容底下的子內容：主題 → 回文（2）/ 留言（3）、回文 → 留言（3）、留言 → 留言回覆（4） */
  async getPosts(
    parentId: number,
    { type, page = 1, pageSize = 20, order = "oldest" }: { type: ContentType; page?: number; pageSize?: number; order?: ThreadPostOrder },
  ): Promise<PagedResult<ThreadPost>> {
    const res = await apiClient.get<ResultDto<PagedResult<ThreadPost>>>(`/ThreadApi/${parentId}/posts`, {
      params: { type, page, pageSize, order },
    });
    if (!res.data) throw new Error(res.message || "找不到此內容");
    return res.data;
  },
};

export default threadApi;
