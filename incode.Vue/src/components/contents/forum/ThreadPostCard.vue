<script setup lang="ts">
// 新版討論串頁的一篇主題 / 回文：作者、時間、內文（過濾後放進 sandbox iframe）、按讚、留言、打賞、選最佳解答；
// 作者本人可編輯 / 刪除，別人的內容可以隱藏（收合）/ 檢舉
import { computed, ref } from "vue";
import HtmlIframe from "@/components/common/HtmlIframe.vue";
import CommentList from "@/components/contents/forum/CommentList.vue";
import PostMoreMenu from "@/components/contents/forum/PostMoreMenu.vue";
import { useThreadContext } from "@/composables/useThreadContext";
import { normalizeRichContent } from "@/utils/sanitizeHtml";
import { toAbsoluteUrl } from "@/utils/contentBody";
import { formatRelativeTime } from "@/utils/relativeTime";
import { isAutoReplyTitle, isEdited } from "@/utils/forumThread";
import type { ThreadPost } from "@/types/contents";

const props = defineProps<{ post: ThreadPost; variant: "topic" | "reply"; floor?: number }>();
const emit = defineEmits<{ edited: []; removed: [] }>();

const ctx = useThreadContext();

const isOwner = computed(() => ctx.currentUserId.value !== null && ctx.currentUserId.value === props.post.userId);
const isBest = computed(() => props.variant === "reply" && ctx.bestContentId.value === props.post.contentId);
const busy = computed(() => ctx.busyIds.value.has(props.post.contentId));
const avatar = computed(() => (props.post.authorAvatarUrl ? toAbsoluteUrl(props.post.authorAvatarUrl) : ""));
const bodyHtml = computed(() => normalizeRichContent(props.post.bodyHtml ?? "", toAbsoluteUrl).sanitizedHtml);
const showOwnTitle = computed(() => props.variant === "reply" && !isAutoReplyTitle(props.post.title));
const edited = computed(() => isEdited(props.post.createdAt, props.post.updatedAt));
// 留言預設收合（展開時才載入，一頁的回文不會各自發出請求）；從留言的連結導向時展開所屬的那一篇
const showComments = ref(ctx.openCommentsFor.value === props.post.contentId);
/** 隱藏的內容預設收合，按「顯示」才展開（只影響這次瀏覽） */
const revealed = ref(false);
const collapsed = computed(() => props.post.myInteractions.hide && !revealed.value);

// iframe 不會繼承網站的字型，內文用與網站相同的字型（Material Kit 的 Roboto + 系統中文字型）
const BODY_CSS = 'body { font-family: "Roboto", "Helvetica Neue", Arial, "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif; } img { max-width: 100%; height: auto; }';

const initial = (name: string) => (name ? name.trim().charAt(0).toUpperCase() : "?");
const fullTime = (value: string | null) => (value ? new Date(value).toLocaleString("zh-TW", { hour12: false }) : "");

const edit = () => {
  ctx.openEditor(
    {
      mode: "edit",
      contentId: props.post.contentId,
      title: props.post.title,
      body: props.post.bodyHtml,
      version: props.post.updatedAt,
      hideTitle: props.variant !== "topic",
    },
    () => emit("edited"),
  );
};

const remove = () => ctx.removePost(props.post, () => emit("removed"));
</script>

