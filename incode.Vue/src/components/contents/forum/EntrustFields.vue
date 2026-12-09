<script setup lang="ts">
// 發文時一起建立委託任務的欄位（賞金在送出時從發文者的點數預扣）
import {
  ENTRUST_CATEGORY_MAX_LENGTH,
  ENTRUST_DETAIL_MAX_LENGTH,
  ENTRUST_TITLE_MAX_LENGTH,
  todayDateString,
  type EntrustForm,
} from "@/utils/forumCompose";

const model = defineModel<EntrustForm>({ required: true });
defineProps<{ disabled?: boolean }>();

const minDate = todayDateString();
</script>

<template>
  <div class="entrust-fields">
    <p class="entrust-fields__hint mb-3">
      送出時會從你的點數預扣賞金；由你從回覆中選出最佳解答後發給對方。還沒有其他會員回覆前，可以到「我的任務」取消委託並退回點數。
    </p>
    <div class="row g-3">
      <div class="col-md-8">
        <v-text-field
          v-model="model.title"
          label="委託標題"
          :counter="ENTRUST_TITLE_MAX_LENGTH"
          :maxlength="ENTRUST_TITLE_MAX_LENGTH"
          :disabled="disabled"
          variant="outlined"
          density="comfortable"
          hide-details="auto"
        />
      </div>
      <div class="col-md-4">
        <v-text-field
          v-model="model.category"
          label="委託類別"
          placeholder="例如：程式、翻譯"
          :maxlength="ENTRUST_CATEGORY_MAX_LENGTH"
          :disabled="disabled"
          variant="outlined"
          density="comfortable"
          hide-details="auto"
        />
      </div>
      <div class="col-md-6">
        <v-text-field
          v-model="model.rewardPoints"
          label="賞金（點）"
          type="number"
          min="1"
          step="1"
          inputmode="numeric"
          :disabled="disabled"
          variant="outlined"
          density="comfortable"
          hide-details="auto"
        />
      </div>
      <div class="col-md-6">
        <v-text-field
          v-model="model.deadline"
          label="截止日期（選填）"
          type="date"
          :min="minDate"
          :disabled="disabled"
          variant="outlined"
          density="comfortable"
          hide-details="auto"
          persistent-placeholder
        />
      </div>
      <div class="col-12">
        <v-textarea
          v-model="model.detail"
          label="委託說明"
          :counter="ENTRUST_DETAIL_MAX_LENGTH"
          :maxlength="ENTRUST_DETAIL_MAX_LENGTH"
          :disabled="disabled"
          rows="3"
          auto-grow
          variant="outlined"
          density="comfortable"
          hide-details="auto"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.entrust-fields__hint {
  font-size: 0.875rem;
  color: rgba(var(--incode-dark-rgb), 0.7);
}
</style>
