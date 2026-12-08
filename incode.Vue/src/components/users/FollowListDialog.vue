<template>
  <v-dialog v-model="isOpen" max-width="500" scrollable>
    <v-card class="rounded-lg">
      <v-card-title class="pa-0">
        <v-tabs v-model="currentTab" grow color="primary">
          <v-tab value="following">關注中</v-tab>
          <v-tab value="fans">粉絲</v-tab>
        </v-tabs>
      </v-card-title>

      <v-divider></v-divider>

      <v-card-text style="height: 400px; overflow-y: auto" class="pa-0">
        <div v-if="isLoading" class="d-flex justify-center align-center h-100">
          <v-progress-circular
            indeterminate
            color="accent"
          ></v-progress-circular>
        </div>

        <v-list v-else lines="two">
          <template
            v-for="(user, index) in displayList"
            :key="user.id || index"
          >
            <v-list-item>
              <template v-slot:prepend>
                <v-avatar
                  size="48"
                  :image="
                    user.imageUrl || 'https://cdn.vuetifyjs.com/images/john.jpg'
                  "
                ></v-avatar>
              </template>

              <v-list-item-title class="font-weight-bold">
                {{ user.username || "未知用戶" }}
              </v-list-item-title>

              <template v-slot:append>
                <v-btn
                  v-if="currentTab === 'following'"
                  color="grey-lighten-2"
                  variant="flat"
                  size="small"
                  class="text-capitalize"
                  @click="handleUnfollow(user)"
                >
                  取消關注
                </v-btn>
              </template>
            </v-list-item>

            <v-divider v-if="index < displayList.length - 1" inset></v-divider>
          </template>

          <div
            v-if="displayList.length === 0"
            class="text-center pa-5 text-grey"
          >
            {{
              currentTab === "following"
                ? "您還沒有關注任何人"
                : "目前還沒有粉絲"
            }}
          </div>
        </v-list>
      </v-card-text>

      <v-divider></v-divider>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-hover v-slot="{ isHovering, props }">
          <v-btn
            v-bind="props"
            size="large"
            block
            rounded="lg"
            variant="flat"
            class="text-body-1 font-weight-bold mb-4"
            :loading="isLoading"
            :color="isHovering ? '#FFFFFF' : 'brand-dark'"
            :style="{
              color: isHovering ? 'var(--incode-dark) !important' : '#FFFFFF !important',
              border: '1px solid var(--incode-dark)',
            }"
            @click="isOpen = false"
            >關閉</v-btn
          >
        </v-hover>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref, watch, computed } from "vue";
import { useUserStore } from "@/stores/users/user";
import type { FollowListItem, FollowTab } from "@/types/users";

const props = withDefaults(
  defineProps<{ userId: number | string; initialTab?: FollowTab }>(),
  { initialTab: "following" },
);

const isOpen = defineModel<boolean>({ default: false });
const userStore = useUserStore();
// 名單載入中（原本讀取不存在的 loading，載入時不會顯示轉圈）
const isLoading = ref(false);
const currentTab = ref<FollowTab>(props.initialTab);

const fetchList = async () => {
  isLoading.value = true;
  try {
    await fetchCurrentTab();
  } finally {
    isLoading.value = false;
  }
};

const fetchCurrentTab = async () => {
  // 無論是誰，都使用「有 ID 參數」的 API 來抓取，這樣最統一
  if (currentTab.value === "following") {
    // 傳入 props.userId
    await userStore.fetchUserFollowingList(props.userId);
  } else {
    // 傳入 props.userId
    await userStore.fetchUserFollowersList(props.userId);
  }
};

const displayList = computed(() => {
  if (currentTab.value === "following") {
    return userStore.profileFollowingList;
  } else {
    return userStore.profileFollowersList;
  }
});

const handleUnfollow = async (user: FollowListItem) => {
  // 後端統一回傳 id，所以直接取 user.id
  if (user.id) {
    await userStore.unfollowUser(user.id);
    // 取消成功後，重新撈一次清單更新畫面
    await fetchList();
  }
};

// 每次打開都切到父層指定的分頁（原本只在第一次建立時套用，關閉後從另一個統計數字打開仍停在上次的分頁）
watch(isOpen, async (open) => {
  if (!open) return;
  if (currentTab.value !== props.initialTab) {
    currentTab.value = props.initialTab; // 由下面的 watch 載入
  } else {
    await fetchList();
  }
});

watch(currentTab, async () => {
  if (isOpen.value) await fetchList();
});
</script>
