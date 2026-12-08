import { defineStore } from "pinia";
import { isAxiosError } from "axios";
import service from "@/api/pointClient";
import type { ResultDto } from "@/types/api";
import type { ClaimMissionData, EntrustMissionDto, MissionDto } from "@/types/point";

/** 任務大廳的平台任務 */
export interface MissionRow {
  id: number | null;
  title: string;
  desc: string;
  reward: number;
  exp: number;
  category: string;
  difficulty: string;
  duration: string;
  participants: number;
  featured: boolean;
  resetType: string;
  isActive: boolean;
  createdAt: string | null;
  claimed: boolean;
  completed: boolean;
}

/** 任務大廳的委託任務 */
export interface EntrustRow {
  id: number;
  contentId: number;
  username: string | null;
  imageUrl: string | null;
  title: string;
  desc: string;
  price: number;
  category: string;
  rawDeadline: string | null;
  /** 顯示用的截止日期 */
  deadline: string;
  /** 後端沒有參與人數，固定為 0 */
  applicants: number;
  urgent: boolean;
  status: string;
  createdAt: string | null;
  claimed: boolean;
  completed: boolean;
}

export type TaskTab = "mission" | "entrust";

type TaskRow = MissionRow | EntrustRow;

const DAY_MS = 1000 * 60 * 60 * 24;

/** 委託任務依截止日期篩選：距離截止還有幾天 */
const matchesDeadline = (
  rawDeadline: string | null,
  duration: string,
  now: Date,
): boolean => {
  if (!rawDeadline) return true; // 無期限則不濾除
  const diffDays = (new Date(rawDeadline).getTime() - now.getTime()) / DAY_MS;
  if (duration === "1-3 天") return diffDays > 0 && diffDays <= 3;
  if (duration === "3-7 天") return diffDays > 3 && diffDays <= 7;
  if (duration === "7-14 天") return diffDays > 7 && diffDays <= 14;
  if (duration === "14 天以上") return diffDays > 14;
  return true;
};

const isMissionRow = (row: TaskRow): row is MissionRow => "reward" in row;

const urgentRank = (row: TaskRow): number =>
  !isMissionRow(row) && row.urgent ? 1 : 0;

