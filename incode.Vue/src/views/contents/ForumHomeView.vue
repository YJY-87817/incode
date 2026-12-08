<script setup lang="ts">
// 新版論壇列表頁（/forum）。查詢條件（分類、排序、頁碼）放在網址的 query，可以分享與上一頁返回。
// 過渡期：討論串頁（/forum/:id）與發文視窗仍是舊版（NewTopicModal + 草稿側欄），新版編輯器完成後移除
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter, type LocationQueryRaw } from "vue-router";
import { CONTENT_TYPES, useForumStore } from "@/stores/forumStore";
import {
  TOPIC_SORTS,
  isTopicSort,
  useTopicListStore,
  type TopicListQuery,
  type TopicSort,
} from "@/stores/contents/topicListStore";
import { buildCategoryTree, findCategoryName } from "@/utils/forumCategories";
import { useLoginGuardAlert } from "@/composables/useLoginGuardAlert";
import { useDraftSidebar } from "@/composables/useForumDraftSidebar";
import { apiErrorMessage } from "@/utils/apiError";
import { alertError } from "@/utils/pointShopSwal";
import type { ContentListItem } from "@/types/contents";

import DefaultNavbar from "@/components/layout/NavbarDefault.vue";
import DefaultFooter from "@/components/layout/FooterCentered.vue";
import CategoryNav from "@/components/contents/forum/CategoryNav.vue";
import TopicCard from "@/components/contents/forum/TopicCard.vue";
import NewTopicModal from "@/components/contents/NewTopicModal.vue";
import NewTopicSidebar from "@/components/contents/NewTopicSidebar.vue";

const route = useRoute();
const router = useRouter();
const store = useTopicListStore();
const forumStore = useForumStore();
const { ensureLoggedIn } = useLoginGuardAlert();
const { shouldShowSidebar } = useDraftSidebar();

const DEFAULT_SORT: TopicSort = "latest";

const positiveInt = (value: unknown): number | null => {
  const raw = Array.isArray(value) ? value[0] : value;
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
};

/** 網址 → 查詢條件（不合法的值用預設值） */
const query = computed<TopicListQuery>(() => {
  const sort = Array.isArray(route.query.sort) ? route.query.sort[0] : route.query.sort;
  return {
    categoryId: positiveInt(route.query.category),
    sort: isTopicSort(sort) ? sort : DEFAULT_SORT,
    page: positiveInt(route.query.page) ?? 1,
  };
});

/** 查詢條件 → 網址（預設值不寫進網址） */
const updateQuery = (patch: Partial<TopicListQuery>) => {
  const next = { ...query.value, ...patch };
  const newQuery: LocationQueryRaw = {};
  if (next.categoryId) newQuery.category = String(next.categoryId);
  if (next.sort !== DEFAULT_SORT) newQuery.sort = next.sort;
  if (next.page > 1) newQuery.page = String(next.page);
  router.push({ name: "forum", query: newQuery });
};

const categoryTree = computed(() => buildCategoryTree(store.categories));
const categoryName = computed(() => findCategoryName(store.categories, query.value.categoryId));
/** 網址指定的分類不存在（或已停用，前台清單不列出） */
const categoryMissing = computed(
  () => query.value.categoryId !== null && store.categoriesLoaded && categoryName.value === null,
);

const selectCategory = (id: number | null) => updateQuery({ categoryId: id, page: 1 });

const sortModel = computed<TopicSort>({
  get: () => query.value.sort,
  set: (sort) => updateQuery({ sort, page: 1 }),
});

const pageModel = computed<number>({
  get: () => query.value.page,
  set: (page) => {
    updateQuery({ page });
    window.scrollTo({ top: 0, behavior: "smooth" });
  },
});

const loadTopics = () => store.fetchTopics(query.value);

watch(query, loadTopics, { immediate: true, deep: true });

// 超過最後一頁（例如文章被刪除）時回到最後一頁
watch(
  () => [store.loading, store.totalPages] as const,
  ([loading, totalPages]) => {
    if (!loading && totalPages > 0 && query.value.page > totalPages) {
      router.replace({ name: "forum", query: { ...route.query, page: String(totalPages) } });
    }
  },
);

// ========== 按讚 ==========
const likingIds = ref(new Set<number>());

const handleLike = async (topic: ContentListItem) => {
  if (likingIds.value.has(topic.contentId)) return;
  if (!(await ensureLoggedIn("請先登入後再按讚"))) return;
  likingIds.value.add(topic.contentId);
  try {
    await store.toggleLike(topic);
  } catch (err) {
    alertError(apiErrorMessage(err, "按讚失敗，請稍後再試"));
  } finally {
    likingIds.value.delete(topic.contentId);
  }
};

