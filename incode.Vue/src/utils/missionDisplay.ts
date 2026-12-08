// 「我的任務」的顯示文字（MyTask.vue 與會員中心的任務分頁共用）：平台任務與委託的欄位名稱、狀態不同
import type { MyMission } from "@/stores/point/missionStore";

/** 委託已取消，或截止後無人得獎而自動過期（兩者都已退回預扣點數） */
export const isEntrustClosedWithRefund = (mission: MyMission): boolean =>
  mission.isEntrust && (mission.status === "cancelled" || mission.status === "expired");

/** 委託的狀態文字 */
export const entrustStatusText = (mission: MyMission): string => {
  if (mission.status === "cancelled") return "已取消";
  if (mission.status === "expired") return "已過期";
  return mission.isEntrust && mission.hasBestAnswer ? "已結案" : "徵求解答中";
};

// 後端欄位可能是 null（舊資料），一律回傳字串
export const missionTitle = (mission: MyMission): string =>
  (mission.isEntrust ? mission.title : mission.missionName) ?? "";

export const missionDetail = (mission: MyMission): string =>
  (mission.isEntrust ? mission.detail : mission.missionDetail) ?? "";

/** 狀態文字：平台任務用後端的 displayStatus（進行中、已達標、可領取獎勵、已完成、已領取） */
export const missionStatusText = (mission: MyMission): string =>
  mission.isEntrust ? entrustStatusText(mission) : mission.displayStatus || "進行中";

/** 狀態標籤顏色（Vuetify 的 color） */
export const missionStatusColor = (mission: MyMission): string => {
  if (mission.isEntrust) {
    if (isEntrustClosedWithRefund(mission)) return "grey";
    return mission.hasBestAnswer ? "success" : "primary";
  }
  if (mission.status === "rewarded") return "success";
  if (mission.status === "completed") return mission.canClaimReward ? "warning" : "success";
  return "primary";
};

/** 列表顯示的時間：平台任務為接取時間，委託為發布時間 */
export const missionStartedAt = (mission: MyMission): string | null =>
  mission.isEntrust ? mission.createdAt : mission.acceptedAt;

export const formatMissionDate = (date: string | null | undefined): string =>
  date ? new Date(date).toLocaleString("zh-TW") : "---";
