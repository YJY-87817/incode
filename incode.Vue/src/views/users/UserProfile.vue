<script setup lang="ts">
  import { ref, computed, watch, nextTick } from "vue";
  import { useRoute, useRouter } from "vue-router";
  import { useUserStore } from "@/stores/users/user";
  import { useAuthStore } from "@/stores/users/auth";
  import { storeToRefs } from "pinia";
  import Swal from "sweetalert2";
  import DefaultNavbar from "@/components/layout/NavbarDefault.vue";
  import DefaultFooter from "@/components/layout/FooterCentered.vue";
  import FollowListDialog from "@/components/users/FollowListDialog.vue";
  import UserProfileCard from "@/components/users/UserProfileCard.vue";
  import { buildPostCard, type PostCard } from "@/utils/postPreview";
  import contentApi from "@/api/contentApi";
  import contentInteractionApi from "@/api/contentInteractionApi";
  import { useForumStore } from "@/stores/forumStore";
  import { useLoginGuardAlert } from "@/composables/useLoginGuardAlert";
  import apiClient from "@/api/request";
  import { toAbsoluteUrl } from "@/utils/contentBody";
  import { apiErrorMessage } from "@/utils/apiError";
  import type { FollowTab } from "@/types/users";
  import type { ContentDto, MemberInteractionCategoryId } from "@/types/contents";

  const authStore = useAuthStore();
  const userStore = useUserStore();
  const route = useRoute();
  const router = useRouter();

  const { userProfile, displayAvatar, isFollowingCurrentUser, isLoading } = storeToRefs(userStore);

  const showFollowDialog = ref(false);
  const followDialogTab = ref<FollowTab>("following");
  // 文章卡片 + 卡片按鈕需要的資料（編輯：內文路徑與分類；收藏：登入者目前是否已收藏）
  interface ProfilePostCard extends PostCard {
    body: string | null;
    categoryId: number | null;
    bookmarked: boolean;
  }
  const postsItems = ref<ProfilePostCard[]>([]);
  const isPostsLoading = ref(false);

  // --- 判斷權限與按鈕狀態 ---
  const isSelf = computed(() => {
    return String(authStore.user?.id) === String(userProfile.value?.id);
  });
  const buttonLabel = computed(() => {
    if (isLoading.value) return "載入中...";
    return isSelf.value ? "返回會員中心" : (isFollowingCurrentUser.value ? "已追蹤" : "追蹤");
  });

  // --- 互動邏輯 ---
  // 名單由 FollowListDialog 打開時載入
  const openFollowDialog = (tab: FollowTab) => {
    if (!userProfile.value?.id) return;
    followDialogTab.value = tab;
    showFollowDialog.value = true;
  };

  const handleCardAction = async () => {
    if (isSelf.value) {
      router.push({ name: "UserIndex" });
    } else {
      // 執行追蹤/取消追蹤
      const targetId = userProfile.value.id;
      if (!targetId) return;
      try {
        isFollowingCurrentUser.value
          ? await userStore.unfollowUser(targetId)
          : await userStore.followUser(targetId);

        Swal.fire({
          title: isFollowingCurrentUser.value ? "追蹤成功" : "已取消追蹤",
          icon: "success",
          timer: 1500,
          showConfirmButton: false,
        });
      } catch {
        Swal.fire({ icon: "error", title: "操作失敗", text: "請稍後再試" });
      }
    }
  };

  // --- 文章列表邏輯 ---
  const POSTS_PAGE_SIZE = 12;
  const postsPage = ref(0);
  const postsTotalPages = ref(0);
  const isLoadingMorePosts = ref(false);
  const hasMorePosts = computed(() => postsPage.value < postsTotalPages.value);
  // 換人時遞增，較慢的舊回應不會蓋掉新的
  let postsRequestSeq = 0;

  const toProfileCard = async (post: ContentDto): Promise<ProfilePostCard> => ({
    ...(await buildPostCard(post)),
    body: post.body,
    categoryId: post.categoryId,
    bookmarked: post.myInteractions?.bookmark ?? false,
  });

  // 第 1 頁重新載入；之後每次多載入一頁（每篇要下載內文取圖與摘要，所以不一次全抓）
  const fetchUserPosts = async (userId: number, page = 1) => {
    const seq = page === 1 ? ++postsRequestSeq : postsRequestSeq;
    if (page === 1) {
      isPostsLoading.value = true;
      postsItems.value = [];
    } else {
      isLoadingMorePosts.value = true;
    }
    try {
      const data = await contentApi.getUserPosts(userId, { page, pageSize: POSTS_PAGE_SIZE });
      const cards = await Promise.all(data.items.map(toProfileCard));
      if (seq !== postsRequestSeq) return;
      postsItems.value = page === 1 ? cards : [...postsItems.value, ...cards];
      postsPage.value = page;
      postsTotalPages.value = data.totalPages;
    } catch (error) {
      console.error("列表取得失敗:", error);
    } finally {
      if (seq === postsRequestSeq) {
        isPostsLoading.value = false;
        isLoadingMorePosts.value = false;
      }
    }
  };

  const loadMorePosts = () => {
    if (!userProfile.value.id || isLoadingMorePosts.value || !hasMorePosts.value) return;
    fetchUserPosts(userProfile.value.id, postsPage.value + 1);
  };

  // --- 卡片按鈕 ---
  const BOOKMARK_CATEGORY_ID: MemberInteractionCategoryId = 3; // 互動分類：收藏
  const { isLoggedIn, showLoginRequiredAlert } = useLoginGuardAlert();
  const busyPostId = ref<number | null>(null);

  const toast = (title: string, icon: "success" | "info" = "success") =>
    Swal.fire({ title, icon, timer: 1500, showConfirmButton: false });

  // 內文：body 是內文檔路徑時下載（失敗回傳 null，與「內文是空的」區分）
  const loadBodyHtml = async (body: string | null): Promise<string | null> => {
    if (!body || !body.toLowerCase().endsWith(".html")) return body || "";
    try {
      return await apiClient.get<string>(toAbsoluteUrl(body), { responseType: "text" });
    } catch (error) {
      console.error("讀取內文失敗:", error);
      return null;
    }
  };

  // 自己的文章：在論壇開啟編輯視窗（內文存成檔案，先下載 HTML 再交給論壇的編輯模式）
  const editPost = async (item: ProfilePostCard) => {
    if (busyPostId.value) return;
    busyPostId.value = item.id;
    try {
      const html = await loadBodyHtml(item.body);
      if (html === null) {
        Swal.fire({ icon: "error", title: "無法讀取文章內容", text: "請稍後再試" });
        return;
      }
      const forumStore = useForumStore();
      // 論壇的編輯視窗（NewTopicModal）在「打開」這個變化發生時才同步分類等欄位，
      // 所以要等論壇頁掛載後才開啟編輯模式（先關閉，避免 persist 留下開啟狀態）
      forumStore.toggleNewTopicModal(false);
      await router.push(`/forum/${item.id}`);
      await nextTick();
      forumStore.openEditMode(item.id, {
        title: item.title,
        contentHtml: html,
        categoryId: item.categoryId,
        type: 1,
      });
    } finally {
      busyPostId.value = null;
    }
  };

  const deletePost = async (item: ProfilePostCard) => {
    if (busyPostId.value) return;
    const result = await Swal.fire({
      icon: "warning",
      title: "確定要刪除這篇文章嗎？",
      text: item.title,
      showCancelButton: true,
      confirmButtonText: "刪除",
      cancelButtonText: "取消",
      confirmButtonColor: "var(--incode-dark)",
      reverseButtons: true,
    });
    if (!result.isConfirmed) return;

    busyPostId.value = item.id;
    try {
      await contentApi.deleteContent(item.id);
      postsItems.value = postsItems.value.filter((post) => post.id !== item.id);
      if (userProfile.value.articleCount > 0) userProfile.value.articleCount--;
      toast("文章已刪除");
      await refillAfterDelete();
    } catch (error) {
      Swal.fire({ icon: "error", title: "刪除失敗", text: apiErrorMessage(error) });
    } finally {
      busyPostId.value = null;
    }
  };

  // 列表以頁碼分頁：刪除一篇後，後面的文章都往前移一格，直接載入下一頁會漏掉移到這一頁尾端的文章。
  // 重新讀取目前最後一頁，補上還沒顯示的文章（頁數也以最新的總頁數為準）
  const refillAfterDelete = async () => {
    const userId = userProfile.value.id;
    if (!userId || postsPage.value < 1) return;
    const seq = postsRequestSeq;
    try {
      const data = await contentApi.getUserPosts(userId, { page: postsPage.value, pageSize: POSTS_PAGE_SIZE });
      const shown = new Set(postsItems.value.map((post) => post.id));
      const missing = data.items.filter((post) => !shown.has(post.contentId));
      const cards = await Promise.all(missing.map(toProfileCard));
      if (seq !== postsRequestSeq) return;
      postsItems.value = [...postsItems.value, ...cards];
      postsTotalPages.value = data.totalPages;
    } catch (error) {
      console.error("重新載入文章失敗:", error);
    }
  };

  // 別人的文章：收藏 / 取消收藏（同一個 API 再送一次就是取消）
  const toggleBookmark = async (item: ProfilePostCard) => {
    if (!isLoggedIn()) {
      await showLoginRequiredAlert("登入後才能收藏文章");
      return;
    }
    if (busyPostId.value) return;
    busyPostId.value = item.id;
    try {
      const res = await contentInteractionApi.postInteraction({
        interactionCategoryId: BOOKMARK_CATEGORY_ID,
        contentId: item.id,
      });
      item.bookmarked = !res.isRemoved;
      toast(item.bookmarked ? "已加入收藏" : "已取消收藏");
    } catch (error) {
      Swal.fire({ icon: "error", title: "收藏失敗", text: apiErrorMessage(error) });
    } finally {
      busyPostId.value = null;
    }
  };

  // 分享：支援系統分享（手機）就用系統分享，否則複製連結
  const sharePost = async (item: ProfilePostCard) => {
    const url = new URL(router.resolve(`/forum/${item.id}`).href, window.location.origin).href;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: item.title, url });
        return;
      } catch (error) {
        // 使用者取消分享；其他錯誤（權限政策等）改為複製連結
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast("已複製文章連結");
    } catch {
      // 無法存取剪貼簿（非 HTTPS 等）時直接顯示連結
      Swal.fire({ icon: "info", title: "文章連結", text: url });
    }
  };

  // --- 初始化載入資料 ---
  const loadData = async () => {
    isPostsLoading.value = true;
    const username = route.params.username;
    await userStore.fetchUserProfile(Array.isArray(username) ? username[0] : username);
    if (authStore.user?.id) await userStore.fetchMyFollowingList();
    if (userProfile.value.id) await fetchUserPosts(userProfile.value.id);
  };

  // 監聽路由變化
  watch(() => route.params.username, loadData, { immediate: true });

