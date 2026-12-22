<script setup lang="ts">
// 某篇主題 / 回文底下的留言，或某則留言底下的留言回覆（由舊到新，「載入更多」逐頁載入）。
// 留言以純文字輸入（跳脫後存成 HTML，保留換行）；編輯用完整編輯器，保留舊的格式
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import threadApi from "@/api/threadApi";
import contentApi from "@/api/contentApi";
import { useThreadContext } from "@/composables/useThreadContext";
import PostMoreMenu from "@/components/contents/forum/PostMoreMenu.vue";
import { useLoginGuardAlert } from "@/composables/useLoginGuardAlert";
import { useAuthStore } from "@/stores/users/auth";
import { apiErrorMessage } from "@/utils/apiError";
import { normalizeRichContent } from "@/utils/sanitizeHtml";
import { toAbsoluteUrl } from "@/utils/contentBody";
import { formatRelativeTime } from "@/utils/relativeTime";
import { COMMENT_MAX_LENGTH, buildReplyTitle, commentTextToHtml, isEdited } from "@/utils/forumThread";
import type { ContentType, ThreadPost } from "@/types/contents";

const props = defineProps<{ parent: ThreadPost }>();

const COMMENT_TYPE = 3;
const COMMENT_REPLY_TYPE = 4;
const PAGE_SIZE = 20;

const ctx = useThreadContext();
const { ensureLoggedIn } = useLoginGuardAlert();
const authStore = useAuthStore();
const route = useRoute();

/** 留言底下是留言回覆，其他（主題 / 回文）底下是留言 */
const childType = computed<ContentType>(() => (props.parent.type === COMMENT_TYPE ? COMMENT_REPLY_TYPE : COMMENT_TYPE));
const isNested = computed(() => childType.value === COMMENT_REPLY_TYPE);

const items = ref<ThreadPost[]>([]);
const loadedPages = ref(0);
const totalPages = ref(0);
const loading = ref(false);
const error = ref<string | null>(null);
const text = ref("");
const sending = ref(false);
const sendError = ref<string | null>(null);
/** 展開留言回覆的留言 */
const openReplies = ref(new Set<number>());
/** 隱藏的留言預設收合，按「顯示」才展開（只影響這次瀏覽） */
const revealed = ref(new Set<number>());
const isCollapsed = (item: ThreadPost) => item.myInteractions.hide && !revealed.value.has(item.contentId);
const reveal = (item: ThreadPost) => {
  revealed.value = new Set(revealed.value).add(item.contentId);
};

const fetchPage = (page: number) =>
  threadApi.getPosts(props.parent.contentId, { type: childType.value, page, pageSize: PAGE_SIZE });

const loadMore = async () => {
  if (loading.value) return;
  loading.value = true;
  error.value = null;
  try {
    const res = await fetchPage(loadedPages.value + 1);
    const known = new Set(items.value.map((i) => i.contentId));
    items.value.push(...res.items.filter((i) => !known.has(i.contentId)));
    loadedPages.value = res.currentPage;
    totalPages.value = res.totalPages;
  } catch (err) {
    error.value = apiErrorMessage(err, "留言載入失敗");
  } finally {
    loading.value = false;
  }
};

/** 編輯 / 刪除後重新讀取已載入的頁數 */
const reload = async () => {
  const pages = Math.max(loadedPages.value, 1);
  try {
    const results = [];
    for (let page = 1; page <= pages; page++) {
      const res = await fetchPage(page);
      results.push(res);
      if (page >= res.totalPages) break;
    }
    items.value = results.flatMap((r) => r.items);
    const last = results[results.length - 1];
    loadedPages.value = last?.currentPage ?? 0;
    totalPages.value = last?.totalPages ?? 0;
  } catch (err) {
    error.value = apiErrorMessage(err, "留言載入失敗");
  }
};

const hasMore = computed(() => loadedPages.value < totalPages.value);