export const useTaskStore = defineStore("task", {
  state: () => ({
    missions: [] as MissionRow[], // 平台任務
    entrustMissions: [] as EntrustRow[], // 委託任務
    searchQuery: "",
    selectedCategory: "全部",
    selectedDifficulty: "不限難度",
    selectedDuration: "不限時間",
    sortOption: "default",
    showAdvancedFilters: false,
    isLoading: false,
    error: null as string | null, // error 狀態
    activeTab: "mission" as TaskTab,
  }),

  getters: {
    currentCategories: (state): string[] => {
      if (state.activeTab === "mission") {
        return [
          "全部",
          "基礎",
          "內容創作",
          "社群互動",
          "觀影實踐",
          "電影知識",
          "其他",
        ];
      } else {
        return [
          "全部",
          "影音",
          "跑腿",
          "翻譯",
          "設計",
          "諮詢",
          "技術",
          "資料",
          "其他",
        ];
      }
    },

    difficultyOptions: (): string[] => ["不限難度", "簡單", "中等", "高難度"],
    durationOptions: (): string[] => [
      "不限時間",
      "1-3 天",
      "3-7 天",
      "7-14 天",
      "14 天以上",
    ],

    filteredList: (state): TaskRow[] => {
      const isMission = state.activeTab === "mission";
      const source: TaskRow[] =
        state.activeTab === "mission" ? state.missions : state.entrustMissions;

      let result = [...source];

      // 搜尋
      if (state.searchQuery.trim()) {
        const q = state.searchQuery.toLowerCase().trim();
        result = result.filter((item) =>
          (item.title || "").toLowerCase().includes(q),
        );
      }

      // 類別
      if (state.selectedCategory !== "全部") {
        result = result.filter(
          (item) => item.category === state.selectedCategory,
        );
      }

      // 難度（僅 mission 適用）
      if (isMission && state.selectedDifficulty !== "不限難度") {
        result = result.filter(
          (item) => isMissionRow(item) && item.difficulty === state.selectedDifficulty,
        );
      }

      if (state.selectedDuration !== "不限時間") {
        const now = new Date();
        result = result.filter((item) =>
          isMissionRow(item)
            ? // 平台任務：匹配字串 (如 "1-3 天")
              item.duration === state.selectedDuration
            : // 委託任務：根據 deadline 日期計算
              matchesDeadline(item.rawDeadline, state.selectedDuration, now),
        );
      }

      const reward = (row: TaskRow) => (isMissionRow(row) ? row.reward : row.price) || 0;
      const popularity = (row: TaskRow) =>
        (isMissionRow(row) ? row.participants : row.applicants) ?? 0;
      const featured = (row: TaskRow) => (isMissionRow(row) && row.featured ? 1 : 0);

      // 排序（統一處理欄位差異）
      return [...result].sort((a, b) => {
        // 1. 獎勵/價格排序
        if (state.sortOption === "reward") {
          return reward(b) - reward(a);
        }

        // 2. 人氣排序
        if (state.sortOption === "popular") {
          return popularity(b) - popularity(a);
        }

        // 3. 緊急程度排序 (委託模式限定)
        if (state.sortOption === "urgent") {
          return urgentRank(b) - urgentRank(a);
        }

        // 4. 預設排序 (精選優先，其次 ID 倒序)
        if (featured(a) !== featured(b)) {
          return featured(b) - featured(a);
        }

        // 確保 ID 比較時型別正確
        return Number(b.id || 0) - Number(a.id || 0);
      });
    },

    filteredMissions: (state): MissionRow[] => {
      let result = [...(state.missions || [])];

      // 搜尋
      if (state.searchQuery.trim()) {
        const q = state.searchQuery.toLowerCase().trim();
        result = result.filter((item) =>
          (item.title || "").toLowerCase().includes(q),
        );
      }

      // 類別
      if (state.selectedCategory !== "全部") {
        result = result.filter(
          (item) => item.category === state.selectedCategory,
        );
      }

      // 難度
      if (state.selectedDifficulty !== "不限難度") {
        result = result.filter(
          (item) => item.difficulty === state.selectedDifficulty,
        );
      }

      // 時間 (平台任務是匹配字串)
      if (state.selectedDuration !== "不限時間") {
        result = result.filter(
          (item) => item.duration === state.selectedDuration,
        );
      }

      // 排序
      return result.sort((a, b) => {
        if (state.sortOption === "reward")
          return (b.reward || 0) - (a.reward || 0);
        if (state.sortOption === "popular")
          return (b.participants ?? 0) - (a.participants ?? 0);
        if (a.featured !== b.featured)
          return (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
        return Number(b.id || 0) - Number(a.id || 0);
      });
    },

    // 2. 委託任務專用過濾
    filteredEntrusts: (state): EntrustRow[] => {
      let result = [...(state.entrustMissions || [])];

      // 搜尋
      if (state.searchQuery.trim()) {
        const q = state.searchQuery.toLowerCase().trim();
        result = result.filter((item) =>
          (item.title || "").toLowerCase().includes(q),
        );
      }

      // 類別
      if (state.selectedCategory !== "全部") {
        result = result.filter(
          (item) => item.category === state.selectedCategory,
        );
      }

      // 時間 (委託任務是根據日期計算)
      if (state.selectedDuration !== "不限時間") {
        const now = new Date();
        result = result.filter((item) =>
          matchesDeadline(item.rawDeadline, state.selectedDuration, now),
        );
      }

      // 排序
      return result.sort((a, b) => {
        if (state.sortOption === "reward")
          return (b.price || 0) - (a.price || 0);
        if (state.sortOption === "popular")
          return (b.applicants ?? 0) - (a.applicants ?? 0);
        if (state.sortOption === "urgent") return urgentRank(b) - urgentRank(a);
        return Number(b.id || 0) - Number(a.id || 0);
      });
    },
  },

  actions: {
    setActiveTab(newTab: TaskTab): void {
      this.activeTab = newTab;
      this.selectedCategory = "全部";
      if (newTab !== "mission") {
        this.selectedDifficulty = "不限難度";
      }
      // 可選擇是否重置其他篩選
      // this.clearFilters();
    },

    clearFilters(): void {
      this.searchQuery = "";
      this.selectedCategory = "全部";
      this.selectedDifficulty = "不限難度";
      this.selectedDuration = "不限時間";
      this.sortOption = "default";
      this.showAdvancedFilters = false;
    },

    toggleAdvancedFilters(): void {
      this.showAdvancedFilters = !this.showAdvancedFilters;
    },

    async fetchTasks(): Promise<void> {
      this.isLoading = true;
      this.error = null;
      try {
        const [missionRes, entrustRes] = await Promise.all([
          service.get<MissionDto[]>("/api/MissionApi"),
          service.get<EntrustMissionDto[]>("/api/EntrustMissionApi"),
        ]);

        this.missions = (missionRes.data || []).map((item): MissionRow => ({
          id: item.missionId,
          title: item.missionName,
          desc: item.missionDetail,
          reward: item.rewardPoints,
          exp: item.rewardExp,
          category: item.category,
          difficulty: item.difficulty,
          duration: item.estimatedDuration || item.resetType || "每日",
          participants: item.participantCount || 0,
          featured: item.isFeatured || false,
          resetType: item.resetType,
          isActive: item.isActive,
          createdAt: item.createdAt,
          claimed: false, // 假設後端有，回傳時設置
          completed: false,
        }));

        this.entrustMissions = (entrustRes.data || []).map((item): EntrustRow => ({
          id: item.entrustMissionId,
          contentId: item.contentId,
          username: item.username,
          imageUrl: item.imageUrl,
          title: item.title || "未命名委託",
          desc: item.detail || "無詳細說明",
          price: item.rewardPoints || 0,
          category: item.category || "其他",
          rawDeadline: item.deadline,
          //顯示用：格式化日期
          deadline: item.deadline
            ? new Date(item.deadline).toLocaleString("zh-TW", {
                dateStyle: "medium",
                timeStyle: "short",
              })
            : "無期限",
          applicants: 0,
          urgent: !!item.isUrgent,
          status: item.status || "open",
          createdAt: item.createdAt,
          claimed: false,
          completed: false,
        }));
      } catch (err) {
        console.error("載入任務失敗", err);
        this.error =
          (isAxiosError<{ message?: string }>(err)
            ? err.response?.data?.message
            : undefined) ||
          (err instanceof Error ? err.message : "") ||
          "無法載入任務，請稍後再試";
      } finally {
        this.isLoading = false;
      }
    },

    // 接取平台任務（POST api/MissionApi/{id}/claim）。
    // 委託任務沒有「接取」：會員直接到討論串回覆，由委託人選最佳解答（EntrustMissionTable / TaskDetailDrawer 只導向討論區）。
    // 原本委託任務會呼叫後端不存在的 EntrustMissionApi/{id}/entrustMissionClaim，已移除
    async claimTask(taskId: number): Promise<ResultDto<ClaimMissionData>> {
      try {
        const response = await service.post<ResultDto<ClaimMissionData>>(
          `/api/MissionApi/${taskId}/claim`,
        );
        const result = response.data;

        // 只要後端回傳 ok 或成功狀態
        if (result.ok && result.data) {
          const taskIndex = this.missions.findIndex((t) => t.id === taskId);

          if (taskIndex !== -1) {
            // 取得舊任務並建立副本 (確保響應式渲染)，更新狀態與人數後寫回 Store
            const task = { ...this.missions[taskIndex] };
            task.claimed = true;
            task.participants = (task.participants || 0) + 1;
            this.missions[taskIndex] = task;
            this.missions = [...this.missions];
          }
        }
        return result;
      } catch (err) {
        const data = isAxiosError<Partial<ResultDto<unknown>>>(err)
          ? err.response?.data
          : undefined;
        console.error("領取任務請求失敗：", data || err);
        const status = isAxiosError(err) ? err.response?.status : undefined;
        const msg = data?.message
          ? `${data.message} (錯誤碼: ${data.code || status})`
          : "領取失敗，請稍後再試";
        throw new Error(msg);
      }
    }, //之後任務完成邏輯

    getCategoryIcon(category: string): string {
      const icons: Record<string, string> = {
        基礎: "fas fa-home",
        內容創作: "fas fa-pen-nib",
        社群互動: "fas fa-users",
        觀影實踐: "fas fa-ticket-alt",
        電影知識: "fas fa-book",
        影音: "fas fa-ticket-alt",
        跑腿: "fas fa-closed-captioning",
        翻譯: "fas fa-search",
        設計: "fas fa-book-open",
        諮詢: "fas fa-cloud-upload-alt",
        技術: "fas fa-user-friends",
        資料: "fas fa-file-alt",
        其他: "fas fa-file-alt",
      };
      return icons[category] || "fas fa-film";
    },

    getDifficultyColor(difficulty: string): string {
      const colors: Record<string, string> = {
        簡單: "bg-gradient-success",
        中等: "bg-gradient-info",
        高難度: "bg-gradient-warning",
      };
      return colors[difficulty] || "bg-gradient-secondary";
    },
  },
});
