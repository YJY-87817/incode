<script setup lang="ts">
import { ref, onMounted } from "vue";
import axios from "axios";
import { buildPostCard, DEFAULT_POST_IMAGE, type PostCard } from "@/utils/postPreview";
import type { ContentDto } from "@/types/contents";
import type { PagedResult } from "@/types/api";

// show：控制展開 / 收合完整內文
const items = ref<(PostCard & { show: boolean })[]>([]);
const isLoading = ref(false);

const fetchLikedContents = async () => {
  isLoading.value = true;
  try {
    const response = await axios.get<PagedResult<ContentDto>>("/contentapi/me/liked-contents");
    items.value = await Promise.all(
      (response.data.items || []).map(async (post) => ({
        ...(await buildPostCard(post, { maxLength: 50, failedText: "無法預覽內容" })),
        show: false,
      })),
    );
  } catch (error) {
    console.error("取得點讚列表失敗:", error);
  } finally {
    isLoading.value = false;
  }
};

onMounted(() => {
  fetchLikedContents();
});
</script>

<template>
  <v-container class="pa-0 px-4" max-width="900">
    <div class="mt-4 mb-4 px-4">
      <h3 class="text-h6 font-weight-bold text-grey-darken-3">點讚內容</h3>
    </div>
    <v-row v-if="isLoading">
      <v-col cols="12" class="text-center py-10">
        <v-progress-circular
          indeterminate
          color="primary"
        ></v-progress-circular>
      </v-col>
    </v-row>

    <v-row v-else-if="items.length === 0">
      <v-col cols="12" class="text-center text-grey py-10">
        您還沒有對任何文章按讚
      </v-col>
    </v-row>

    <v-row v-else>
      <v-col v-for="item in items" :key="item.id" cols="12">
        <v-card class="mb-3 rounded-lg" border flat elevation="0">
          <div class="d-flex flex-column flex-sm-row">
            <v-img
              :src="item.img"
              width="100%"
              max-width="200"
              height="140"
              cover
              class="flex-shrink-0 d-none d-sm-block rounded-s-lg"
              @error="item.img = DEFAULT_POST_IMAGE"
            >
            </v-img>

            <v-img
              :src="item.img"
              height="180"
              cover
              class="d-sm-none rounded-t-lg"
              @error="item.img = DEFAULT_POST_IMAGE"
            >
            </v-img>

            <div class="flex-grow-1 d-flex flex-column">
              <v-card-item>
                <v-card-title class="text-body-1 font-weight-bold pt-0">
                  {{ item.title }}
                </v-card-title>
                <v-card-subtitle class="text-body-2 mt-1">
                  {{ item.content }}
                </v-card-subtitle>
              </v-card-item>

              <v-spacer></v-spacer>

              <v-card-actions class="px-4 pb-3">
                <v-btn
                  color="primary"
                  variant="text"
                  size="small"
                  @click="item.show = !item.show"
                >
                  {{ item.show ? "收起詳情" : "閱讀更多" }}
                </v-btn>
                <v-spacer></v-spacer>
                <v-btn
                  :icon="item.show ? 'mdi-chevron-up' : 'mdi-chevron-down'"
                  variant="text"
                  color="grey"
                  density="comfortable"
                  @click="item.show = !item.show"
                ></v-btn>
              </v-card-actions>
            </div>
          </div>

          <v-expand-transition>
            <div v-show="item.show" class="bg-grey-lighten-5">
              <v-divider></v-divider>
              <v-card-text class="text-body-2 text-grey-darken-2 pa-6">
                {{ item.details }}
              </v-card-text>
            </div>
          </v-expand-transition>
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>
