<script setup lang="ts">
// 新版論壇編輯器：發新主題（可同時建立委託）、回覆主題（回文）與編輯自己的主題 / 回文 / 留言。
// 草稿每種內容一份（新主題一份、每個主題的回文一份、每篇文章的編輯各一份），輸入時自動存在 localStorage，下次開啟自動還原；
// 送出成功或按「捨棄草稿」時刪除。錯誤訊息顯示在對話框內（SweetAlert 會被 v-dialog 的遮罩蓋住）
import { computed, nextTick, ref, watch } from "vue";
import { useDisplay } from "vuetify";
import apiClient from "@/api/request";
import contentApi from "@/api/contentApi";
import { TiptapEditor } from "@/components/contents/lazyTiptapEditor";
import EntrustFields from "@/components/contents/forum/EntrustFields.vue";
import CategoryCreateForm from "@/components/contents/forum/CategoryCreateForm.vue";
import { useTopicListStore } from "@/stores/contents/topicListStore";
import { useAuthStore } from "@/stores/users/auth";
import { useDraftAutosave } from "@/composables/useDraftAutosave";
import { loadDraft, type DraftTarget } from "@/utils/forumDraft";
import { buildCategoryTree } from "@/utils/forumCategories";
import { apiErrorMessage } from "@/utils/apiError";
import { toAbsoluteUrl } from "@/utils/contentBody";
import { buildReplyTitle } from "@/utils/forumThread";
import {
  TITLE_MAX_LENGTH,
  buildEntrustPayload,
  composeHasInput,
  emptyComposeForm,
  normalizeComposeForm,
  validateCompose,
  type ComposeForm,
} from "@/utils/forumCompose";

/**
 * post：發新主題（categoryId 為預先選好的分類）；reply：回覆主題（回文，不需要標題）；
 * edit：編輯自己的內容（body 為內文檔路徑或 HTML；version 為文章的更新時間，用來判斷草稿之後文章是否被修改過；
 *   hideTitle 時不顯示標題、送出原本的標題，用於回文與留言）
 */
export type ComposeTarget =
  | { mode: "post"; categoryId: number | null }
  | { mode: "reply"; topicId: number; topicTitle: string }
  | { mode: "edit"; contentId: number; title: string; body: string | null; version: string | null; hideTitle?: boolean };

const props = defineProps<{ target: ComposeTarget | null }>();
const open = defineModel<boolean>({ required: true });
const emit = defineEmits<{ saved: [contentId: number, mode: ComposeTarget["mode"]] }>();

const POST_TYPE = 1;
const REPLY_TYPE = 2;

const { smAndDown } = useDisplay();
const authStore = useAuthStore();
const topicStore = useTopicListStore();

const form = ref<ComposeForm>(emptyComposeForm());
/** 編輯時的原文（草稿與原文相同時不保留） */
const original = ref<{ title: string; body: string } | null>(null);
const loading = ref(false);
const loadError = ref<string | null>(null);
const submitting = ref(false);
const error = ref<string | null>(null);
const restoredAt = ref<string | null>(null);
/** 編輯的草稿保存之後，文章又被修改過（例如在另一台裝置）：儲存草稿會蓋掉那些修改 */
const staleDraft = ref(false);
const confirmingDiscard = ref(false);
const showCategoryCreate = ref(false);
const snackbar = ref<string | null>(null);

const mode = computed(() => props.target?.mode ?? "post");
const isEdit = computed(() => mode.value === "edit");
const isPost = computed(() => mode.value === "post");
const showTitle = computed(() => {
  const target = props.target;
  return target?.mode === "post" || (target?.mode === "edit" && !target.hideTitle);
});
const dialogTitle = computed(() => {
  const target = props.target;
  if (target?.mode === "reply") return `回覆：${target.topicTitle}`;
  return target?.mode === "edit" ? "編輯" : "發佈新主題";
});
const userId = computed(() => authStore.user?.id ?? null);
const draftTarget = computed<DraftTarget | null>(() => {
  const target = props.target;
  if (!target) return null;
  if (target.mode === "post") return { kind: "topic" };
  if (target.mode === "reply") return { kind: "reply", contentId: target.topicId };
  return { kind: "edit", contentId: target.contentId };
});

