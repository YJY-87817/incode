<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import { storeToRefs } from "pinia";
import { useMissionStore, type MyMission } from "@/stores/point/missionStore";
import {
  formatMissionDate,
  missionDetail,
  missionStartedAt,
  missionStatusColor,
  missionStatusText,
  missionTitle,
} from "@/utils/missionDisplay";

// 會員中心的任務分頁：平台任務的進度與自己發起的委託（與「我的任務」頁同一份資料，領獎 / 取消委託在「我的任務」頁）
const missionStore = useMissionStore();
const { myMissions, loading, error } = storeToRefs(missionStore);

// 搜尋關鍵字
const searchQuery = ref("");

const missionKey = (mission: MyMission) =>
  mission.isEntrust ? `entrust-${mission.entrustMissionId}` : `mission-${mission.missionProgressId}`;

// 搜尋過濾（標題與說明；舊資料可能沒有說明）
const filteredMissions = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  if (!query) return myMissions.value;
  return myMissions.value.filter(
    (mission) =>
      (missionTitle(mission) || "").toLowerCase().includes(query) ||
      (missionDetail(mission) || "").toLowerCase().includes(query),
  );
});

// 這次進入頁面的資料載入完成前顯示轉圈：避免先閃過「目前沒有任務」，
// 也不顯示 store 裡上一次（可能是登出前另一個帳號）的資料
const loaded = ref(false);

onMounted(async () => {
  await missionStore.fetchMyMissions();
  loaded.value = true;
});
</script>

<template>
  <div class="mission-container ma-4">
    <div
      class="d-flex flex-column flex-sm-row justify-space-between align-center mb-4"
    >
      <h3 class="mb-3 mb-sm-0">我的任務</h3>

      <div style="width: 100%; max-width: 300px">
        <v-text-field
          v-model="searchQuery"
          density="comfortable"
          variant="outlined"
          label="搜尋任務"
          placeholder="輸入關鍵字..."
          prepend-inner-icon="mdi-magnify"
          single-line
          hide-details
          rounded="pill"
          color="primary"
          bg-color="white"
        ></v-text-field>
      </div>
    </div>

    <div v-if="loading || !loaded" class="text-center py-8">
      <v-progress-circular indeterminate color="primary"></v-progress-circular>
    </div>

    <v-alert v-else-if="error" type="error" variant="tonal" rounded="lg" class="mb-4">
      {{ error }}
    </v-alert>

    <v-container v-else class="pa-0" fluid>
      <v-row>
        <v-col v-for="item in filteredMissions" :key="missionKey(item)" cols="12" md="6">
          <v-card
            class="mb-2 h-100 d-flex flex-column"
            elevation="0"
            border
            rounded="lg"
            hover
          >
            <v-card-item class="pb-0">
              <div class="d-flex justify-space-between align-start">
                <div
                  class="text-h6 font-weight-bold text-primary text-truncate pr-2"
                >
                  {{ missionTitle(item) }}
                </div>
                <v-chip
                  size="x-small"
                  :color="missionStatusColor(item)"
                  variant="tonal"
                  class="font-weight-bold"
                >
                  {{ missionStatusText(item) }}
                </v-chip>
              </div>

              <div class="text-caption text-grey mt-1 d-flex align-center">
                <v-icon
                  icon="mdi-clock-outline"
                  size="small"
                  start
                  class="mr-1"
                ></v-icon>
                {{ formatMissionDate(missionStartedAt(item)) }}
              </div>
            </v-card-item>

            <v-card-text
              class="pt-3 text-body-1 text-medium-emphasis flex-grow-1"
            >
              {{ missionDetail(item) || "暫無詳細說明" }}
            </v-card-text>

            <v-card-actions class="pt-0 px-4 pb-4">
              <v-spacer></v-spacer>
              <v-btn
                variant="text"
                color="primary"
                size="small"
                append-icon="mdi-arrow-right"
                :to="{ name: 'mytask' }"
              >
                查看詳情
              </v-btn>
            </v-card-actions>
          </v-card>
        </v-col>

        <v-col cols="12" v-if="filteredMissions.length === 0">
          <div class="text-center py-10 text-grey">
            <v-icon
              icon="mdi-clipboard-text-search-outline"
              size="60"
              class="mb-2"
            ></v-icon>
            <p v-if="searchQuery.trim()">找不到符合「{{ searchQuery }}」的任務</p>
            <p v-else>目前沒有任務，可以到任務大廳接取任務</p>
          </div>
        </v-col>
      </v-row>
    </v-container>
  </div>
</template>

<style scoped>
/* 針對標題做一些微調，讓它跟搜尋框對齊好看一點 */
h3 {
  font-weight: 700;
  color: var(--incode-dark);
  /* 深藍 */
}
</style>
