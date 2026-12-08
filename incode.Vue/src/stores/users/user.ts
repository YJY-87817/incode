import { defineStore } from "pinia";
import { ref, computed } from "vue";
import axios, { isAxiosError } from "axios";
import defaultprofilePic from "@/assets/img/bruce-mars.jpg"; // 預設大頭貼
import type {
  FollowListItem,
  MyFollowingItem,
  UserDto,
  UserStats,
} from "@/types/users";

/** 個人頁顯示的會員資料（目前瀏覽的對象） */
export interface UserProfile {
  id: number;
  name?: string;
  username: string;
  imageUrl: string;
  email?: string;
  phone?: string;
  address?: string;
  /** yyyy-MM-dd */
  birthday?: string;
  /** 只有看自己時後端才會回傳（其他人為 null） */
  emailVerified?: boolean | null;
  isGoogleAccount?: boolean | null;
  articleCount: number;
  missionCount?: number;
  /** 點數餘額只有看自己時才有值 */
  points?: number | null;
  followers: number;
  following: number;
}

type Id = number | string | null | undefined;

export const useUserStore = defineStore("user", () => {
  const isLoading = ref(false);

  // --- 1. 個人檔案資料 (目前瀏覽的對象) ---
  const userProfile = ref<UserProfile>({
    id: 0,
    name: "載入中...",
    username: "",
    imageUrl: "",
    articleCount: 0,
    missionCount: 0,
    points: 0,
    followers: 0, // 統計數字 (顯示在卡片上)
    following: 0, // 統計數字 (顯示在卡片上)
  });

  const displayAvatar = computed(() => {
    return userProfile.value.imageUrl || defaultprofilePic;
  });

  // 目前瀏覽對象的關注/粉絲清單
  const profileFollowingList = ref<FollowListItem[]>([]);
  const profileFollowersList = ref<FollowListItem[]>([]);

  // 登入者(我)的關注清單
  const myFollowingList = ref<MyFollowingItem[]>([]);

  // 檢查「目前顯示的這位用戶」是否在「我的關注清單」中
  // 用來控制按鈕顯示 "已追蹤" 還是 "追蹤"
  const isFollowingCurrentUser = computed(() => {
    if (!userProfile.value.id) return false;
    return myFollowingList.value.some(
      (u) => u.followeeId === userProfile.value.id,
    );
  });

  // 取得特定用戶的個人檔案（沒有指定暱稱時為自己）
  const fetchUserProfile = async (username?: string | null): Promise<void> => {
    isLoading.value = true;
    userProfile.value.id = 0;
    try {
      const params: Record<string, string | number> = { t: Date.now() };
      // 以 params 傳遞，暱稱中的 & # 等字元會被正確編碼
      if (username) params.username = username;

      const response = await axios.get<UserDto>("/User/profile", { params });
      const data = response.data;
      const currentUserId = data.userId || 0;

      userProfile.value = {
        ...userProfile.value,
        id: currentUserId,
        username: data.username || "載入中...",
        email: data.email || "",
        phone: data.phone || "",
        address: data.address || "",
        imageUrl: data.imageUrl || "",
        emailVerified: data.emailVerified ?? null,
        isGoogleAccount: data.isGoogleAccount ?? null,
        birthday: data.birthday ? data.birthday.split("T")[0] : "",
        articleCount: 0,
        missionCount: 0,
        points: null,
        followers: 0,
        following: 0,
      };

      // 取得統計數據 (文章數、關注數、粉絲數...)
      if (currentUserId) {
        try {
          const statsRes = await axios.get<UserStats>(
            `/User/${currentUserId}/stats`,
            { params: { t: Date.now() } },
          );
          const sData = statsRes.data;
          userProfile.value.articleCount = sData.articleCount || 0;
          userProfile.value.missionCount = sData.missionCount || 0;
          // 點數餘額只有看自己的個人頁時後端才會回傳（其他人為 null，卡片不顯示）
          userProfile.value.points = sData.points ?? null;
          userProfile.value.followers = sData.followers || 0;
          userProfile.value.following = sData.following || 0;
        } catch (statsErr) {
          console.warn("統計數據載入失敗", statsErr);
        }
      }
    } catch (error) {
      console.error(error);
      if (isAxiosError(error) && error.response?.status === 404) {
        userProfile.value = {
          id: 0,
          username: "查無此使用者",
          imageUrl: "",
          articleCount: 0,
          followers: 0,
          following: 0,
        };
      }
    } finally {
      isLoading.value = false;
    }
  };

  // 取得「我 (登入者)」的關注清單 -> 用於按鈕狀態判斷
  const fetchMyFollowingList = async (): Promise<void> => {
    try {
      const response = await axios.get<MyFollowingItem[]>("/Follow/following");
      myFollowingList.value = response.data || [];
    } catch (error) {
      console.error("取得我的關注清單失敗", error);
    }
  };

  // 取得「目前查看對象」的關注清單 -> 用於 Dialog 顯示
  const fetchUserFollowingList = async (targetUserId: Id): Promise<void> => {
    if (!targetUserId) return;
    try {
      const response = await axios.get<FollowListItem[]>(
        `/Follow/following/${targetUserId}`,
      );
      profileFollowingList.value = response.data || [];
    } catch (error) {
      console.error(`取得用戶 ${targetUserId} 的關注清單失敗`, error);
      profileFollowingList.value = [];
    } finally {
      isLoading.value = false;
    }
  };

  // 取得「目前查看對象」的粉絲清單 -> 用於 Dialog 顯示
  const fetchUserFollowersList = async (targetUserId: Id): Promise<void> => {
    if (!targetUserId) return;
    isLoading.value = true;
    try {
      const response = await axios.get<FollowListItem[]>(
        `/Follow/followers/${targetUserId}`,
      );
      profileFollowersList.value = response.data || [];
    } catch (error) {
      console.error(`取得用戶 ${targetUserId} 的粉絲清單失敗`, error);
      profileFollowersList.value = [];
    } finally {
      isLoading.value = false;
    }
  };

  // 追蹤用戶 (Action)
  const followUser = async (targetId: Id): Promise<void> => {
    if (!targetId) return;
    try {
      await axios.post(`/Follow/${targetId}`);

      // 追蹤成功後更新「我的關注清單」，按鈕變 "已追蹤"
      await fetchMyFollowingList();

      // 當「我追蹤的人」就是「目前頁面顯示的人」時，才更新數字
      if (String(userProfile.value.id) === String(targetId)) {
        userProfile.value.followers = (userProfile.value.followers || 0) + 1;
      }
    } catch (error) {
      console.error("追蹤失敗", error);
    }
  };

  // 取消追蹤 (Action)
  const unfollowUser = async (targetId: Id): Promise<void> => {
    if (!targetId) return;
    try {
      await axios.delete(`/Follow/${targetId}`);

      // 成功後，從「我的關注清單」移除該 ID，讓按鈕變回 "追蹤"
      myFollowingList.value = myFollowingList.value.filter(
        (u) => String(u.followeeId) !== String(targetId),
      );

      if (String(userProfile.value.id) === String(targetId)) {
        if (userProfile.value.followers > 0) {
          userProfile.value.followers -= 1;
        }
      }
    } catch (error) {
      console.error("取消關注失敗", error);
      await fetchMyFollowingList();
    }
  };

  return {
    // State
    userProfile,
    isLoading,
    displayAvatar,

    // Lists
    myFollowingList, // 按鈕狀態用
    profileFollowingList, // Dialog 顯示用 (關注)
    profileFollowersList, // Dialog 顯示用 (粉絲)

    // Getters
    isFollowingCurrentUser,

    // Actions
    fetchUserProfile,
    fetchMyFollowingList, // 載入我的清單
    fetchUserFollowingList, // 載入對方的關注清單
    fetchUserFollowersList, // 載入對方的粉絲清單
    followUser,
    unfollowUser,
  };
});
