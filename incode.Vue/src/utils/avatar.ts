/** 大頭貼網址：有指定網址就使用，否則以名字產生預設頭像 */
export const getAvatarUrl = (
  name: string | null | undefined,
  explicitUrl: string | null | undefined = "",
): string => {
  if (explicitUrl) return explicitUrl;
  const safeName = String(name || "User").trim() || "User";
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(safeName)}&background=random`;
};