const send = async () => {
  const value = text.value.trim();
  if (!value || sending.value) return;
  if (!(await ensureLoggedIn("請先登入後再留言"))) return;
  if (value.length > COMMENT_MAX_LENGTH) {
    sendError.value = `留言最多 ${COMMENT_MAX_LENGTH} 字`;
    return;
  }
  sending.value = true;
  sendError.value = null;
  try {
    const title = buildReplyTitle(ctx.topicTitle.value);
    const body = commentTextToHtml(value);
    const created = await contentApi.createContent({
      parentContentId: props.parent.contentId,
      title,
      body,
      type: childType.value,
    });
    text.value = "";
    ctx.adjustCommentCount(props.parent, 1);
    // 新留言直接加在最後（還沒載入的頁數之後以 contentId 去重）
    const user = authStore.user;
    const now = new Date().toISOString();
    items.value.push({
      contentId: created.contentId,
      parentContentId: props.parent.contentId,
      type: childType.value,
      userId: user?.id ?? 0,
      username: user?.username ?? "",
      authorAvatarUrl: user?.avatar ?? null,
      title,
      bodyHtml: body,
      createdAt: created.createdAt ?? now,
      updatedAt: created.updatedAt ?? now,
      likeCount: 0,
      replyCount: 0,
      commentCount: 0,
      myInteractions: { like: false, hide: false, bookmark: false, report: false, categories: [], map: {} },
    });
  } catch (err) {
    sendError.value = apiErrorMessage(err, "留言失敗，請稍後再試");
  } finally {
    sending.value = false;
  }
};

const edit = (item: ThreadPost) =>
  ctx.openEditor(
    { mode: "edit", contentId: item.contentId, title: item.title, body: item.bodyHtml, version: item.updatedAt, hideTitle: true },
    () => reload(),
  );

const remove = (item: ThreadPost) =>
  ctx.removePost(item, () => {
    ctx.adjustCommentCount(props.parent, -1);
    reload();
  });

