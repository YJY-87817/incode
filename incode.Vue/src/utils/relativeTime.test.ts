import { describe, expect, it } from "vitest";
import { formatRelativeTime } from "./relativeTime";

const now = new Date("2026-12-08T12:00:00");
const ago = (ms: number) => new Date(now.getTime() - ms);

describe("formatRelativeTime", () => {
  it("依經過時間顯示", () => {
    expect(formatRelativeTime(ago(10_000), now)).toBe("剛剛");
    expect(formatRelativeTime(ago(5 * 60_000), now)).toBe("5 分鐘前");
    expect(formatRelativeTime(ago(3 * 3_600_000), now)).toBe("3 小時前");
    expect(formatRelativeTime(ago(2 * 86_400_000), now)).toBe("2 天前");
    expect(formatRelativeTime(new Date("2026-11-01T08:00:00"), now)).toBe("2026-11-01");
  });

  it("空值或無效日期", () => {
    expect(formatRelativeTime(null, now)).toBe("");
    expect(formatRelativeTime("not-a-date", now)).toBe("");
  });
});
