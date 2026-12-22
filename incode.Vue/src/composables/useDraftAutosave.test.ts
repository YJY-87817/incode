import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";
import { useDraftAutosave } from "@/composables/useDraftAutosave";
import { loadDraft, type DraftTarget } from "@/utils/forumDraft";

const TARGET: DraftTarget = { kind: "topic" };

const setup = () => {
  const data = ref({ text: "" });
  const enabled = ref(true);
  const scope = effectScope();
  const api = scope.run(() =>
    useDraftAutosave({
      userId: ref(1),
      target: ref<DraftTarget | null>(TARGET),
      data,
      enabled,
      shouldKeep: (d) => d.text.length > 0,
      delayMs: 500,
    }),
  )!;
  return { data, enabled, scope, api };
};

describe("useDraftAutosave", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("停止輸入後才儲存；清空內容時刪除草稿", async () => {
    const { data, api, scope } = setup();
    data.value.text = "a";
    await nextTick();
    vi.advanceTimersByTime(400);
    expect(loadDraft(1, TARGET)).toBeNull();
    data.value.text = "ab";
    await nextTick();
    vi.advanceTimersByTime(500);
    expect(loadDraft<{ text: string }>(1, TARGET)?.data.text).toBe("ab");
    expect(api.status.value).toBe("saved");

    data.value.text = "";
    await nextTick();
    vi.advanceTimersByTime(500);
    expect(loadDraft(1, TARGET)).toBeNull();
    scope.stop();
  });

  it("卸載時立即儲存；停用時不儲存", async () => {
    const { data, enabled, scope } = setup();
    enabled.value = false;
    data.value.text = "x";
    await nextTick();
    vi.advanceTimersByTime(1000);
    expect(loadDraft(1, TARGET)).toBeNull();

    enabled.value = true;
    data.value.text = "xy";
    await nextTick();
    scope.stop();
    expect(loadDraft<{ text: string }>(1, TARGET)?.data.text).toBe("xy");
  });

  it("reset 放棄尚未儲存的變更，但不刪除已存的草稿", async () => {
    const { data, api, scope } = setup();
    data.value.text = "a";
    await nextTick();
    vi.advanceTimersByTime(500);
    data.value.text = "ab";
    await nextTick();
    api.reset();
    scope.stop();
    expect(loadDraft<{ text: string }>(1, TARGET)?.data.text).toBe("a");
    expect(api.savedAt.value).toBeNull();
  });

  it("捨棄草稿時放棄尚未儲存的變更", async () => {
    const { data, api, scope } = setup();
    data.value.text = "a";
    await nextTick();
    api.discard();
    scope.stop();
    expect(loadDraft(1, TARGET)).toBeNull();
  });
});
