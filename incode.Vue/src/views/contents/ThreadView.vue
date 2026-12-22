<script setup lang="ts">
// 討論串頁（/forum/:id）。主題（內文、按讚、收藏、留言）、回文（分頁，網址 ?page=&order=）、打賞、最佳解答、隱藏、檢舉；
// 回覆與編輯用新版編輯器（ComposeDialog）。id 是回文 / 留言時（舊連結、我的按讚 / 收藏）導向所屬主題的那一頁並捲動到該回文（#post-{id}）
import { computed, ref, watch } from "vue";
import { useRoute, useRouter, type LocationQueryValue } from "vue-router";
import threadApi from "@/api/threadApi";
import contentApi from "@/api/contentApi";
import contentInteractionApi from "@/api/contentInteractionApi";
import DefaultNavbar from "@/components/layout/NavbarDefault.vue";
import DefaultFooter from "@/components/layout/FooterCentered.vue";
import ThreadPostCard from "@/components/contents/forum/ThreadPostCard.vue";
import ComposeDialog, { type ComposeTarget } from "@/components/contents/forum/ComposeDialog.vue";
import TipDialog from "@/components/contents/forum/TipDialog.vue";
import { provideThreadContext, type ThreadContext } from "@/composables/useThreadContext";
import { useLoginGuardAlert } from "@/composables/useLoginGuardAlert";
import { useAuthStore } from "@/stores/users/auth";
import { apiErrorMessage, apiErrorStatus } from "@/utils/apiError";
import { alertError, confirmDialog } from "@/utils/pointShopSwal";
import { entrustStatusLabel, isEntrustOpen } from "@/utils/forumThread";
import type { MemberInteractionCategoryId, ThreadDetail, ThreadPost, ThreadPostOrder } from "@/types/contents";

const LIKE: MemberInteractionCategoryId = 1;
const HIDE: MemberInteractionCategoryId = 2;
const BOOKMARK: MemberInteractionCategoryId = 3;
const REPORT: MemberInteractionCategoryId = 4;
const REPLY_TYPE = 2;
const PAGE_SIZE = 20;

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const { ensureLoggedIn } = useLoginGuardAlert();

const topicId = computed(() => Number(route.params.id));
const page = computed(() => {
  const value = Number(Array.isArray(route.query.page) ? route.query.page[0] : route.query.page);
  return Number.isInteger(value) && value > 0 ? value : 1;
});
const order = computed<ThreadPostOrder>(() => (route.query.order === "newest" ? "newest" : "oldest"));
const queryId = (raw: LocationQueryValue | LocationQueryValue[] | undefined) => {
  const value = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isInteger(value) && value > 0 ? value : null;
};
/** 一開始就展開留言的主題 / 回文（從留言的連結導向時） */
const openCommentsFor = computed(() => queryId(route.query.open));
/** 一開始就展開留言回覆的留言（從留言回覆的連結導向時） */
const openRepliesFor = computed(() => queryId(route.query.comment));

const thread = ref<ThreadDetail | null>(null);
const notFound = ref(false);
const loadError = ref<string | null>(null);
const replies = ref<ThreadPost[]>([]);
const repliesTotal = ref(0);
const repliesPages = ref(0);
const repliesLoading = ref(false);
const repliesError = ref<string | null>(null);
/** 送出回覆後要捲動到的回文 */
const scrollTarget = ref<number | null>(null);

const topic = computed(() => thread.value?.topic ?? null);
const topicTitle = computed(() => topic.value?.title ?? "");
const entrust = computed(() => thread.value?.entrustMission ?? null);
const currentUserId = computed(() => (authStore.isAuthenticated ? (authStore.user?.id ?? null) : null));

// ========== 載入 ==========
let threadSeq = 0;
const loadThread = async () => {
  const seq = ++threadSeq;
  loadError.value = null;
  notFound.value = false;
  try {
    const data = await threadApi.getThread(topicId.value);
    if (seq !== threadSeq) return;
    thread.value = data;
  } catch (err) {
    if (seq !== threadSeq) return;
    thread.value = null;
    if (apiErrorStatus(err) === 404) await redirectToTopic(seq);
    else loadError.value = apiErrorMessage(err, "主題載入失敗，請稍後再試");
  }
};

