import { defineStore } from "pinia";
import { ref, computed } from "vue";
import axios from "axios";
import { clearAllDrafts } from "@/utils/forumDraft";
import type { MessageResponse } from "@/types/api";
import type {
  AuthCheckResponse,
  LoginUser,
  RegisteredUser,
  RegisterForm,
  ResetPasswordPayload,
  UserDto,
} from "@/types/users";

const DEFAULT_AVATAR =
  "https://cube.elemecdn.com/3/7c/3ea6beec64369c2642b92c6726f1epng.png";

/** 登入中的會員（persist 到 localStorage 的 auth） */
export interface AuthUser {
  id: number;
  username: string;
  role: string | null;
  avatar: string | null;
  email?: string;
}

export interface LoginPayload {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export const useAuthStore = defineStore(
  "auth",
  () => {
    // --- State (資料狀態) ---
    const user = ref<AuthUser | null>(null);
    const isAuthenticated = ref(false);
    const isLoading = ref(false);

    /** 更新部分欄位（例如修改暱稱、大頭貼後），id、role 等不變 */
    const updateUserInfo = (newData: Partial<AuthUser>) => {
      if (user.value) {
        user.value = {
          ...user.value,
          ...newData,
        };
      }
    };
    const userAvatar = computed(() => user.value?.avatar || DEFAULT_AVATAR);

    async function forgotPassword(email: string): Promise<boolean> {
      isLoading.value = true;
      try {
        const response = await axios.post<MessageResponse>(
          "/AuthApi/forgot-password",
          { email },
        );
        return response.status === 200;
      } catch (error) {
        console.error("發送重設信失敗", error);
        throw error; // 將錯誤拋出給前端組件處理
      } finally {
        isLoading.value = false;
      }
    }

    async function resetPassword(payload: ResetPasswordPayload): Promise<boolean> {
      isLoading.value = true;
      try {
        const response = await axios.post<MessageResponse>(
          "/AuthApi/reset-password",
          payload,
        );
        return response.status === 200;
      } catch (error) {
        console.error("重設密碼失敗", error);
        throw error;
      } finally {
        isLoading.value = false;
      }
    }

    async function login(payload: LoginPayload): Promise<boolean> {
      isLoading.value = true;
      try {
        const response = await axios.post<{ message: string; user: LoginUser }>(
          "/AuthApi/Login",
          payload,
        );
        const userData = response.data.user;
        user.value = {
          id: userData.id,
          username: userData.username,
          role: userData.role,
          avatar: userData.avatarUrl,
        };
        isAuthenticated.value = true;
        return true;
      } catch (error) {
        console.error("登入失敗", error);
        throw error;
      } finally {
        isLoading.value = false;
      }
    }

    // 註：後端 RegisterAsync 目前沒有儲存生日（表單的 birth 不會寫入）
    async function register(payload: RegisterForm): Promise<boolean> {
      isLoading.value = true;
      try {
        const response = await axios.post<{
          message: string;
          user?: RegisteredUser;
        }>("/AuthApi/Register", payload);
        const userData = response.data.user;
        if (userData) {
          user.value = {
            id: userData.userid,
            username: userData.username,
            email: userData.email,
            role: userData.role,
            avatar: userData.avatarUrl || DEFAULT_AVATAR,
          };
          isAuthenticated.value = true;
        }
        return true;
      } catch (error) {
        console.error("註冊失敗", error);
        throw error;
      } finally {
        isLoading.value = false;
      }
    }

    async function logout(): Promise<void> {
      try {
        // 確保 Axios 有帶上 credentials，讓後端能正確識別並清除 Session/Cookie
        await axios.post("/AuthApi/Logout", {}, { withCredentials: true });
      } catch (e) {
        console.error("登出 API 錯誤", e);
      } finally {
        // 1. 清空 Pinia 狀態
        user.value = null;
        isAuthenticated.value = false;

        // 2. 強制手動清除 localStorage (雙重保險)，'auth' 是 defineStore 的 ID
        localStorage.removeItem("auth");
        sessionStorage.removeItem("auth");

        // 3. 論壇草稿（只在主動登出時刪除；登入逾時的 401 不刪，重新登入後還能繼續編輯）
        clearAllDrafts();
      }
    }

    async function checkAuth(): Promise<boolean> {
      try {
        const res = await axios.get<AuthCheckResponse>("/AuthApi/check");
        if (!res.data.isLoggedIn) {
          throw new Error("Not logged in");
        }
        const profileRes = await axios.get<UserDto>("/User/profile", {
          params: { t: Date.now() },
        });
        const profileData = profileRes.data;
        // 使用 profile API 回傳的最新資料
        user.value = {
          id: profileData.userId,
          username: profileData.username,
          role: res.data.role ?? null,
          avatar: profileData.imageUrl,
        };
        isAuthenticated.value = true;
        return true;
      } catch {
        user.value = null;
        isAuthenticated.value = false;
        return false;
      }
    }

    return {
      user,
      isAuthenticated,
      isLoading,
      userAvatar,
      login,
      register,
      logout,
      checkAuth,
      updateUserInfo,
      forgotPassword,
      resetPassword,
    };
  },
  {
    persist: true, // 保持登入
  },
);