<template>
  <v-card :id="`post-${post.contentId}`" class="thread-post" :class="{ 'thread-post--best': isBest }" variant="outlined">
    <div class="d-flex align-center ga-3 px-4 pt-4">
      <router-link :to="{ name: 'UserProfile', params: { username: post.username } }" class="d-flex align-center ga-2 thread-post__author">
        <v-avatar size="36" color="brand-light">
          <v-img v-if="avatar" :src="avatar" :alt="post.username" />
          <span v-else class="font-weight-bold">{{ initial(post.username) }}</span>
        </v-avatar>
        <span class="font-weight-medium">{{ post.username }}</span>
      </router-link>
      <span class="thread-post__meta" :title="fullTime(post.createdAt)">
        {{ formatRelativeTime(post.createdAt) }}<template v-if="edited">・已編輯</template>
      </span>
      <v-spacer />
      <v-chip v-if="isBest" color="success" size="small" prepend-icon="mdi-check-circle" variant="flat">最佳解答</v-chip>
      <span v-if="floor" class="thread-post__floor">#{{ floor }}</span>
    </div>

    <div v-if="collapsed" class="d-flex align-center ga-2 px-4 py-3 thread-post__hidden">
      <span>你已隱藏這篇{{ variant === "topic" ? "主題" : "回文" }}</span>
      <v-btn variant="text" size="small" @click="revealed = true">顯示</v-btn>
      <v-btn variant="text" size="small" :disabled="busy" @click="ctx.toggleHide(post)">取消隱藏</v-btn>
    </div>

    <template v-else>
    <div class="px-4 pt-3">
      <h3 v-if="showOwnTitle" class="thread-post__title mb-2">{{ post.title }}</h3>
      <v-alert v-if="post.bodyHtml === null" type="warning" variant="tonal" density="compact">內文暫時無法讀取</v-alert>
      <HtmlIframe v-else :html="bodyHtml" :min-height="variant === 'topic' ? 120 : 40" :extra-css="BODY_CSS" />
    </div>

    <div class="d-flex align-center flex-wrap ga-1 px-2 py-2">
      <v-btn
        variant="text"
        size="small"
        :color="post.myInteractions.like ? 'primary' : undefined"
        :prepend-icon="post.myInteractions.like ? 'mdi-thumb-up' : 'mdi-thumb-up-outline'"
        :aria-pressed="post.myInteractions.like"
        :disabled="busy"
        @click="ctx.toggleLike(post)"
      >
        {{ post.likeCount }}
      </v-btn>
      <v-btn variant="text" size="small" prepend-icon="mdi-comment-outline" :aria-expanded="showComments" @click="showComments = !showComments">
        {{ post.commentCount > 0 ? `留言 ${post.commentCount}` : "留言" }}
      </v-btn>
      <v-btn v-if="!isOwner" variant="text" size="small" prepend-icon="mdi-gift-outline" @click="ctx.openTip(post)">打賞</v-btn>
      <v-btn
        v-if="ctx.canSelectBest(post)"
        variant="text"
        size="small"
        color="success"
        prepend-icon="mdi-trophy-outline"
        :disabled="busy"
        @click="ctx.selectBest(post)"
      >
        選為最佳解答
      </v-btn>
      <slot name="actions" />
      <v-spacer />
      <template v-if="isOwner">
        <v-btn variant="text" size="small" prepend-icon="mdi-pencil-outline" :disabled="post.bodyHtml === null" @click="edit">編輯</v-btn>
        <v-btn variant="text" size="small" prepend-icon="mdi-delete-outline" @click="remove">刪除</v-btn>
      </template>
      <PostMoreMenu v-else :post="post" />
    </div>

    <v-expand-transition>
      <div v-if="showComments" class="thread-post__comments px-4 pb-4">
        <CommentList :parent="post" />
      </div>
    </v-expand-transition>
    </template>
  </v-card>
</template>

<style scoped>
.thread-post {
  border-color: rgba(var(--incode-dark-rgb), 0.12);
  border-radius: 12px;
}

.thread-post--best {
  border: 2px solid rgb(var(--v-theme-success));
}

.thread-post__author {
  color: var(--incode-dark);
  text-decoration: none;
}

.thread-post__meta,
.thread-post__floor {
  font-size: 0.8125rem;
  color: rgba(var(--incode-dark-rgb), 0.6);
}

.thread-post__title {
  font-size: 1.05rem;
  font-weight: 600;
  color: var(--incode-dark);
}

.thread-post__hidden {
  font-size: 0.875rem;
  color: rgba(var(--incode-dark-rgb), 0.6);
}

.thread-post__comments {
  border-top: 1px solid rgba(var(--incode-dark-rgb), 0.08);
  padding-top: 12px;
}
</style>