/** id 不是主題（回文 / 留言）時導向所屬主題；找不到時顯示「找不到這個主題」 */
const redirectToTopic = async (seq: number) => {
  const contentId = topicId.value;
  try {
    const location = await threadApi.locate(contentId, PAGE_SIZE);
    if (seq !== threadSeq) return;
    if (location.topicId !== contentId) {
      // 留言：展開所屬回文（或主題）的留言（?open=）；留言回覆再展開所屬留言的回覆（?comment=），捲動到內容本身
      const isComment = location.replyId !== contentId;
      router.replace({
        name: "forum-thread",
        params: { id: String(location.topicId) },
        query: {
          ...(location.page > 1 ? { page: String(location.page) } : {}),
          ...(isComment ? { open: String(location.replyId ?? location.topicId) } : {}),
          ...(location.commentId && location.commentId !== contentId ? { comment: String(location.commentId) } : {}),
        },
        hash: `#post-${contentId}`,
      });
      return;
    }
  } catch {
    // 找不到時顯示「找不到這個主題」
  }
  if (seq === threadSeq) notFound.value = true;
};

// 網址的 #post-{id}：回文載入後捲動過去
watch(
  () => route.hash,
  (hash) => {
    const match = /^#post-(\d+)$/.exec(hash);
    if (match) scrollTarget.value = Number(match[1]);
  },
  { immediate: true },
);

