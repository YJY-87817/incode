// 在另一個分頁主動登出時，這個分頁也改為未登入（App.vue 使用）。
// 否則這個分頁仍以為已登入：開著的編輯器會把草稿再存回去，會員頁面也繼續顯示資料
import { onScopeDispose } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/users/auth";

export function useLogoutSync(): void {
  const authStore = useAuthStore();
  const route = useRoute();
  const router = useRouter();

  const onStorage = (event: StorageEvent) => {
    // storage 事件只會由其他分頁觸發。只有 authStore.logout 會移除 auth；登入逾時（401）是改寫成未登入，不會走到這裡
    if (event.key !== "auth" || event.newValue !== null) return;
    if (!authStore.applyLogoutFromOtherTab()) return;
    if (route.matched.some((record) => record.meta?.requiresAuth)) {
      router.push({ name: "Login", query: { redirect: route.fullPath } });
    }
  };

  window.addEventListener("storage", onStorage);
  onScopeDispose(() => window.removeEventListener("storage", onStorage));
}
