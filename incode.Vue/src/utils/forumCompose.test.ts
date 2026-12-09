import { describe, expect, it } from "vitest";
import {
  bodyHasContent,
  buildEntrustPayload,
  composeHasInput,
  emptyComposeForm,
  normalizeComposeForm,
  validateCompose,
  type ComposeForm,
} from "@/utils/forumCompose";

const validPost = (): ComposeForm => ({ ...emptyComposeForm(3), title: "標題", body: "<p>內文</p>" });
const NOW = new Date(2026, 11, 9, 15, 0, 0);

describe("forumCompose", () => {
  it("內文：空段落不算內容，圖片算", () => {
    expect(bodyHasContent("")).toBe(false);
    expect(bodyHasContent("<p></p><p>&nbsp;</p>")).toBe(false);
    expect(bodyHasContent('<p><img src="/img/a.png"></p>')).toBe(true);
    expect(bodyHasContent("<p>字</p>")).toBe(true);
  });

  it("預先帶入的分類不算輸入；委託欄位只在開啟時算", () => {
    expect(composeHasInput(emptyComposeForm(5))).toBe(false);
    const form = emptyComposeForm();
    form.entrust.title = "x";
    expect(composeHasInput(form)).toBe(false);
    form.entrustEnabled = true;
    expect(composeHasInput(form)).toBe(true);
  });

  it("發文檢查", () => {
    expect(validateCompose(validPost(), "post", NOW)).toBeNull();
    expect(validateCompose({ ...validPost(), categoryId: null }, "post", NOW)).toBe("請選擇分類");
    expect(validateCompose({ ...validPost(), title: "  " }, "post", NOW)).toBe("請輸入標題");
    expect(validateCompose({ ...validPost(), title: "a".repeat(201) }, "post", NOW)).toBe("標題最多 200 字");
    expect(validateCompose({ ...validPost(), body: "<p> </p>" }, "post", NOW)).toBe("請輸入內文");
    // 回文不需要標題與分類；編輯回文 / 留言不檢查標題
    expect(validateCompose({ ...validPost(), categoryId: null, title: "" }, "reply", NOW)).toBeNull();
    expect(validateCompose({ ...validPost(), title: "" }, "edit", NOW, { requireTitle: false })).toBeNull();
    expect(validateCompose({ ...validPost(), title: "" }, "edit", NOW)).toBe("請輸入標題");
    // 編輯不檢查分類
    expect(validateCompose({ ...validPost(), categoryId: null }, "edit", NOW)).toBeNull();
  });

  it("委託檢查", () => {
    const form = validPost();
    form.entrustEnabled = true;
    form.entrust = { title: "幫忙", detail: "說明", rewardPoints: "100", category: "程式", deadline: "2026-12-09" };
    expect(validateCompose(form, "post", NOW)).toBeNull();
    expect(validateCompose({ ...form, entrust: { ...form.entrust, rewardPoints: "0" } }, "post", NOW)).toBe("賞金必須是大於 0 的整數");
    expect(validateCompose({ ...form, entrust: { ...form.entrust, rewardPoints: "1.5" } }, "post", NOW)).toBe("賞金必須是大於 0 的整數");
    expect(validateCompose({ ...form, entrust: { ...form.entrust, deadline: "2026-12-08" } }, "post", NOW)).toBe("截止日期不能是過去的日期");
    expect(validateCompose({ ...form, entrust: { ...form.entrust, detail: "a".repeat(501) } }, "post", NOW)).toBe("委託說明最多 500 字");
    // 關閉委託時不檢查
    expect(validateCompose({ ...form, entrustEnabled: false, entrust: { ...form.entrust, title: "" } }, "post", NOW)).toBeNull();
  });

  it("委託送出內容：截止日期為當天結束前", () => {
    expect(buildEntrustPayload({ title: " a ", detail: " b ", rewardPoints: " 50 ", category: " c ", deadline: "2026-12-31" })).toEqual({
      title: "a",
      detail: "b",
      rewardPoints: 50,
      category: "c",
      deadline: "2026-12-31T23:59:59",
    });
    expect(buildEntrustPayload({ title: "a", detail: "b", rewardPoints: "1", category: "c", deadline: "" }).deadline).toBeNull();
  });

  it("還原草稿：缺少或型別不符的欄位用空值", () => {
    expect(normalizeComposeForm(null)).toEqual(emptyComposeForm());
    expect(
      normalizeComposeForm({ categoryId: "4", title: 1, body: "<p>x</p>", entrustEnabled: "yes", entrust: { rewardPoints: 30 } }),
    ).toEqual({ ...emptyComposeForm(4), body: "<p>x</p>", entrust: { ...emptyComposeForm().entrust, rewardPoints: "30" } });
  });
});