let repliesSeq = 0;
const loadReplies = async () => {
  const seq = ++repliesSeq;
  repliesLoading.value = true;
  repliesError.value = null;
  try {
    const res = await threadApi.getPosts(topicId.value, { type: REPLY_TYPE, page: page.value, pageSize: PAGE_SIZE, order: order.value });
    if (seq !== repliesSeq) return;
    replies.value = res.items;
    repliesTotal.value = res.totalCount;
    repliesPages.value = res.totalPages;
    if (res.totalPages > 0 && page.value > res.totalPages) {
      router.replace({ query: { ...route.query, page: String(res.totalPages) } });
      return;
    }
    if (scrollTarget.value) {
      const id = scrollTarget.value;
      scrollTarget.value = null;
      // 留言還在載入時先捲動到所屬的回文，留言載入後由 CommentList 捲動到留言本身
      const fallback = openCommentsFor.value;
      requestAnimationFrame(() =>
        (document.getElementById(`post-${id}`) ?? (fallback ? document.getElementById(`post-${fallback}`) : null))
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
    }
  } catch (err) {
    if (seq !== repliesSeq) return;
    repliesError.value = apiErrorMessage(err, "回文載入失敗");
  } finally {
    if (seq === repliesSeq) repliesLoading.value = false;
  }
};

watch(topicId, () => {
  thread.value = null;
  replies.value = [];
  loadThread();
}, { immediate: true });
watch([topicId, page, order], loadReplies, { immediate: true });

// 登入 / 登出後重新讀取（myInteractions 是登入者自己的互動）
watch(currentUserId, () => {
  loadThread();
  loadReplies();
});

const setQuery = (patch: { page?: number; order?: ThreadPostOrder }) => {
  const next = { page: page.value, order: order.value, ...patch };
  router.push({
    query: {
      ...(next.page > 1 ? { page: String(next.page) } : {}),
      ...(next.order === "newest" ? { order: "newest" } : {}),
    },
  });
};

const orderModel = computed<ThreadPostOrder>({
  get: () => order.value,
  set: (value) => setQuery({ order: value, page: 1 }),
});
const pageModel = computed<number>({
  get: () => page.value,
  set: (value) => {
    setQuery({ page: value });
    document.getElementById("thread-replies")?.scrollIntoView({ behavior: "smooth" });
  },
});

/** 回文的樓層（依建立時間由舊到新，第 1 篇回文為 1 樓） */
const floorOf = (index: number) =>
  order.value === "oldest" ? (page.value - 1) * PAGE_SIZE + index + 1 : repliesTotal.value - ((page.value - 1) * PAGE_SIZE + index);

// ========== 動作（提供給貼文卡片與留言） ==========
const busyIds = ref(new Set<number>());

const withBusy = async (post: ThreadPost, action: () => Promise<void>) => {
  if (busyIds.value.has(post.contentId)) return;
  busyIds.value = new Set(busyIds.value).add(post.contentId);
  try {
    await action();
  } finally {
    const next = new Set(busyIds.value);
    next.delete(post.contentId);
    busyIds.value = next;
  }
};

const toggleInteraction = async (post: ThreadPost, categoryId: MemberInteractionCategoryId, message: string) => {
  if (!(await ensureLoggedIn(message))) return;
  await withBusy(post, async () => {
    try {
      const res = await contentInteractionApi.postInteraction({ interactionCategoryId: categoryId, contentId: post.contentId });
      const active = !res.isRemoved;
      if (categoryId === LIKE && post.myInteractions.like !== active) {
        post.likeCount = Math.max(0, post.likeCount + (active ? 1 : -1));
      }
      const key = ({ 1: "like", 2: "hide", 3: "bookmark", 4: "report" } as const)[categoryId];
      post.myInteractions = { ...post.myInteractions, [key]: active };
      if (categoryId === REPORT && active) notify("已檢舉，管理員會審核這篇內容");
    } catch (err) {
      alertError(apiErrorMessage(err, "操作失敗，請稍後再試"));
    }
  });
};

const snackbar = ref<string | null>(null);
/** 每則訊息重新建立 snackbar：前一則還沒消失時，它的計時器不會把新訊息提早關掉 */
const snackbarKey = ref(0);
const notify = (message: string) => {
  snackbar.value = message;
  snackbarKey.value += 1;
};

// 打賞
const tipOpen = ref(false);
const tipPost = ref<ThreadPost | null>(null);
const openTip = async (post: ThreadPost) => {
  if (!(await ensureLoggedIn("請先登入後再打賞"))) return;
  tipPost.value = post;
  tipOpen.value = true;
};

// 最佳解答：只有委託人、委託徵求中、還沒選過時；不能選自己的內容（後端也會檢查）
const canSelectBest = (post: ThreadPost) => {
  const e = entrust.value;
  return (
    !!e &&
    e.status === "open" &&
    e.bestContentId === null &&
    currentUserId.value !== null &&
    e.userId === currentUserId.value &&
    post.userId !== currentUserId.value &&
    post.type !== 1
  );
};

const selectBest = async (post: ThreadPost) => {
  const e = entrust.value;
  if (!e || !canSelectBest(post)) return;
  const confirmed = await confirmDialog({
    title: "選為最佳解答？",
    text: `賞金 ${e.rewardPoints} 點會發給 ${post.username}，選擇後無法更改`,
    confirmText: "確定",
    icon: "question",
  });
  if (!confirmed) return;
  await withBusy(post, async () => {
    try {
      await contentInteractionApi.bestAnswer({ entrustMissionId: e.entrustMissionId, contentId: post.contentId });
      notify(`已選為最佳解答，賞金已發給 ${post.username}`);
      await loadThread();
    } catch (err) {
      alertError(apiErrorMessage(err, "選擇最佳解答失敗，請稍後再試"));
      await loadThread();
    }
  });
};

const composeOpen = ref(false);
const composeTarget = ref<ComposeTarget | null>(null);
let onComposeSaved: Parameters<ThreadContext["openEditor"]>[1] | null = null;

const openEditor: ThreadContext["openEditor"] = (target, onSaved) => {
  composeTarget.value = target;
  onComposeSaved = onSaved;
  composeOpen.value = true;
};

const handleSaved = (contentId: number) => {
  const callback = onComposeSaved;
  onComposeSaved = null;
  callback?.(contentId);
};

provideThreadContext({
  topicId,
  topicTitle,
  currentUserId,
  bestContentId: computed(() => entrust.value?.bestContentId ?? null),
  openCommentsFor,
  openRepliesFor,
  busyIds,
  toggleLike: (post) => toggleInteraction(post, LIKE, "請先登入後再按讚"),
  toggleBookmark: (post) => toggleInteraction(post, BOOKMARK, "請先登入後再收藏"),
  toggleHide: (post) => toggleInteraction(post, HIDE, "請先登入後再隱藏"),
  toggleReport: async (post) => {
    if (!post.myInteractions.report) {
      if (!(await ensureLoggedIn("請先登入後再檢舉"))) return;
      const confirmed = await confirmDialog({ title: "檢舉這篇內容？", text: "管理員會審核被檢舉的內容", confirmText: "檢舉" });
      if (!confirmed) return;
    }
    await toggleInteraction(post, REPORT, "請先登入後再檢舉");
  },
  openTip,
  canSelectBest,
  selectBest,
  adjustCommentCount: (post, delta) => {
    post.commentCount = Math.max(0, post.commentCount + delta);
  },
  removePost: async (post, onRemoved) => {
    const confirmed = await confirmDialog({
      title: post.type === 1 ? "確定要刪除這個主題嗎？" : "確定要刪除嗎？",
      text: "刪除後無法復原",
      confirmText: "刪除",
    });
    if (!confirmed) return;
    await withBusy(post, async () => {
      try {
        await contentApi.deleteContent(post.contentId);
        onRemoved();
      } catch (err) {
        // 有徵求中委託的主題不能刪除（409，訊息說明要先取消委託）
        alertError(apiErrorMessage(err, "刪除失敗，請稍後再試"));
      }
    });
  },
  openEditor,
});

// ========== 主題與回覆 ==========
const replyToTopic = async () => {
  if (!topic.value) return;
  if (!(await ensureLoggedIn("請先登入後再回覆"))) return;
  openEditor({ mode: "reply", topicId: topic.value.contentId, topicTitle: topic.value.title }, (contentId) => {
    if (topic.value) topic.value.replyCount += 1;
    scrollTarget.value = contentId;
    // 新回文在最舊排序的最後一頁、最新排序的第一頁
    const lastPage = Math.max(1, Math.ceil((repliesTotal.value + 1) / PAGE_SIZE));
    const targetPage = order.value === "oldest" ? lastPage : 1;
    if (targetPage === page.value) loadReplies();
    else setQuery({ page: targetPage });
  });
};

const onTopicRemoved = () => router.push({ name: "forum", query: thread.value?.categoryId ? { category: String(thread.value.categoryId) } : {} });

const onReplyRemoved = () => {
  if (topic.value) topic.value.replyCount = Math.max(0, topic.value.replyCount - 1);
  loadReplies();
};

const goBack = () => {
  const back = window.history.state?.back;
  if (typeof back === "string" && /^\/forum\/?(\?|$)/.test(back)) router.back();
  else router.push({ name: "forum" });
};

const formatDate = (value: string | null) => (value ? new Date(value).toLocaleDateString("zh-TW") : "");

const entrustSummary = computed(() => {
  const e = entrust.value;
  if (!e) return "";
  const parts = [`賞金 ${e.rewardPoints} 點`, entrustStatusLabel(e.status)];
  if (e.deadline) parts.push(`截止 ${formatDate(e.deadline)}`);
  const summary = parts.join("・");
  return isEntrustOpen(e.status) ? `${summary}。回覆這個主題，被委託人選為最佳解答即可獲得賞金` : summary;
});
</script>

<template>
  <DefaultNavbar light />

  <div class="thread-view container mt-4 mb-5">
    <v-btn variant="text" prepend-icon="mdi-arrow-left" class="mb-3 px-1" @click="goBack">返回論壇</v-btn>

    <v-alert v-if="notFound" type="info" variant="tonal">
      找不到這個主題，可能已被刪除。
      <template #append><v-btn variant="text" :to="{ name: 'forum' }">回到論壇</v-btn></template>
    </v-alert>
    <v-alert v-else-if="loadError" type="error" variant="tonal">
      {{ loadError }}
      <template #append><v-btn variant="text" @click="loadThread">重試</v-btn></template>
    </v-alert>
    <v-skeleton-loader v-else-if="!topic" type="article, actions" class="rounded-lg" />

    <template v-else>
      <header class="mb-3">
        <v-chip
          v-if="thread?.categoryName"
          :to="{ name: 'forum', query: thread.categoryId ? { category: String(thread.categoryId) } : {} }"
          size="small"
          color="accent"
          variant="tonal"
          prepend-icon="mdi-folder-outline"
          class="mb-2"
        >
          {{ thread.categoryName }}
        </v-chip>
        <h1 class="thread-view__title">{{ topic.title }}</h1>
      </header>

      <v-alert
        v-if="entrust"
        :type="isEntrustOpen(entrust.status) ? 'info' : undefined"
        variant="tonal"
        icon="mdi-handshake-outline"
        class="mb-4"
      >
        <div class="font-weight-bold">委託任務：{{ entrust.title }}</div>
        <div class="text-body-2">{{ entrustSummary }}</div>
      </v-alert>

      <ThreadPostCard :post="topic" variant="topic" @edited="loadThread" @removed="onTopicRemoved">
        <template #actions>
          <v-btn
            variant="text"
            size="small"
            :color="topic.myInteractions.bookmark ? 'primary' : undefined"
            :prepend-icon="topic.myInteractions.bookmark ? 'mdi-bookmark' : 'mdi-bookmark-outline'"
            :aria-pressed="topic.myInteractions.bookmark"
            :disabled="busyIds.has(topic.contentId)"
            @click="toggleInteraction(topic, BOOKMARK, '請先登入後再收藏')"
          >
            {{ topic.myInteractions.bookmark ? "已收藏" : "收藏" }}
          </v-btn>
        </template>
      </ThreadPostCard>

      <section id="thread-replies" class="mt-6">
        <div class="d-flex align-center flex-wrap ga-3 mb-3">
          <h2 class="thread-view__section-title mb-0">{{ repliesTotal }} 則回文</h2>
          <v-btn-toggle v-model="orderModel" mandatory density="compact" variant="outlined" divided color="primary">
            <v-btn value="oldest" size="small">由舊到新</v-btn>
            <v-btn value="newest" size="small">由新到舊</v-btn>
          </v-btn-toggle>
          <v-spacer />
          <v-btn color="primary" prepend-icon="mdi-pencil-plus-outline" @click="replyToTopic">回覆主題</v-btn>
        </div>

        <v-alert v-if="repliesError" type="error" variant="tonal" class="mb-3">
          {{ repliesError }}
          <template #append><v-btn variant="text" @click="loadReplies">重試</v-btn></template>
        </v-alert>
        <div v-else-if="repliesLoading && !replies.length" class="d-flex flex-column ga-3">
          <v-skeleton-loader v-for="n in 2" :key="n" type="list-item-avatar-three-line" class="rounded-lg" />
        </div>
        <div v-else-if="!replies.length" class="thread-view__empty text-center py-8">
          <p class="mb-3">還沒有人回覆，來當第一個吧</p>
          <v-btn color="primary" variant="tonal" @click="replyToTopic">回覆主題</v-btn>
        </div>
        <div v-else class="d-flex flex-column ga-3" :class="{ 'thread-view__list--loading': repliesLoading }">
          <ThreadPostCard
            v-for="(reply, index) in replies"
            :key="reply.contentId"
            :post="reply"
            variant="reply"
            :floor="floorOf(index)"
            @edited="loadReplies"
            @removed="onReplyRemoved"
          />
        </div>

        <v-pagination
          v-if="repliesPages > 1"
          v-model="pageModel"
          :length="repliesPages"
          :total-visible="7"
          color="primary"
          class="mt-4"
        />
      </section>
    </template>
  </div>

  <ComposeDialog v-model="composeOpen" :target="composeTarget" @saved="handleSaved" />
  <TipDialog v-model="tipOpen" :post="tipPost" @tipped="(amount) => notify(`已打賞 ${amount} 點給 ${tipPost?.username ?? ''}`)" />
  <v-snackbar :key="snackbarKey" :model-value="!!snackbar" timeout="3000" @update:model-value="snackbar = null">{{ snackbar }}</v-snackbar>
  <DefaultFooter />
</template>

<style scoped>
.thread-view {
  max-width: 960px;
}

.thread-view__title {
  font-size: 1.75rem;
  font-weight: 700;
  color: var(--incode-dark);
  word-break: break-word;
}

.thread-view__section-title {
  font-size: 1.15rem;
  font-weight: 700;
  color: var(--incode-dark);
}

.thread-view__empty {
  color: rgba(var(--incode-dark-rgb), 0.6);
  border: 1px dashed rgba(var(--incode-dark-rgb), 0.2);
  border-radius: 12px;
}

.thread-view__list--loading {
  opacity: 0.6;
  transition: opacity 0.2s;
}
</style>