// ========== 發文（過渡期沿用舊版編輯視窗） ==========
const openNewTopicModal = async () => {
  if (!(await ensureLoggedIn("請先登入後操作"))) return;
  Object.assign(forumStore.newTopic, {
    title: "",
    body: "",
    categoryId: query.value.categoryId,
    parentContentId: null,
    categorySearch: "",
    mode: "post",
    contentType: CONTENT_TYPES.POST,
  });
  forumStore.toggleNewTopicSidebar(false);
  forumStore.toggleNewTopicModal(true);
};

// 舊版編輯視窗發文成功後會呼叫 forumStore.fetchTopics()，這時重新載入新版列表
const stopActionListener = forumStore.$onAction(({ name, after }) => {
  if (name === "fetchTopics") after(() => loadTopics());
});

onMounted(() => {
  store.fetchCategories();
  // 舊版編輯視窗的分類選單讀取 forumStore.categories
  forumStore.fetchCategories();
});

onUnmounted(stopActionListener);
</script>

<template>
  <DefaultNavbar light />

  <div class="forum-home container mt-4 mb-5">
    <header class="forum-home__header d-flex flex-wrap align-items-end justify-content-between gap-3 mb-4">
      <div>
        <h1 class="forum-home__title mb-1">
          <v-icon icon="mdi-forum-outline" class="me-2" />論壇
        </h1>
        <p class="forum-home__subtitle mb-0">
          {{
            categoryMissing
              ? "找不到這個分類"
              : categoryName
                ? `分類：${categoryName}`
                : query.categoryId
                  ? "分類"
                  : "所有分類的最新討論"
          }}
          <span v-if="!store.loading && !store.error">・共 {{ store.totalCount }} 篇</span>
        </p>
      </div>
      <v-btn color="primary" size="large" prepend-icon="mdi-pencil-plus-outline" @click="openNewTopicModal">
        發佈新主題
      </v-btn>
    </header>

    <div class="row g-4">
      <aside class="col-md-3">
        <CategoryNav
          :tree="categoryTree"
          :selected-id="query.categoryId"
          :loading="!store.categoriesLoaded && !store.categoriesError"
          :error="store.categoriesError"
          @select="selectCategory"
          @retry="store.fetchCategories()"
        />
        <div v-if="shouldShowSidebar" class="forum-home__drafts mt-3">
          <NewTopicSidebar />
        </div>
      </aside>

      <main class="col-md-9">
        <div class="d-flex align-items-center justify-content-end mb-3">
          <v-select
            v-model="sortModel"
            :items="TOPIC_SORTS"
            item-title="label"
            item-value="value"
            prepend-inner-icon="mdi-sort"
            density="compact"
            variant="outlined"
            hide-details
            label="排序"
            class="forum-home__sort"
          />
        </div>

        <div v-if="store.loading && !store.topics.length" class="d-flex flex-column gap-3">
          <v-skeleton-loader v-for="n in 4" :key="n" type="list-item-avatar-three-line" class="rounded-lg" />
        </div>

        <v-alert v-else-if="store.error" type="error" variant="tonal" class="mb-3">
          {{ store.error }}
          <template #append>
            <v-btn variant="text" @click="loadTopics">重試</v-btn>
          </template>
        </v-alert>

        <div v-else-if="!store.topics.length" class="forum-home__empty text-center py-5">
          <v-icon icon="mdi-comment-outline" size="48" class="mb-2" />
          <template v-if="categoryMissing">
            <p class="mb-3">找不到這個分類，可能已停用或不存在</p>
            <v-btn color="primary" variant="tonal" @click="selectCategory(null)">查看所有分類</v-btn>
          </template>
          <template v-else>
            <p class="mb-3">{{ query.categoryId ? "這個分類還沒有文章" : "目前還沒有文章" }}</p>
            <v-btn color="primary" variant="tonal" @click="openNewTopicModal">發佈第一篇</v-btn>
          </template>
        </div>

        <div v-else class="d-flex flex-column gap-3" :class="{ 'forum-home__list--loading': store.loading }">
          <TopicCard
            v-for="topic in store.topics"
            :key="topic.contentId"
            :topic="topic"
            :liking="likingIds.has(topic.contentId)"
            @like="handleLike"
          />
        </div>

        <v-pagination
          v-if="store.totalPages > 1"
          v-model="pageModel"
          :length="store.totalPages"
          :total-visible="7"
          color="primary"
          class="mt-4"
        />
      </main>
    </div>
  </div>

  <NewTopicModal />
  <DefaultFooter />
</template>

<style scoped>
.forum-home__title {
  color: var(--incode-dark);
  font-size: 1.75rem;
  font-weight: 700;
  display: flex;
  align-items: center;
}

.forum-home__subtitle {
  color: rgba(var(--incode-dark-rgb), 0.65);
}

.forum-home__sort {
  max-width: 200px;
}

.forum-home__empty {
  color: rgba(var(--incode-dark-rgb), 0.6);
  border: 1px dashed rgba(var(--incode-dark-rgb), 0.2);
  border-radius: 12px;
}

.forum-home__list--loading {
  opacity: 0.6;
  transition: opacity 0.2s;
}
</style>