const isReady = computed(() => open.value && !loading.value && !loadError.value);
const autosaveEnabled = ref(false);

const shouldKeep = (value: ComposeForm) =>
  isEdit.value
    ? !!original.value && (value.title !== original.value.title || value.body !== original.value.body)
    : composeHasInput(value);

/** 存進草稿的資料：編輯時另外記下草稿是以哪一版文章（更新時間）為基礎 */
type DraftData = ComposeForm & { baseVersion?: string | null };
const draftData = computed<DraftData>(() => {
  const target = props.target;
  return target?.mode === "edit" ? { ...form.value, baseVersion: target.version } : form.value;
});

const autosave = useDraftAutosave<DraftData>({
  userId,
  target: draftTarget,
  data: draftData,
  shouldKeep,
  enabled: autosaveEnabled,
});

const categoryItems = computed(() =>
  buildCategoryTree(topicStore.categories).flatMap((root) => [
    { value: root.id, title: root.name },
    ...root.children.map((child) => ({ value: child.id, title: `${root.name} › ${child.name}` })),
  ]),
);

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });

const autosaveText = computed(() => {
  if (autosave.status.value === "quota-exceeded") return "草稿太大，無法自動儲存（可能內嵌了圖片）";
  if (autosave.status.value === "unavailable") return "瀏覽器不允許儲存草稿";
  if (autosave.savedAt.value) return `草稿已自動儲存 ${formatTime(autosave.savedAt.value)}`;
  return "";
});

/** 下載要編輯的內文；body 是內文檔路徑（/contents/xxx.html）時下載，其他（HTML、舊的純文字留言）直接使用。失敗回傳 null */
const loadBodyHtml = async (body: string | null): Promise<string | null> => {
  if (!body) return "";
  if (!/^\/contents\/[^<>]+\.html?$/i.test(body.trim())) return body;
  try {
    return await apiClient.get<string>(toAbsoluteUrl(body), { responseType: "text" });
  } catch (err) {
    console.error("讀取內文失敗:", err);
    return null;
  }
};

const initialize = async () => {
  const target = props.target;
  autosaveEnabled.value = false;
  error.value = null;
  loadError.value = null;
  restoredAt.value = null;
  staleDraft.value = false;
  confirmingDiscard.value = false;
  showCategoryCreate.value = false;
  original.value = null;
  if (!target || !userId.value || !draftTarget.value) return;

  const draft = loadDraft<Partial<DraftData>>(userId.value, draftTarget.value);

  if (target.mode === "post") {
    if (!topicStore.categories.length) topicStore.fetchCategories();
    if (draft) {
      form.value = normalizeComposeForm(draft.data);
      if (!form.value.categoryId) form.value.categoryId = target.categoryId;
      restoredAt.value = draft.savedAt;
    } else {
      form.value = emptyComposeForm(target.categoryId);
    }
  } else if (target.mode === "reply") {
    form.value = draft ? { ...emptyComposeForm(), body: normalizeComposeForm(draft.data).body } : emptyComposeForm();
    if (draft) restoredAt.value = draft.savedAt;
  } else {
    loading.value = true;
    form.value = emptyComposeForm();
    const html = await loadBodyHtml(target.body);
    loading.value = false;
    // 載入期間對話框被關閉或換了對象時放棄
    if (!open.value || props.target !== target) return;
    if (html === null) {
      loadError.value = "無法讀取文章內容，請稍後再試";
      return;
    }
    original.value = { title: target.title, body: html };
    if (draft) {
      const restored = normalizeComposeForm(draft.data);
      form.value = { ...emptyComposeForm(), title: restored.title, body: restored.body };
      restoredAt.value = draft.savedAt;
      staleDraft.value = (draft.data.baseVersion ?? null) !== target.version;
    } else {
      form.value = { ...emptyComposeForm(), title: target.title, body: html };
    }
  }
  // 等表單變更的 watcher 先執行完再開始自動儲存（還原草稿本身不算修改）
  await nextTick();
  if (open.value && props.target === target) autosaveEnabled.value = true;
};

watch(open, (value) => {
  if (value) {
    initialize();
  } else {
    // 關閉時立即儲存草稿並告知（已送出的不會再儲存）
    const kept = autosaveEnabled.value && shouldKeep(form.value);
    autosave.flush();
    autosaveEnabled.value = false;
    if (kept && autosave.status.value === "saved") snackbar.value = "草稿已保存，下次開啟會自動還原";
  }
});

