import apiClient from "@/api/request";
import { toAbsoluteUrl } from "@/utils/contentBody.js";
import { userAvatarCache, userAvatarPending } from "@/stores/forum/caches";
import { asRecord, pickFirst } from "@/stores/forum/loose";
import type { UserDto } from "@/types/users";

const AVATAR_KEYS = [
  "authorAvatar",
  "author_avatar",
  "avatarUrl",
  "avatar_url",
  "imageUrl",
  "image_url",
  "userAvatar",
  "user_avatar",
  "userImageUrl",
  "user_image_url",
  "userImage",
  "user_image",
  "profileImageUrl",
  "profile_image_url",
  "profileImage",
  "profile_image",
] as const;

const NESTED_AVATAR_KEYS = ["avatarUrl", "avatar_url", "imageUrl", "image_url"] as const;

/** 從項目中找出作者大頭貼（找不到回傳空字串，之後由 fetchUserAvatarFromProfile 補上） */
export const resolveAuthorAvatar = (item: unknown = {}): string => {
  const record = asRecord(item);
  const rawAvatar =
    pickFirst(record, AVATAR_KEYS) ??
    pickFirst(record?.user, NESTED_AVATAR_KEYS) ??
    pickFirst(record?.userProfile, NESTED_AVATAR_KEYS) ??
    "";

  return toAbsoluteUrl(rawAvatar);
};

export const normalizeUsername = (value: unknown): string => String(value || "").trim();

export interface UserAvatarTarget {
  userId?: number | string | null;
  username?: string | null;
}

export const toUserAvatarCacheKeys = ({ userId, username }: UserAvatarTarget = {}): string[] => {
  const keys: string[] = [];
  const numericUserId = Number(userId);
  const normalizedName = normalizeUsername(username);

  if (Number.isFinite(numericUserId) && numericUserId > 0) {
    keys.push(`id:${numericUserId}`);
  }

  if (normalizedName) {
    keys.push(`name:${normalizedName.toLowerCase()}`);
  }

  return keys;
};

export const getCachedUserAvatar = ({ userId, username }: UserAvatarTarget = {}): string => {
  const keys = toUserAvatarCacheKeys({ userId, username });
  for (const key of keys) {
    if (userAvatarCache.has(key)) {
      return userAvatarCache.get(key) || "";
    }
  }
  return "";
};

export const setCachedUserAvatar = ({
  userId,
  username,
  avatarUrl,
}: UserAvatarTarget & { avatarUrl?: string | null } = {}): void => {
  const keys = toUserAvatarCacheKeys({ userId, username });
  if (keys.length === 0) return;

  const normalizedAvatar: string = toAbsoluteUrl(avatarUrl || "");
  keys.forEach((key) => userAvatarCache.set(key, normalizedAvatar));
};

/** 以暱稱查詢會員的大頭貼（GET User/profile?username=），同一位會員只查一次 */
export const fetchUserAvatarFromProfile = async ({
  userId,
  username,
}: UserAvatarTarget = {}): Promise<string> => {
  const normalizedName = normalizeUsername(username);
  const cached = getCachedUserAvatar({ userId, username: normalizedName });
  if (cached) return cached;
  if (!normalizedName) return "";

  const pendingKey = `name:${normalizedName.toLowerCase()}`;
  const pending = userAvatarPending.get(pendingKey);
  if (pending) {
    return pending;
  }

  const request = (async () => {
    try {
      const profile = await apiClient.get<UserDto>("/User/profile", {
        params: {
          username: normalizedName,
          t: Date.now(),
        },
      });
      const avatar: string = toAbsoluteUrl(profile?.imageUrl ?? "");
      setCachedUserAvatar({
        userId,
        username: normalizedName,
        avatarUrl: avatar,
      });
      return avatar;
    } catch (error) {
      console.warn("載入使用者頭像失敗:", normalizedName, error);
      setCachedUserAvatar({ userId, username: normalizedName, avatarUrl: "" });
      return "";
    } finally {
      userAvatarPending.delete(pendingKey);
    }
  })();

  userAvatarPending.set(pendingKey, request);
  return request;
};
