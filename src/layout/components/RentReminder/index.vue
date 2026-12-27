<template>
  <div v-if="visible" class="rent-reminder-bar" @click="goRentPage">
    <span class="rent-dot"></span>
    <span class="rent-text">
      交租提醒：{{ items.length }} 家门店需交租，最近 {{ nearestText }}
    </span>
    <span class="rent-link">查看详情 ›</span>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { rentApi, type RentItem } from '@/api/panjia/rent';
import { useUserStore } from '@/store/modules/user';

/**
 * 交租提醒顶部提示条。
 * <p>进入提醒窗口（含逾期）的门店在任意页面顶部提示，点击进入交租提醒列表；
 * 仅拥有交租提醒查看权限的账号才请求接口，避免无权限账号反复弹 403。</p>
 */
const RETURN_POLL_MS = 5 * 60 * 1000;

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();
const items = ref<RentItem[]>([]);
let timer: ReturnType<typeof setInterval> | undefined;

const canView = computed(() =>
  (userStore.permissions || []).some((perm: string) => perm === '*:*:*' || perm === 'ledger:rent:list')
);
const visible = computed(() => canView.value && route.path !== '/ledger/rent' && items.value.length > 0);
const nearest = computed(() =>
  items.value.toSorted((a, b) => String(a.nextPayDate || '').localeCompare(String(b.nextPayDate || '')))[0]
);
const nearestText = computed(() => {
  if (!nearest.value) return '';
  const days = nearest.value.daysLeft;
  const suffix =
    days === null || days === undefined
      ? ''
      : days < 0
        ? `（已逾期 ${Math.abs(days)} 天）`
        : days === 0
          ? '（今天到期）'
          : `（还剩 ${days} 天）`;
  return `${nearest.value.deptName} ${nearest.value.nextPayDate || ''}${suffix}`;
});

async function load() {
  if (!canView.value) {
    items.value = [];
    return;
  }
  try {
    items.value = (await rentApi.due()) || [];
  } catch (e) {
    // 静默失败：不打断业务页面
    items.value = [];
  }
}

function goRentPage() {
  router.push('/ledger/rent');
}

onMounted(() => {
  load();
  timer = setInterval(load, RETURN_POLL_MS);
});

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<style scoped>
.rent-reminder-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 12px 8px;
  padding: 8px 14px;
  border-radius: 10px;
  border: 1px solid var(--el-color-warning-light-5);
  background: var(--el-color-warning-light-9);
  color: var(--el-color-warning-dark-2);
  font-size: 13px;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

.rent-reminder-bar:hover {
  background: var(--el-color-warning-light-8);
}

.rent-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--el-color-warning);
  flex-shrink: 0;
}

.rent-text {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rent-link {
  font-weight: 600;
  flex-shrink: 0;
}
</style>
