<script setup lang="ts">
// 新版論壇的分類選單：桌面版為側欄樹狀清單，手機版為可橫向捲動的分類標籤
import { computed } from "vue";
import { useDisplay } from "vuetify";
import type { CategoryNode } from "@/utils/forumCategories";

const props = defineProps<{
  tree: CategoryNode[];
  selectedId: number | null;
  loading?: boolean;
  error?: string | null;
}>();

const emit = defineEmits<{ select: [id: number | null]; retry: [] }>();

const { mdAndUp } = useDisplay();

const totalTopics = computed(() => props.tree.reduce((sum, node) => sum + node.totalTopicCount, 0));

// 手機版：展平成一排標籤（子分類名稱前加上層名稱）
const flat = computed(() => {
  const list: { id: number; label: string }[] = [];
  const walk = (nodes: CategoryNode[], prefix: string) => {
    for (const node of nodes) {
      const label = prefix ? `${prefix} › ${node.name}` : node.name;
      list.push({ id: node.id, label });
      walk(node.children, label);
    }
  };
  walk(props.tree, "");
  return list;
});
</script>

<template>
  <v-alert v-if="error" type="warning" variant="tonal" density="compact" class="mb-3">
    {{ error }}
    <template #append>
      <v-btn size="small" variant="text" @click="emit('retry')">重試</v-btn>
    </template>
  </v-alert>

  <!-- 桌面版：側欄 -->
  <v-card v-if="mdAndUp" class="forum-category-nav" rounded="lg" border flat>
    <div class="px-4 pt-4 pb-2 text-subtitle-2 font-weight-bold text-medium-emphasis d-flex align-center">
      <v-icon icon="mdi-folder-outline" size="small" class="mr-2" />討論分類
    </div>
    <v-skeleton-loader v-if="loading && tree.length === 0" type="list-item@5" />
    <v-list v-else density="compact" nav color="primary" aria-label="討論分類">
      <v-list-item
        :active="selectedId === null"
        title="全部"
        rounded="lg"
        @click="emit('select', null)"
      >
        <template #append>
          <span class="text-caption text-medium-emphasis">{{ totalTopics }}</span>
        </template>
      </v-list-item>
      <template v-for="node in tree" :key="node.id">
        <v-list-item
          :active="selectedId === node.id"
          :title="node.name"
          :subtitle="node.description || undefined"
          rounded="lg"
          @click="emit('select', node.id)"
        >
          <template #append>
            <span class="text-caption text-medium-emphasis">{{ node.totalTopicCount }}</span>
          </template>
        </v-list-item>
        <v-list-item
          v-for="child in node.children"
          :key="child.id"
          :active="selectedId === child.id"
          :title="child.name"
          class="forum-category-child"
          rounded="lg"
          @click="emit('select', child.id)"
        >
          <template #append>
            <span class="text-caption text-medium-emphasis">{{ child.totalTopicCount }}</span>
          </template>
        </v-list-item>
      </template>
    </v-list>
  </v-card>

  <!-- 手機版：橫向標籤 -->
  <v-chip-group
    v-else
    :model-value="selectedId ?? 'all'"
    mandatory
    selected-class="bg-primary"
    aria-label="討論分類"
    @update:model-value="(value) => emit('select', value === 'all' ? null : Number(value))"
  >
    <v-chip value="all" variant="outlined" filter>全部</v-chip>
    <v-chip v-for="item in flat" :key="item.id" :value="item.id" variant="outlined" filter>
      {{ item.label }}
    </v-chip>
  </v-chip-group>
</template>

<style scoped>
.forum-category-nav {
  position: sticky;
  top: 88px;
}
.forum-category-child {
  padding-inline-start: 32px !important;
}
</style>
