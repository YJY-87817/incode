<script setup lang="ts">
// 別人的內容的「更多」選單：隱藏（只影響自己看到的畫面）、檢舉（送給管理員審核），再按一次取消
import { useThreadContext } from "@/composables/useThreadContext";
import type { ThreadPost } from "@/types/contents";

defineProps<{ post: ThreadPost; size?: "x-small" | "small" }>();
const ctx = useThreadContext();
</script>

<template>
  <v-menu location="bottom end">
    <template #activator="{ props: activator }">
      <v-btn v-bind="activator" icon="mdi-dots-vertical" variant="text" :size="size ?? 'small'" aria-label="更多" />
    </template>
    <v-list density="compact">
      <v-list-item
        :prepend-icon="post.myInteractions.hide ? 'mdi-eye-outline' : 'mdi-eye-off-outline'"
        :title="post.myInteractions.hide ? '取消隱藏' : '隱藏'"
        :disabled="ctx.busyIds.value.has(post.contentId)"
        @click="ctx.toggleHide(post)"
      />
      <v-list-item
        prepend-icon="mdi-flag-variant-outline"
        :title="post.myInteractions.report ? '取消檢舉' : '檢舉'"
        :disabled="ctx.busyIds.value.has(post.contentId)"
        @click="ctx.toggleReport(post)"
      />
    </v-list>
  </v-menu>
</template>
