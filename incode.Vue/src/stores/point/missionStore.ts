import { defineStore } from "pinia";
import { isAxiosError } from "axios";
import axios from "@/api/pointClient";
import router from "@/router";
import type { ResultDto } from "@/types/api";
import type { EntrustMissionDto, UserMissionView } from "@/types/point";

/** 「我的任務」的一筆：平台任務的進度或自己發起的委託 */
export type MyMission =
  | (UserMissionView & { isEntrust: false })
  | (EntrustMissionDto & { isEntrust: true });

const responseMessage = (err: unknown): string | undefined =>
  isAxiosError<{ message?: string }>(err)
    ? err.response?.data?.message
    : undefined;

const responseStatus = (err: unknown): number | undefined =>
  isAxiosError(err) ? err.response?.status : undefined;

export const useMissionStore = defineStore("mission", {
  state: () => ({
    myMissions: [] as MyMission[],
    loading: false,
    error: null as string | null,
  }),

  getters: {
    hasClaimable: (state): boolean =>
      state.myMissions.some(
        (m) => m.status === "completed" || m.status === "approved",
      ),
  },

  actions: {
    async fetchMyMissions(): Promise<void> {
      this.loading = true;
      this.error = null;

      try {
        const [platformRes, entrustRes] = await Promise.all([
          axios.get<UserMissionView[]>("/api/MissionProgressApi/my-missions"),
          axios.get<EntrustMissionDto[]>("/api/EntrustMissionApi/my-entrusts"),
        ]);

        this.myMissions = [
          ...(platformRes.data || []).map(
            (item): MyMission => ({ ...item, isEntrust: false }),
          ),
          ...(entrustRes.data || []).map(
            (item): MyMission => ({ ...item, isEntrust: true }),
          ),
        ];
      } catch (err) {
        console.error("載入我的任務失敗", err);
        this.handleError(err);
      } finally {
        this.loading = false;
      }
    },

    /**
     * 領取平台任務的獎勵（委託任務的賞金在選出最佳解答時由後端自動發放）
     * @param progressId 任務進度的 missionProgressId
     */
    async claimReward(
      progressId: number,
      isEntrust = false,
    ): Promise<MyMission | undefined> {
      if (isEntrust) {
        console.warn("委託任務獎勵已自動發放，無需手動領取");
        return;
      }

      try {
        const response = await axios.post<ResultDto<unknown>>(
          "/api/MissionProgressApi/claim-reward",
          { progressId },
        );

        if (!response.data.ok) {
          throw new Error(response.data.message || "領取失敗");
        }

        // 成功後重新載入清單
        await this.fetchMyMissions();

        return this.myMissions.find(
          (m) => !m.isEntrust && m.missionProgressId === progressId,
        );
      } catch (err) {
        const errorMsg =
          responseMessage(err) ||
          (err instanceof Error ? err.message : "領取失敗");
        console.error("領獎錯誤：", errorMsg);

        if (responseStatus(err) === 400 || errorMsg.includes("已領取過")) {
          console.warn("狀態不同步，強制刷新...");
          await this.fetchMyMissions();
        }

        this.handleError(err);
        throw new Error(errorMsg);
      }
    },

    /**
     * 取消自己發起的委託（POST api/EntrustMissionApi/{id}/cancel），預扣點數會退回。
     * 只有徵求中、且還沒有其他會員回覆的委託可以取消；失敗時丟出後端訊息
     */
    async cancelEntrust(entrustMissionId: number): Promise<ResultDto<unknown>> {
      try {
        const { data } = await axios.post<ResultDto<unknown>>(
          `/api/EntrustMissionApi/${entrustMissionId}/cancel`,
        );
        await this.fetchMyMissions();
        return data;
      } catch (err) {
        // 狀態已變更（已有人回覆、已結案、已取消）時也重新整理清單
        if (responseStatus(err) === 409) await this.fetchMyMissions();
        throw new Error(responseMessage(err) || "取消委託失敗，請稍後再試");
      }
    },

    handleError(err: unknown): void {
      if (responseStatus(err) === 401) {
        this.error = "登入已過期，請重新登入";
        router.push("/login");
      } else {
        this.error = responseMessage(err) || "操作失敗，請稍後再試";
      }
    },
  },
});
