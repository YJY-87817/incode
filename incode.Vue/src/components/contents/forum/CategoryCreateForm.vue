<script setup lang="ts">
// 編輯器中「找不到分類」時新增分類（會員可新增；名稱 2～50 字、說明 200 字，與後端相同）
import { computed, ref } from "vue";
import { useTopicListStore } from "@/stores/contents/topicListStore";
import { apiErrorMessage } from "@/utils/apiError";
import {
  CATEGORY_DESCRIPTION_MAX_LENGTH,
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_NAME_MIN_LENGTH,
} from "@/utils/forumCompose";

const emit = defineEmits<{ created: [id: number]; cancel: [] }>();

const store = useTopicListStore();
const name = ref("");
const description = ref("");
const parentId = ref<number | null>(null);
const submitting = ref(false);
const error = ref<string | null>(null);

// 只能掛在第一層分類底下（與舊版相同的兩層結構）
const parentOptions = computed(() =>
  store.categories
    .filter((c) => c.parentCategoryId === null)
    .map((c) => ({ value: c.id, title: c.name }))
    .sort((a, b) => a.title.localeCompare(b.title, "zh-Hant")),
);

const submit = async () => {
  const trimmed = name.value.trim();
  if (trimmed.length < CATEGORY_NAME_MIN_LENGTH || trimmed.length > CATEGORY_NAME_MAX_LENGTH) {
    error.value = `分類名稱需為 ${CATEGORY_NAME_MIN_LENGTH}～${CATEGORY_NAME_MAX_LENGTH} 字`;
    return;
  }
  submitting.value = true;
  error.value = null;
  try {
    const created = await store.createCategory({
      name: trimmed,
      description: description.value.trim() || null,
      parentCategoryId: parentId.value,
    });
    emit("created", created.id);
  } catch (err) {
    error.value = apiErrorMessage(err, "新增分類失敗，請稍後再試");
  } finally {
    submitting.value = false;
  }
};
</script>

<template>
  <v-card variant="tonal" color="accent" class="pa-3">
    <div class="text-subtitle-2 mb-3">新增分類</div>
    <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-3">{{ error }}</v-alert>
    <div class="row g-2">
      <div class="col-md-6">
        <v-text-field
          v-model="name"
          label="分類名稱"
          :maxlength="CATEGORY_NAME_MAX_LENGTH"
          variant="outlined"
          density="compact"
          hide-details="auto"
          bg-color="surface"
        />
      </div>
      <div class="col-md-6">
        <v-select
          v-model="parentId"
          :items="parentOptions"
          label="上層分類（選填）"
          clearable
          variant="outlined"
          density="compact"
          hide-details="auto"
          bg-color="surface"
        />
      </div>
      <div class="col-12">
        <v-text-field
          v-model="description"
          label="說明（選填）"
          :maxlength="CATEGORY_DESCRIPTION_MAX_LENGTH"
          variant="outlined"
          density="compact"
          hide-details="auto"
          bg-color="surface"
        />
      </div>
    </div>
    <div class="d-flex justify-content-end gap-2 mt-3">
      <v-btn variant="text" :disabled="submitting" @click="emit('cancel')">取消</v-btn>
      <v-btn color="primary" :loading="submitting" @click="submit">新增</v-btn>
    </div>
  </v-card>
</template>
