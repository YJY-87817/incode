// 點數紀錄頁 (PointLog.vue) 的 store
// State：後端回傳的點數紀錄與搜尋 / 篩選條件；Getters：過濾後的清單、累計獲得 / 消耗、目前餘額；Actions：向後端取得紀錄。
import { defineStore } from "pinia";
import service from "@/api/pointClient";
import type { PointLogDto } from "@/types/point";

/** 點數紀錄表格的一列 */
export interface PointLogRow {
  id: number;
  /** 顯示用的日期時間（zh-TW） */
  date: string;
  /** 排序用（毫秒） */
  timestamp: number;
  item: string;
  subTitle: string;
  category: string;
  points: number;
  balance: number;
  status: string;
  rawType: string;
}

export const ALL_POINT_TYPES = "全部類型";

export const usePointStore = defineStore("usePoint", {
  state: () => ({
    rawLogs: [] as PointLogRow[], // 存放後端回傳的所有紀錄（最新在前）
    isLoading: false, // 全域載入狀態
    error: null as string | null, // 載入失敗的訊息
    searchQuery: "", // 搜尋字串
    filterType: ALL_POINT_TYPES, // 篩選類別
  }),

  getters: {
    // 根據搜尋框與選單過濾資料
    filteredLogs: (state): PointLogRow[] => {
      let result = state.rawLogs;

      if (state.searchQuery.trim()) {
        const q = state.searchQuery.trim().toLowerCase();
        result = result.filter(
          (log) =>
            log.item.toLowerCase().includes(q) ||
            log.date.includes(q) ||
            log.rawType.toLowerCase().includes(q),
        );
      }

      if (state.filterType !== ALL_POINT_TYPES) {
        result = result.filter((log) => log.category === state.filterType);
      }

      return result;
    },

    // 計算累計獲得
    totalGained: (state): number => {
      return state.rawLogs
        .filter((log) => log.points > 0)
        .reduce((sum, log) => sum + log.points, 0);
    },

    // 計算累計消耗
    totalSpent: (state): number => {
      return state.rawLogs
        .filter((log) => log.points < 0)
        .reduce((sum, log) => sum + Math.abs(log.points), 0);
    },

    currentBalance: (state): number =>
      state.rawLogs.length > 0 ? (state.rawLogs[0].balance ?? 0) : 0,
  },

  actions: {
    async fetchLogs(): Promise<void> {
      this.isLoading = true;
      this.error = null;
      try {
        const response = await service.get<PointLogDto[]>(
          "/api/PointLogApi/user/my-logs",
        );
        const apiData = Array.isArray(response.data) ? response.data : [];

        this.rawLogs = apiData
          .map((pl): PointLogRow => {
            const createdAt = pl.createdAt ? new Date(pl.createdAt) : null;
            return {
              id: pl.pointLogId,
              date: createdAt
                ? createdAt.toLocaleString("zh-TW", {
                    year: "numeric",
                    month: "2-digit",
                    day: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "",
              timestamp: createdAt ? createdAt.getTime() : 0,
              item: pl.displayName || "系統調整",
              subTitle: pl.displaySourceSubTitle || "",
              category: this.mapCategory(pl.sourceType),
              points: pl.changeAmount,
              balance: pl.balanceAfter,
              status: pl.status === "success" ? "已完成" : "處理中",
              rawType: pl.sourceType || "",
            };
          })
          // 最新在最上面（時間相同時以 ID 較大的為新）。
          // 原本以顯示用的日期字串排序，「下午」等字樣無法解析，實際上沒有排序
          .sort((a, b) => b.timestamp - a.timestamp || b.id - a.id);
      } catch (error) {
        console.error("載入失敗:", error);
        // 原本失敗時會顯示寫死的假紀錄（餘額也是假的），改為清空並顯示錯誤
        this.rawLogs = [];
        this.error = "無法載入點數紀錄，請稍後再試";
      } finally {
        this.isLoading = false;
      }
    },

    // 輔助方法：統一後端標籤轉中文（篩選選單的值見 PointFilter.vue）
    mapCategory(type: string | null | undefined): string {
      if (!type) return "其他調整";

      const t = type.trim().toLowerCase();

      if (t === "mission") return "平台任務";
      if (t === "entrust_mission") return "委託任務";

      if (
        t.includes("reserve") ||
        t === "entrust_mission_point_reserve" ||
        t === "entrustmissionpointreserve"
      ) {
        return "預扣";
      }

      if (t === "point_recharge" || t === "deposit") return "儲值";
      if (t.includes("order") || t === "orders") return "商城";
      if (t.includes("tip")) return "打賞";
      if (t.includes("refund")) return "退款/修正";
      if (t === "system") return "系統調整";

      return "其他調整";
    },

    // 清除搜尋與篩選狀態
    resetFilters(): void {
      this.searchQuery = "";
      this.filterType = ALL_POINT_TYPES;
    },
  },
});
