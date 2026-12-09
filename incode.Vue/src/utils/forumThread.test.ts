import { describe, expect, it } from "vitest";
import { buildReplyTitle, commentTextToHtml, entrustStatusLabel, isAutoReplyTitle, isEdited } from "@/utils/forumThread";

describe("forumThread", () => {
  it("回覆標題", () => {
    expect(buildReplyTitle(" 問題 ")).toBe("Re: 問題");
    expect(buildReplyTitle(null)).toBe("Re:");
    const long = buildReplyTitle("字".repeat(200));
    expect(long.length).toBe(200);
    expect(long.endsWith("…")).toBe(true);
    expect(isAutoReplyTitle("Re: 問題")).toBe(true);
    expect(isAutoReplyTitle("")).toBe(true);
    expect(isAutoReplyTitle("我的看法")).toBe(false);
  });

  it("留言文字跳脫並保留換行", () => {
    expect(commentTextToHtml(" a<b>\nc & d ")).toBe("<p>a&lt;b&gt;<br>c &amp; d</p>");
  });

  it("編輯過與委託狀態", () => {
    expect(isEdited("2026-12-09T10:00:00", "2026-12-09T10:00:30")).toBe(false);
    expect(isEdited("2026-12-09T10:00:00", "2026-12-09T10:05:00")).toBe(true);
    expect(isEdited(null, "2026-12-09T10:05:00")).toBe(false);
    expect(entrustStatusLabel("open")).toBe("徵求中");
    expect(entrustStatusLabel("unknown")).toBe("unknown");
  });
});
