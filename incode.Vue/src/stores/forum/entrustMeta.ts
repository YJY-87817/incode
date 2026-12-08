import apiClient from "@/api/request";
import { entrustMissionByContentCache, entrustMissionByContentPending } from "@/stores/forum/caches";
import { pickFirst } from "@/stores/forum/loose";
import type { EntrustMissionDto } from "@/types/point";

/** 主題的委託資訊 */
export interface EntrustMissionMeta {
  entrustMissionId: number | null;
  entrustMissionUserId: number | null;
  rewardPoints: number;
  bestAnswerContentId: number | null;
}

const toIdOrNull = (value: unknown): number | null => (value ? Number(value) : null);

/** 從主題詳情（或其中的委託物件）取出委託資訊 */
export const normalizeEntrustMissionMeta = (detail: unknown = {}): EntrustMissionMeta => {
  const mission = pickFirst(detail, ["entrustMission", "entrust_mission", "task", "mission"]) ?? null;

  const entrustMissionId =
    pickFirst(detail, [
      "entrustMissionId",
      "entrust_mission_id",
      "missionId",
      "mission_id",
      "taskId",
      "task_id",
    ]) ??
    pickFirst(mission, [
      "entrustMissionId",
      "entrust_mission_id",
      "missionId",
      "mission_id",
      "taskId",
      "task_id",
      "id",
    ]) ??
    null;

  const rewardPoints =
    pickFirst(detail, ["rewardPoints", "reward_points"]) ??
    pickFirst(mission, ["rewardPoints", "reward_points"]) ??
    0;

  const missionOwnerUserId =
    pickFirst(mission, [
      "userId",
      "user_id",
      "ownerUserId",
      "owner_user_id",
      "publisherUserId",
      "publisher_user_id",
      "creatorUserId",
      "creator_user_id",
    ]) ??
    pickFirst(detail, [
      "entrustMissionUserId",
      "entrust_mission_user_id",
      "ownerUserId",
      "owner_user_id",
      "publisherUserId",
      "publisher_user_id",
      "userId",
      "user_id",
    ]) ??
    null;

  const bestAnswerContentId =
    pickFirst(detail, ["bestAnswerContentId", "best_answer_content_id"]) ??
    pickFirst(mission, ["bestAnswerContentId", "best_answer_content_id"]) ??
    null;

  return {
    entrustMissionId: toIdOrNull(entrustMissionId),
    rewardPoints: Number(rewardPoints || 0),
    entrustMissionUserId: toIdOrNull(missionOwnerUserId),
    bestAnswerContentId: toIdOrNull(bestAnswerContentId),
  };
};

/** 後端 EntrustMissionDTO → 委託資訊（最佳解答欄位是 bestContentId） */
export const normalizeEntrustMissionRecord = (item: EntrustMissionDto): EntrustMissionMeta => ({
  entrustMissionId: item.entrustMissionId ?? null,
  entrustMissionUserId: item.userId ?? null,
  rewardPoints: Number(item.rewardPoints || 0),
  bestAnswerContentId: item.bestContentId ?? null,
});

/**
 * 【輔助函數】 依據內容 ID 獲取委託任務資訊
 *
 * 呼叫 GET EntrustMissionApi（徵求中的委託清單），以委託所屬的內容 ID 建立快取
 */
export const fetchEntrustMissionMetaByContentId = async (
  contentId: number | string | null | undefined,
): Promise<EntrustMissionMeta | null> => {
  const targetId = Number(contentId);
  if (!Number.isFinite(targetId)) return null;

  const cached = entrustMissionByContentCache.get(targetId);
  if (cached) {
    return cached;
  }

  const pending = entrustMissionByContentPending.get(targetId);
  if (pending) {
    return pending;
  }

  const request = (async () => {
    try {
      const response = await apiClient.get<EntrustMissionDto[]>("/EntrustMissionApi");
      const records = Array.isArray(response) ? response : [];

      records.forEach((record) => {
        const linkedContentId = Number(record?.contentId);
        if (Number.isFinite(linkedContentId)) {
          entrustMissionByContentCache.set(linkedContentId, normalizeEntrustMissionRecord(record));
        }
      });

      return entrustMissionByContentCache.get(targetId) ?? null;
    } catch (error) {
      console.error("載入委託任務資訊失敗:", error);
      return null;
    } finally {
      entrustMissionByContentPending.delete(targetId);
    }
  })();

  entrustMissionByContentPending.set(targetId, request);
  return request;
};