// 編輯中登出或換了帳號（例如在另一個分頁登出）：不再存草稿，也不顯示「已儲存」；輸入的內容留在畫面上讓使用者自行複製
watch(userId, (id) => {
  if (!open.value) return;
  autosaveEnabled.value = false;
  autosave.reset();
  restoredAt.value = null;
  error.value = id
    ? "登入的帳號已變更，內容不會再自動儲存，送出時會以目前的帳號發佈"
    : "你已登出，內容不會再自動儲存，請重新登入後再送出";
});

const discardDraft = () => {
  if (!confirmingDiscard.value) {
    confirmingDiscard.value = true;
    setTimeout(() => (confirmingDiscard.value = false), 4000);
    return;
  }
  confirmingDiscard.value = false;
  autosaveEnabled.value = false;
  autosave.discard();
  restoredAt.value = null;
  staleDraft.value = false;
  const target = props.target;
  form.value =
    target?.mode === "edit" && original.value
      ? { ...emptyComposeForm(), title: original.value.title, body: original.value.body }
      : emptyComposeForm(target?.mode === "post" ? target.categoryId : null);
  nextTick(() => (autosaveEnabled.value = true));
};

// 還原的草稿或預先帶入的分類已不存在（被刪除 / 停用，前台清單不列出）時清除，改由使用者重新選擇
watch(
  () => [topicStore.categoriesLoaded, topicStore.categories, form.value.categoryId] as const,
  ([loaded, categories, categoryId]) => {
    if (isPost.value && loaded && categoryId && !categories.some((c) => c.id === categoryId)) {
      form.value.categoryId = null;
    }
  },
);

const hasDraft = computed(() => !!restoredAt.value || !!autosave.savedAt.value);

const onCategoryCreated = (id: number) => {
  form.value.categoryId = id;
  showCategoryCreate.value = false;
};

const submit = async () => {
  const target = props.target;
  if (!target || submitting.value || !isReady.value) return;
  error.value = validateCompose(form.value, target.mode, new Date(), { requireTitle: showTitle.value });
  if (error.value) return;

  submitting.value = true;
  const title = form.value.title.trim();
  try {
    let contentId: number;
    if (target.mode === "edit") {
      await contentApi.updateContent(target.contentId, {
        title: target.hideTitle ? target.title : title,
        body: form.value.body,
      });
      contentId = target.contentId;
    } else if (target.mode === "reply") {
      const created = await contentApi.createContent({
        parentContentId: target.topicId,
        title: buildReplyTitle(target.topicTitle),
        body: form.value.body,
        type: REPLY_TYPE,
      });
      contentId = created.contentId;
    } else if (form.value.entrustEnabled) {
      const res = await contentApi.createContentWithEntrustMission({
        categoryId: form.value.categoryId,
        title,
        body: form.value.body,
        type: POST_TYPE,
        entrustMission: buildEntrustPayload(form.value.entrust),
      });
      contentId = res.data?.content.contentId ?? 0;
    } else {
      const created = await contentApi.createContent({
        categoryId: form.value.categoryId,
        title,
        body: form.value.body,
        type: POST_TYPE,
      });
      contentId = created.contentId;
    }
    // 已送出：刪除草稿，關閉時不再儲存
    autosaveEnabled.value = false;
    autosave.discard();
    open.value = false;
    emit("saved", contentId, target.mode);
  } catch (err) {
    error.value = apiErrorMessage(err, target.mode === "edit" ? "更新失敗，請稍後再試" : "發佈失敗，請稍後再試");
  } finally {
    submitting.value = false;
  }
};
</script>

