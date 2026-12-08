<script setup lang="ts">
  import { ref, onMounted } from "vue";
  import axios from "axios";
  import { buildPostCard, DEFAULT_POST_IMAGE, type PostCard } from "@/utils/postPreview";
  import type { ContentDto } from "@/types/contents";
  import type { PagedResult } from "@/types/api";

  const items = ref<PostCard[]>([]);
  const isLoading = ref(false);

  const fetchMyPosts = async () => {
    isLoading.value = true;
    try {
      const response = await axios.get<PagedResult<ContentDto>>("/contentapi/me/posts");
      // 逐篇下載內文，取第一張圖與摘要
      items.value = await Promise.all((response.data.items || []).map((post) => buildPostCard(post)));
    } catch (error) {
      console.error("列表取得失敗:", error);
    } finally {
      isLoading.value = false;
    }
  };

  onMounted(() => {
    fetchMyPosts();
  });
</script>

<template>
  <div class="d-flex justify-space-between align-center mb-4 mt-4 px-4">
    <h3 class="text-h6 font-weight-bold text-grey-darken-3 mb-0">我的文章</h3>
  </div>

  <v-container class="pa-0 px-4 mb-4" fluid>
    <v-row v-if="isLoading">
      <v-col cols="12" class="text-center py-10">
        <v-progress-circular indeterminate color="primary"></v-progress-circular>
        <div class="mt-2 text-grey">載入文章中...</div>
      </v-col>
    </v-row>
    <v-row v-else-if="items.length === 0">
      <v-col cols="12" class="text-center py-10 text-grey">
        目前還沒有發佈任何文章
      </v-col>
    </v-row>
    <v-row v-else>
      <v-col v-for="item in items" :key="item.id" cols="12" sm="6" md="4">
        <v-card class="h-100 d-flex flex-column rounded-lg" border flat hover elevation="0">
          <v-img :src="item.img" height="200" cover class="rounded-t-lg align-end"
            gradient="to bottom, rgba(0,0,0,0) 60%, rgba(0,0,0,0.6) 100%"
            @error="item.img = DEFAULT_POST_IMAGE"
          >
            <v-card-title class="text-white text-subtitle-1 font-weight-bold px-4 pb-2">
              {{ item.title }}
            </v-card-title>
          </v-img>

          <v-card-item class="pt-3 pb-2">
            <div class="d-flex align-center justify-space-between mb-2">
              <v-chip size="x-small" color="primary" variant="tonal" class="font-weight-bold">
                {{ item.category }}
              </v-chip>
              <span class="text-caption text-grey">
                <v-icon icon="mdi-calendar-blank" size="small" start class="mr-1"></v-icon>
                {{ item.date }}
              </span>
            </div>
            <div class="text-body-2 text-medium-emphasis text-truncate-2">
              {{ item.content }}
            </div>
          </v-card-item>
          <v-spacer></v-spacer>
          <v-card-actions class="px-4 pb-4 pt-0">
            <router-link :to="`/forum/${item.id}`">
              <v-btn variant="text" color="grey-darken-1" class="px-0" size="small">
                繼續閱讀
              </v-btn>
            </router-link>
            <v-spacer></v-spacer>
            <v-btn icon="mdi-pencil-outline" size="small" variant="text" color="grey"></v-btn>
            <v-btn icon="mdi-delete-outline" size="small" variant="text" color="grey"></v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>

<style scoped>
  /* 限制文字行數 CSS */
  .text-truncate-2 {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>