// 注音 / 拼音選字時按的 Enter 不送出（isComposing；舊瀏覽器以 keyCode 229 表示輸入法處理中）
const onEnter = (event: KeyboardEvent) => {
  if (event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  send();
};

const toggleReplies = (item: ThreadPost) => {
  const next = new Set(openReplies.value);
  if (next.has(item.contentId)) next.delete(item.contentId);
  else next.add(item.contentId);
  openReplies.value = next;
};

const isOwner = (item: ThreadPost) => ctx.currentUserId.value !== null && ctx.currentUserId.value === item.userId;
const bodyOf = (item: ThreadPost) => normalizeRichContent(item.bodyHtml ?? "", toAbsoluteUrl).sanitizedHtml;
const avatarOf = (item: ThreadPost) => (item.authorAvatarUrl ? toAbsoluteUrl(item.authorAvatarUrl) : "");
const initial = (name: string) => (name ? name.trim().charAt(0).toUpperCase() : "?");

/**
 * 從留言 / 留言回覆的連結導向時，這個列表要找的內容（沒有時為 null）：
 * 留言列表找留言本身（#post-{id}）或留言回覆所屬的留言（?comment=），留言回覆的列表找留言回覆本身
 */
const linkedId = (): number | null => {
  const match = /^#post-(\d+)$/.exec(route.hash);
  if (!match) return null;
  const target = Number(match[1]);
  if (isNested.value) return ctx.openRepliesFor.value === props.parent.contentId ? target : null;
  return ctx.openCommentsFor.value === props.parent.contentId ? (ctx.openRepliesFor.value ?? target) : null;
};

let unmounted = false;
onBeforeUnmount(() => {
  unmounted = true;
});

onMounted(async () => {
  const wanted = linkedId();
  await loadMore();
  if (wanted === null) return;
  const found = () => items.value.some((i) => i.contentId === wanted);
  // 不在第一頁時繼續載入到找到為止
  while (!found() && hasMore.value && !error.value && !unmounted) await loadMore();
  if (!found() || unmounted) return;
  // 留言回覆：先展開所屬的留言，由裡面的列表再捲動到留言回覆本身
  if (!isNested.value && ctx.openRepliesFor.value === wanted) openReplies.value = new Set(openReplies.value).add(wanted);
  await nextTick();
  document.getElementById(`post-${wanted}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
});
</script>

<template>
  <div class="comment-list" :class="{ 'comment-list--nested': isNested }">
    <div v-for="item in items" :key="item.contentId" :id="`post-${item.contentId}`" class="comment d-flex ga-2 py-2">
      <v-avatar :size="isNested ? 24 : 28" color="brand-light" class="flex-shrink-0">
        <v-img v-if="avatarOf(item)" :src="avatarOf(item)" :alt="item.username" />
        <span v-else class="text-caption font-weight-bold">{{ initial(item.username) }}</span>
      </v-avatar>
      <div class="flex-grow-1 min-w-0">
        <div class="comment__meta">
          <router-link :to="{ name: 'UserProfile', params: { username: item.username } }" class="comment__author">{{ item.username }}</router-link>
          <span class="ms-2">{{ formatRelativeTime(item.createdAt) }}<template v-if="isEdited(item.createdAt, item.updatedAt)">・已編輯</template></span>
        </div>
        <div v-if="isCollapsed(item)" class="comment__body text-medium-emphasis">
          你已隱藏這則留言
          <v-btn variant="text" size="x-small" @click="reveal(item)">顯示</v-btn>
          <v-btn variant="text" size="x-small" :disabled="ctx.busyIds.value.has(item.contentId)" @click="ctx.toggleHide(item)">取消隱藏</v-btn>
        </div>
        <div v-else-if="item.bodyHtml === null" class="comment__body text-medium-emphasis">內容暫時無法讀取</div>
        <!-- 內容已經過 DOMPurify 過濾（normalizeRichContent） -->
        <div v-else class="comment__body" v-html="bodyOf(item)"></div>
        <div v-if="!isCollapsed(item)" class="d-flex align-center flex-wrap comment__actions">
          <v-btn
            variant="text"
            size="x-small"
            :color="item.myInteractions.like ? 'primary' : undefined"
            :prepend-icon="item.myInteractions.like ? 'mdi-thumb-up' : 'mdi-thumb-up-outline'"
            :aria-pressed="item.myInteractions.like"
            :disabled="ctx.busyIds.value.has(item.contentId)"
            @click="ctx.toggleLike(item)"
          >
            {{ item.likeCount }}
          </v-btn>
          <v-btn v-if="!isNested" variant="text" size="x-small" @click="toggleReplies(item)">
            {{ item.commentCount > 0 ? `回覆 ${item.commentCount}` : "回覆" }}
          </v-btn>
          <v-btn
            v-if="ctx.canSelectBest(item)"
            variant="text"
            size="x-small"
            color="success"
            :disabled="ctx.busyIds.value.has(item.contentId)"
            @click="ctx.selectBest(item)"
          >
            選為最佳解答
          </v-btn>
          <v-chip v-if="ctx.bestContentId.value === item.contentId" color="success" size="x-small" variant="flat" class="ms-1">最佳解答</v-chip>
          <template v-if="isOwner(item)">
            <v-btn variant="text" size="x-small" :disabled="item.bodyHtml === null" @click="edit(item)">編輯</v-btn>
            <v-btn variant="text" size="x-small" @click="remove(item)">刪除</v-btn>
          </template>
          <PostMoreMenu v-else :post="item" size="x-small" />
        </div>
        <CommentList v-if="!isNested && openReplies.has(item.contentId)" :parent="item" class="mt-1" />
      </div>
    </div>

    <v-alert v-if="error" type="error" variant="tonal" density="compact" class="my-2">
      {{ error }}
      <template #append><v-btn variant="text" size="small" @click="loadMore">重試</v-btn></template>
    </v-alert>
    <div v-if="loading && !items.length" class="py-2"><v-progress-linear indeterminate color="primary" /></div>
    <v-btn v-if="hasMore" variant="text" size="small" :loading="loading" class="mb-2" @click="loadMore">載入更多留言</v-btn>
    <p v-if="!loading && !error && !items.length && !isNested" class="comment-list__empty mb-2">還沒有留言</p>

    <div class="d-flex align-start ga-2 mt-1">
      <v-textarea
        v-model="text"
        :placeholder="isNested ? '回覆這則留言…' : '寫下留言…'"
        rows="1"
        auto-grow
        :maxlength="COMMENT_MAX_LENGTH"
        variant="outlined"
        density="compact"
        hide-details="auto"
        :error-messages="sendError ?? undefined"
        :disabled="sending"
        @keydown.enter.exact="onEnter"
      />
      <v-btn color="primary" variant="flat" :loading="sending" :disabled="!text.trim()" class="mt-1" @click="send">送出</v-btn>
    </div>
  </div>
</template>

<style scoped>
.comment-list--nested {
  border-left: 2px solid rgba(var(--incode-dark-rgb), 0.1);
  padding-left: 12px;
}

.comment__meta {
  font-size: 0.8125rem;
  color: rgba(var(--incode-dark-rgb), 0.6);
}

.comment__author {
  font-weight: 600;
  color: var(--incode-dark);
  text-decoration: none;
}

.comment__body {
  word-break: break-word;
  color: var(--incode-dark);
}

.comment__body :deep(p) {
  margin-bottom: 0.25rem;
}

.comment__body :deep(img) {
  max-width: 100%;
  height: auto;
}

.comment__actions {
  margin-left: -8px;
}

.comment-list__empty {
  font-size: 0.875rem;
  color: rgba(var(--incode-dark-rgb), 0.5);
}

.min-w-0 {
  min-width: 0;
}
</style>