<template>
  <v-dialog v-model="open" :fullscreen="smAndDown" max-width="880" scrollable :persistent="submitting">
    <v-card class="compose-dialog">
      <v-card-title class="d-flex align-center justify-space-between py-3">
        <span class="compose-dialog__title text-truncate">{{ dialogTitle }}</span>
        <v-btn icon="mdi-close" variant="text" aria-label="關閉" :disabled="submitting" @click="open = false" />
      </v-card-title>
      <v-divider />

      <v-card-text class="pt-4">
        <div v-if="loading" class="text-center py-10">
          <v-progress-circular indeterminate color="primary" />
        </div>
        <v-alert v-else-if="loadError" type="error" variant="tonal">{{ loadError }}</v-alert>

        <template v-else>
          <v-alert v-if="restoredAt" :type="staleDraft ? 'warning' : 'info'" variant="tonal" density="compact" class="mb-4">
            {{
              staleDraft
                ? `已還原 ${formatTime(restoredAt)} 的草稿。這篇文章在草稿保存之後已經修改過，儲存會以草稿的內容覆蓋那些修改；要以目前的內容重新編輯請按「捨棄草稿」`
                : `已還原 ${formatTime(restoredAt)} 的草稿`
            }}
          </v-alert>
          <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-4" role="alert">
            {{ error }}
          </v-alert>

          <div v-if="isPost" class="mb-4">
            <div class="d-flex align-start gap-2">
              <v-autocomplete
                v-model="form.categoryId"
                :items="categoryItems"
                label="分類"
                prepend-inner-icon="mdi-folder-outline"
                :loading="!topicStore.categories.length && !topicStore.categoriesError"
                :error-messages="topicStore.categoriesError ?? undefined"
                no-data-text="找不到分類"
                variant="outlined"
                density="comfortable"
                hide-details="auto"
                class="flex-grow-1"
              />
              <v-btn
                variant="text"
                color="primary"
                class="mt-2"
                prepend-icon="mdi-plus"
                @click="showCategoryCreate = !showCategoryCreate"
              >
                新增分類
              </v-btn>
            </div>
            <v-expand-transition>
              <div v-if="showCategoryCreate" class="mt-3">
                <CategoryCreateForm @created="onCategoryCreated" @cancel="showCategoryCreate = false" />
              </div>
            </v-expand-transition>
          </div>

          <v-text-field
            v-if="showTitle"
            v-model="form.title"
            label="標題"
            :counter="TITLE_MAX_LENGTH"
            :maxlength="TITLE_MAX_LENGTH"
            variant="outlined"
            density="comfortable"
            hide-details="auto"
            class="mb-4"
          />

          <div class="compose-dialog__editor mb-4">
            <TiptapEditor v-model="form.body" placeholder="分享你的想法…（可以貼上圖片或 YouTube 連結）" />
          </div>

          <template v-if="isPost">
            <v-switch
              v-model="form.entrustEnabled"
              color="primary"
              inset
              hide-details
              label="同時發佈委託任務（以點數懸賞解答）"
            />
            <v-expand-transition>
              <div v-if="form.entrustEnabled" class="mt-2">
                <EntrustFields v-model="form.entrust" :disabled="submitting" />
              </div>
            </v-expand-transition>
          </template>
        </template>
      </v-card-text>

      <v-divider />
      <v-card-actions class="px-4 py-3 flex-wrap gap-2">
        <span class="compose-dialog__autosave me-auto" aria-live="polite">{{ autosaveText }}</span>
        <v-btn
          v-if="hasDraft && isReady"
          :color="confirmingDiscard ? 'error' : undefined"
          variant="text"
          prepend-icon="mdi-delete-outline"
          :disabled="submitting"
          @click="discardDraft"
        >
          {{ confirmingDiscard ? "確定捨棄？" : "捨棄草稿" }}
        </v-btn>
        <v-btn variant="text" :disabled="submitting" @click="open = false">關閉</v-btn>
        <v-btn color="primary" variant="flat" :loading="submitting" :disabled="!isReady" @click="submit">
          {{ isEdit ? "儲存變更" : isPost ? "發佈" : "送出回覆" }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-snackbar :model-value="!!snackbar" timeout="3000" @update:model-value="snackbar = null">
    {{ snackbar }}
  </v-snackbar>
</template>

<style scoped>
.compose-dialog__title {
  font-weight: 700;
  color: var(--incode-dark);
}

.compose-dialog__autosave {
  font-size: 0.8125rem;
  color: rgba(var(--incode-dark-rgb), 0.6);
}

.compose-dialog__editor {
  border: 1px solid rgba(var(--incode-dark-rgb), 0.2);
  border-radius: 8px;
  overflow: hidden;
}
</style>
