<script setup lang="ts">
// 新版論壇列表的一張主題卡片（回文也會出現在列表中，連到所屬主題）
import { computed } from "vue";
import type { ContentListItem } from "@/types/contents";
import { toAbsoluteUrl } from "@/utils/contentBody";
import { formatRelativeTime } from "@/utils/relativeTime";
import { HOT_REPLY_THRESHOLD } from "@/stores/contents/topicListStore";

const props = defineProps<{ topic: ContentListItem; liking?: boolean }>();
const emit = defineEmits<{ like: [topic: ContentListItem] }>();

const REPLY_TYPE = 2;
const isReply = computed(() => props.topic.type === REPLY_TYPE && !!props.topic.parentContentId);
// 回文連到所屬主題，主題連到自己
const threadId = computed(() => (isReply.value ? props.topic.parentContentId : props.topic.contentId));
const threadLink = computed(() => ({ name: "forum-thread", params: { id: String(threadId.value) } }));
const authorLink = computed(() =>
  props.topic.username ? { name: "UserProfile", params: { username: props.topic.username } } : undefined,
);

const isHot = computed(() => props.topic.replyCount > HOT_REPLY_THRESHOLD);
const thumbnail = computed(() => (props.topic.thumbnailUrl ? toAbsoluteUrl(props.topic.thumbnailUrl) : ""));
const authorAvatar = computed(() => (props.topic.authorAvatarUrl ? toAbsoluteUrl(props.topic.authorAvatarUrl) : ""));
const lastReplyAvatar = computed(() =>
  props.topic.lastReplyUserAvatarUrl ? toAbsoluteUrl(props.topic.lastReplyUserAvatarUrl) : "",
);
const initial = (name: string | null) => (name || "?").trim().charAt(0).toUpperCase();
const title = computed(() => props.topic.title || (isReply.value ? "（回文）" : "（無標題）"));
</script>

<template>
  <v-card class="topic-card" rounded="lg" border flat>
    <div class="d-flex pa-4 ga-4">
      <div class="flex-grow-1 min-w-0">
        <div class="d-flex flex-wrap align-center ga-2 mb-2">
          <v-chip v-if="topic.categoryName" size="small" color="accent" variant="tonal" label>
            {{ topic.categoryName }}
          </v-chip>
          <v-chip v-if="isReply" size="small" variant="outlined" label :to="threadLink">回文 · 查看主題</v-chip>
          <v-chip v-if="topic.hasEntrustMission" size="small" color="primary" variant="flat" label>
            <v-icon icon="mdi-handshake-outline" start size="small" />委託任務
          </v-chip>
          <v-chip v-if="isHot" size="small" color="warning" variant="tonal" label>
            <v-icon icon="mdi-fire" start size="small" />熱門
          </v-chip>
        </div>

        <router-link :to="threadLink" class="topic-card__title text-h6 font-weight-bold">
          {{ title }}
        </router-link>

        <p v-if="topic.excerpt" class="topic-card__excerpt text-body-2 text-medium-emphasis mt-1 mb-0">
          {{ topic.excerpt }}
        </p>

        <div class="d-flex flex-wrap align-center ga-3 mt-3 text-body-2 text-medium-emphasis">
          <component
            :is="authorLink ? 'router-link' : 'span'"
            :to="authorLink"
            class="d-flex align-center ga-2 topic-card__author"
          >
            <v-avatar size="28" color="brand-light">
              <v-img v-if="authorAvatar" :src="authorAvatar" :alt="topic.username || ''" />
              <span v-else class="text-caption font-weight-bold">{{ initial(topic.username) }}</span>
            </v-avatar>
            <span class="font-weight-medium text-high-emphasis">{{ topic.username || "匿名" }}</span>
          </component>
          <span>{{ formatRelativeTime(topic.createdAt) }}</span>

          <v-spacer />

          <span class="d-flex align-center ga-1" :title="`${topic.replyCount} 則回覆`">
            <v-icon icon="mdi-comment-outline" size="small" />{{ topic.replyCount }}
          </span>
          <v-btn
            size="small"
            variant="text"
            :color="topic.myInteractions.like ? 'primary' : undefined"
            :prepend-icon="topic.myInteractions.like ? 'mdi-thumb-up' : 'mdi-thumb-up-outline'"
            :loading="liking"
            :aria-pressed="topic.myInteractions.like"
            :aria-label="topic.myInteractions.like ? '取消按讚' : '按讚'"
            @click="emit('like', topic)"
          >
            {{ topic.likeCount }}
          </v-btn>
        </div>

        <div
          v-if="topic.lastReplyUser && topic.lastReplyTime"
          class="d-flex align-center ga-2 mt-2 text-caption text-medium-emphasis"
        >
          <v-avatar size="20" color="brand-light">
            <v-img v-if="lastReplyAvatar" :src="lastReplyAvatar" :alt="topic.lastReplyUser" />
            <span v-else class="text-caption">{{ initial(topic.lastReplyUser) }}</span>
          </v-avatar>
          最後回覆 {{ topic.lastReplyUser }} · {{ formatRelativeTime(topic.lastReplyTime) }}
        </div>
      </div>

      <router-link v-if="thumbnail" :to="threadLink" class="topic-card__thumb d-none d-sm-block" tabindex="-1">
        <v-img :src="thumbnail" width="132" height="132" cover rounded="lg" alt="" />
      </router-link>
    </div>
  </v-card>
</template>

<style scoped>
.topic-card {
  transition: box-shadow 0.15s ease, border-color 0.15s ease;
}
.topic-card:hover {
  border-color: var(--incode-accent) !important;
  box-shadow: 0 4px 16px rgba(var(--incode-dark-rgb), 0.08);
}
.topic-card__title {
  color: var(--incode-dark);
  text-decoration: none;
  line-height: 1.4;
  word-break: break-word;
}
.topic-card__title:hover {
  color: var(--incode-primary);
  text-decoration: underline;
}
.topic-card__excerpt {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.topic-card__author {
  color: inherit;
  text-decoration: none;
}
.min-w-0 {
  min-width: 0;
}
.topic-card__thumb {
  flex-shrink: 0;
}
</style>
