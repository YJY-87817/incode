import { describe, expect, it } from "vitest";
import type { MyMission } from "@/stores/point/missionStore";
import { missionDetail, missionStatusColor, missionStatusText, missionTitle, missionStartedAt, isEntrustClosedWithRefund } from "./missionDisplay";

const platform = (extra: Record<string, unknown> = {}) =>
  ({
    isEntrust: false, missionProgressId: 1, missionId: 1, missionName: "每日登入", missionDetail: "d", status: "ongoing",
    displayStatus: "進行中", canClaimReward: false, acceptedAt: "2026-12-01T10:00:00", ...extra,
  }) as unknown as MyMission;

const entrust = (extra: Record<string, unknown> = {}) =>
  ({
    isEntrust: true, entrustMissionId: 3, title: "幫我找片", detail: "d", status: "open", hasBestAnswer: false,
    createdAt: "2026-12-02T10:00:00", ...extra,
  }) as unknown as MyMission;

describe("missionDisplay", () => {
  it("平台任務用後端的 displayStatus 與接取時間", () => {
    const m = platform({ status: "completed", displayStatus: "可領取獎勵", canClaimReward: true });
    expect(missionTitle(m)).toBe("每日登入");
    expect(missionStatusText(m)).toBe("可領取獎勵");
    expect(missionStatusColor(m)).toBe("warning");
    expect(missionStartedAt(m)).toBe("2026-12-01T10:00:00");
    expect(missionStatusColor(platform({ status: "rewarded" }))).toBe("success");
  });

  it("委託依狀態顯示", () => {
    expect(missionTitle(entrust())).toBe("幫我找片");
    expect(missionStatusText(entrust())).toBe("徵求解答中");
    expect(missionStatusText(entrust({ status: "completed", hasBestAnswer: true }))).toBe("已結案");
    expect(missionStatusText(entrust({ status: "expired" }))).toBe("已過期");
    expect(missionStatusColor(entrust({ status: "cancelled" }))).toBe("grey");
    expect(isEntrustClosedWithRefund(entrust({ status: "cancelled" }))).toBe(true);
    expect(isEntrustClosedWithRefund(platform({ status: "cancelled" }))).toBe(false);
    expect(missionStartedAt(entrust())).toBe("2026-12-02T10:00:00");
  });

  it("舊資料沒有標題 / 說明時回傳空字串", () => {
    expect(missionTitle(platform({ missionName: null }))).toBe("");
    expect(missionDetail(entrust({ detail: null }))).toBe("");
  });
});
