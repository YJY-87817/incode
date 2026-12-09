<script setup lang="ts">
// 打賞：從自己的點數轉給內容的作者（後端檢查餘額、不能打賞自己）。錯誤顯示在對話框內
import { computed, ref, watch } from "vue";
import contentApi from "@/api/contentApi";
import { apiErrorMessage } from "@/utils/apiError";
import type { ThreadPost } from "@/types/contents";

const props = defineProps<{ post: ThreadPost | null }>();
const open = defineModel<boolean>({ required: true });
const emit = defineEmits<{ tipped: [amount: number] }>();

const PRESETS = [10, 50, 100];
// 取消選取預設金額時 v-chip-group 會設成 undefined
const amount = ref<string | undefined>("10");
const sending = ref(false);
const error = ref<string | null>(null);

watch(open, (value) => {
  if (value) {
    amount.value = "10";
    error.value = null;
  }
});

const amountText = computed(() => String(amount.value ?? "").trim());
const amountValue = computed(() => (/^\d+$/.test(amountText.value) ? Number(amountText.value) : NaN));
const valid = computed(() => Number.isInteger(amountValue.value) && amountValue.value >= 1 && amountValue.value <= 2147483647);

const send = async () => {
  if (!props.post || !valid.value || sending.value) return;
  sending.value = true;
  error.value = null;
  try {
    await contentApi.tip(props.post.contentId, amountValue.value);
    open.value = false;
    emit("tipped", amountValue.value);
  } catch (err) {
    error.value = apiErrorMessage(err, "打賞失敗，請稍後再試");
  } finally {
    sending.value = false;
  }
};
</script>

<template>
  <v-dialog v-model="open" max-width="420" :persistent="sending">
    <v-card>
      <v-card-title class="pt-4">打賞給 {{ post?.username }}</v-card-title>
      <v-card-text>
        <p class="tip-dialog__hint mb-3">點數會從你的帳戶轉給作者，送出後無法取消。</p>
        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-3" role="alert">{{ error }}</v-alert>
        <v-chip-group v-model="amount" selected-class="text-primary" class="mb-2">
          <v-chip v-for="preset in PRESETS" :key="preset" :value="String(preset)" variant="outlined">{{ preset }} 點</v-chip>
        </v-chip-group>
        <v-text-field
          v-model="amount"
          label="點數"
          type="number"
          min="1"
          step="1"
          inputmode="numeric"
          variant="outlined"
          density="comfortable"
          :error-messages="amountText && !valid ? '請輸入大於 0 的整數' : undefined"
        />
      </v-card-text>
      <v-card-actions class="px-4 pb-4">
        <v-spacer />
        <v-btn variant="text" :disabled="sending" @click="open = false">取消</v-btn>
        <v-btn color="primary" variant="flat" :loading="sending" :disabled="!valid" @click="send">打賞</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.tip-dialog__hint {
  font-size: 0.875rem;
  color: rgba(var(--incode-dark-rgb), 0.7);
}
</style>
