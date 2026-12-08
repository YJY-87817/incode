// Content types according to database schema
export const CONTENT_TYPES = {
  POST: 1, // 貼文(出現在貼文版面)
  REPLY: 2, // 回文(出現在貼文版面)
  COMMENT: 3, // 留言
  COMMENT_REPLY: 4, // 留言回覆
} as const;