</script>

<template>
  <DefaultNavbar light />
  <div class="container mt-6">
    <v-row>
      <v-col cols="12">
        <UserProfileCard :profile="userProfile" :avatar-url="displayAvatar" :loading="isLoading"
          :action-label="buttonLabel" :show-contact-info="false" @click-action="handleCardAction"
          @click-stat="openFollowDialog" />
      </v-col>
    </v-row>

    <div class="mt-6 mb-6">
      <div class="d-flex justify-space-between align-end mb-4 px-2">
        <div>
          <h2 class="text-h5 font-weight-bold text-grey-darken-3">
            {{ userStore.userProfile.username }} 的討論區
          </h2>
          <p class="text-caption text-grey">最新發佈的文章與動態</p>
        </div>
      </div>

      <v-row>
        <v-col v-if="isPostsLoading" cols="12" class="text-center my-8">
          <v-progress-circular indeterminate color="primary"></v-progress-circular>
        </v-col>

        <v-col v-else-if="postsItems.length === 0" cols="12" class="text-center text-grey my-8">
          此使用者尚未發佈文章
        </v-col>

        <v-col v-else v-for="item in postsItems" :key="item.id" cols="12" sm="6" md="4">
          <v-card class="h-100 d-flex flex-column rounded-lg" border flat hover elevation="0">
            <v-img :src="item.img" height="200" cover class="rounded-t-lg align-end"
              gradient="to bottom, rgba(0,0,0,0) 60%, rgba(0,0,0,0.6) 100%">
              <v-card-title class="text-white text-subtitle-1 font-weight-bold px-4 pb-2">
                {{ item.title }}
              </v-card-title>
            </v-img>

            <v-card-item class="pt-3 pb-2 flex-grow-1">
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

            <v-card-actions class="px-4 pb-4 pt-0">
              <router-link :to="`/forum/${item.id}`">
                <v-btn variant="text" color="grey-darken-1" class="px-0" size="small">繼續閱讀</v-btn>
              </router-link>
              <v-spacer></v-spacer>
              <template v-if="isSelf">
                <v-btn icon="mdi-pencil-outline" size="small" variant="text" color="grey" title="編輯文章"
                  aria-label="編輯文章" :loading="busyPostId === item.id" @click="editPost(item)"></v-btn>
                <v-btn icon="mdi-delete-outline" size="small" variant="text" color="grey" title="刪除文章"
                  aria-label="刪除文章" :disabled="busyPostId === item.id" @click="deletePost(item)"></v-btn>
              </template>
              <template v-else>
                <v-btn :icon="item.bookmarked ? 'mdi-bookmark' : 'mdi-bookmark-outline'" size="small" variant="text"
                  :color="item.bookmarked ? 'primary' : 'grey'" :title="item.bookmarked ? '取消收藏' : '收藏文章'"
                  :aria-label="item.bookmarked ? '取消收藏' : '收藏文章'" :aria-pressed="item.bookmarked"
                  :loading="busyPostId === item.id" @click="toggleBookmark(item)"></v-btn>
                <v-btn icon="mdi-share-variant-outline" size="small" variant="text" color="grey" title="分享文章"
                  aria-label="分享文章" @click="sharePost(item)"></v-btn>
              </template>
            </v-card-actions>
          </v-card>
        </v-col>
      </v-row>

      <div v-if="hasMorePosts && !isPostsLoading" class="text-center mt-6">
        <v-btn variant="outlined" color="brand-dark" rounded="pill" :loading="isLoadingMorePosts" @click="loadMorePosts">
          載入更多文章
        </v-btn>
      </div>
    </div>
  </div>

  <FollowListDialog v-if="userProfile.id" v-model="showFollowDialog" :user-id="userProfile.id"
    :initial-tab="followDialogTab" />
  <DefaultFooter />
</template>

<style scoped>
  .cursor-pointer {
    cursor: pointer;
  }

  .hover-opacity:hover {
    opacity: 0.7;
    transition: opacity 0.2s;
  }

  .text-truncate-2 {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
</style>