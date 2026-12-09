<script setup lang="ts">
// 論壇列表頁（/forum）。查詢條件（分類、標題搜尋、排序、頁碼）放在網址的 query，可以分享與上一頁返回。
// 導覽列的搜尋框也是前往 /forum?q=。發新主題用編輯器（ComposeDialog），發文成功後前往該主題
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter, type LocationQueryRaw } from "vue-router";
import {
  TOPIC_SORTS,
  isTopicSort,
  useTopicListStore,
  type TopicListQuery,
  type TopicSort,
} from "@/stores/contents/topicListStore";
import { buildCategoryTree, findCategoryName } from "@/utils/forumCategories";
import { SEARCH_KEYWORD_MAX_LENGTH, normalizeSearchKeyword } from "@/utils/forumSearch";
import { useLoginGuardAlert } from "@/composables/useLoginGuardAlert";
import { apiErrorMessage } from "@/utils/apiError";
import { alertError } from "@/utils/pointShopSwal";
import type { ContentListItem } from "@/types/contents";

import DefaultNavbar from "@/components/layout/NavbarDefault.vue";
import DefaultFooter from "@/components/layout/FooterCentered.vue";
import CategoryNav from "@/components/contents/forum/CategoryNav.vue";
import TopicCard from "@/components/contents/forum/TopicCard.vue";
import ComposeDialog, { type ComposeTarget } from "@/components/contents/forum/ComposeDialog.vue";

const route = useRoute();
const router = useRouter();
const store = useTopicListStore();
const { ensureLoggedIn } = useLoginGuardAlert();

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
    keyword: normalizeSearchKeyword(route.query.q),
    sort: isTopicSort(sort) ? sort : DEFAULT_SORT,
    page: positiveInt(route.query.page) ?? 1,
  };
});

/** 查詢條件 → 網址（預設值不寫進網址） */
const updateQuery = (patch: Partial<TopicListQuery>) => {
  const next = { ...query.value, ...patch };
  const newQuery: LocationQueryRaw = {};
  if (next.categoryId) newQuery.category = String(next.categoryId);
  if (next.keyword) newQuery.q = next.keyword;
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

// ========== 標題搜尋 ==========
const searchInput = ref(query.value.keyword ?? "");
// 網址變了（導覽列搜尋、上一頁）時同步輸入框
watch(
  () => query.value.keyword,
  (keyword) => {
    searchInput.value = keyword ?? "";
  },
);

const submitSearch = () => {
  const keyword = normalizeSearchKeyword(searchInput.value);
  if (keyword === query.value.keyword) return;
  updateQuery({ keyword, page: 1 });
};

const clearSearch = () => {
  searchInput.value = "";
  if (query.value.keyword) updateQuery({ keyword: null, page: 1 });
};

const subtitle = computed(() => {
  if (categoryMissing.value) return "找不到這個分類";
  const scope = categoryName.value ? `分類：${categoryName.value}` : query.value.categoryId ? "分類" : "";
  if (query.value.keyword) return `${scope ? `${scope}・` : ""}標題包含「${query.value.keyword}」`;
  return scope || "所有分類的最新討論";
});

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

// ========== 發文 ==========
const composeOpen = ref(false);
const composeTarget = ref<ComposeTarget | null>(null);

const openNewTopicModal = async () => {
  if (!(await ensureLoggedIn("請先登入後操作"))) return;
  composeTarget.value = { mode: "post", categoryId: query.value.categoryId };
  composeOpen.value = true;
};

// 發文成功後前往新主題（委託的回應沒有文章 ID 時留在列表並重新載入）
const onSaved = (contentId: number) => {
  if (contentId > 0) {
    router.push({ name: "forum-thread", params: { id: String(contentId) } });
  } else {
    loadTopics();
  }
};

onMounted(() => {
  store.fetchCategories();
});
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
          {{ subtitle }}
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
      </aside>

      <main class="col-md-9">
        <div class="d-flex flex-wrap align-items-center justify-content-end gap-2 mb-3">
          <form class="forum-home__search" role="search" @submit.prevent="submitSearch">
            <v-text-field
              v-model="searchInput"
              :maxlength="SEARCH_KEYWORD_MAX_LENGTH"
              prepend-inner-icon="mdi-magnify"
              placeholder="搜尋標題"
              aria-label="搜尋標題"
              density="compact"
              variant="outlined"
              hide-details
              clearable
              @click:clear="clearSearch"
              @click:prepend-inner="submitSearch"
            />
          </form>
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
          <template v-else-if="query.keyword">
            <p class="mb-3">找不到標題包含「{{ query.keyword }}」的文章</p>
            <v-btn color="primary" variant="tonal" @click="clearSearch">清除搜尋</v-btn>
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

  <ComposeDialog v-model="composeOpen" :target="composeTarget" @saved="onSaved" />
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

.forum-home__search {
  flex: 1 1 220px;
  max-width: 320px;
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
