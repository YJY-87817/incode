import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, type EffectScope } from "vue";
import axios from "axios";
import { createPinia, setActivePinia } from "pinia";
import { useAuthStore } from "@/stores/users/auth";
import { useLogoutSync } from "@/composables/useLogoutSync";
import { loadDraft, saveDraft } from "@/utils/forumDraft";

const { push, route } = vi.hoisted(() => ({
  push: vi.fn(),
  route: { fullPath: "/mytask", matched: [] as { meta: { requiresAuth?: boolean } }[] },
}));
vi.mock("vue-router", () => ({ useRoute: () => route, useRouter: () => ({ push }) }));

const user = (id: number) => ({ id, username: `u${id}`, role: null, avatar: null });
const fire = (key: string, newValue: string | null) => window.dispatchEvent(new StorageEvent("storage", { key, newValue }));

describe("useLogoutSync", () => {
  let scope: EffectScope;
  let auth: ReturnType<typeof useAuthStore>;

  beforeEach(() => {
    localStorage.clear();
    push.mockReset();
    route.matched = [];
    setActivePinia(createPinia());
    auth = useAuthStore();
    auth.user = user(1);
    auth.isAuthenticated = true;
    scope = effectScope();
    scope.run(() => useLogoutSync());
  });
  afterEach(() => {
    scope.stop();
  });

  it("其他分頁登出時改為未登入，並刪除登出前後又存回去的草稿", () => {
    saveDraft(1, { kind: "topic" }, { title: "a" });
    fire("auth", null);
    expect(auth.user).toBeNull();
    expect(auth.isAuthenticated).toBe(false);
    expect(loadDraft(1, { kind: "topic" })).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });

  it("需要登入的頁面導向登入頁", () => {
    route.matched = [{ meta: { requiresAuth: true } }];
    fire("auth", null);
    expect(push).toHaveBeenCalledWith({ name: "Login", query: { redirect: "/mytask" } });
  });

  it("登入逾時（auth 被改寫）與其他 key 不處理，草稿保留", () => {
    saveDraft(1, { kind: "topic" }, { title: "a" });
    fire("auth", JSON.stringify({ user: null, isAuthenticated: false }));
    fire("cart", null);
    expect(auth.isAuthenticated).toBe(true);
    expect(loadDraft(1, { kind: "topic" })).not.toBeNull();
  });

  it("收到通知時同一位會員已重新登入：維持登入，不刪草稿", () => {
    localStorage.setItem("auth", JSON.stringify({ user: user(1), isAuthenticated: true }));
    saveDraft(1, { kind: "topic" }, { title: "a" });
    fire("auth", null);
    expect(auth.isAuthenticated).toBe(true);
    expect(loadDraft(1, { kind: "topic" })).not.toBeNull();
  });

  it("收到通知時已是別的會員登入：改用目前登入的會員，不覆寫登入紀錄", async () => {
    localStorage.setItem("auth", JSON.stringify({ user: user(2), isAuthenticated: true }));
    saveDraft(2, { kind: "topic" }, { title: "b" });
    vi.spyOn(axios, "get").mockImplementation(async (url: string) =>
      url.includes("check")
        ? { data: { isLoggedIn: true, role: null } }
        : { data: { userId: 2, username: "u2", imageUrl: null } },
    );
    fire("auth", null);
    expect(auth.isAuthenticated).toBe(true);
    await vi.waitFor(() => expect(auth.user?.id).toBe(2));
    expect(loadDraft(2, { kind: "topic" })).not.toBeNull();
    vi.restoreAllMocks();
  });
});
