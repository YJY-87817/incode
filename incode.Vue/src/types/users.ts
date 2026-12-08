// 會員（對照 incode.MVC/ApiControllers/Users/*、Dtos/Users/*）
import type { IsoDate, IsoDateTime } from "@/types/api";

/** POST AuthApi/Login 回應的 user（匿名物件，欄位名稱為 id） */
export interface LoginUser {
  id: number;
  username: string;
  email: string;
  role: string;
  avatarUrl: string | null;
}

/** POST AuthApi/Register 回應的 user（匿名物件，欄位名稱為 userid） */
export interface RegisteredUser {
  userid: number;
  username: string;
  email: string;
  role: string;
  avatarUrl: string | null;
}

/** GET AuthApi/check */
export interface AuthCheckResponse {
  isLoggedIn: boolean;
  userId?: number;
  username?: string;
  role?: string;
}

/** POST AuthApi/Register 的內容（AuthView.vue 的註冊表單，後端 RegisterDto 只讀 email、password、username、imageUrl） */
export interface RegisterForm {
  email: string;
  password: string;
  confirmPassword?: string;
  username?: string;
  /** yyyy-MM-dd，沒填為空字串 */
  birth?: string;
  imageUrl?: string;
}

/** POST AuthApi/reset-password 的內容 */
export interface ResetPasswordPayload {
  email: string;
  token: string;
  newPassword: string;
}

/** 後端 UserDto（GET User/profile）；email 之後的欄位只有看自己時才有值 */
export interface UserDto {
  userId: number;
  username: string;
  imageUrl: string | null;
  email?: string | null;
  role?: string | null;
  phone?: string | null;
  address?: string | null;
  birthday?: IsoDate | null;
  emailVerified?: boolean | null;
  isGoogleAccount?: boolean | null;
}

/** GET User/{id}/stats；points 只回給本人（其他人為 null） */
export interface UserStats {
  articleCount: number;
  followers: number;
  following: number;
  missionCount: number;
  points: number | null;
}

/** GET Follow/following（登入者自己的追蹤名單） */
export interface MyFollowingItem {
  followeeId: number;
  username: string;
  imageUrl: string | null;
  createdAt: IsoDateTime | null;
}

/** GET Follow/following/{id}、Follow/followers/{id}（後端 FollowListItemDto） */
export interface FollowListItem {
  id: number;
  username: string;
  imageUrl: string | null;
  createdAt: IsoDateTime | null;
}

/** 個人頁的追蹤名單分頁（關注中 / 粉絲） */
export type FollowTab = "following" | "fans";
