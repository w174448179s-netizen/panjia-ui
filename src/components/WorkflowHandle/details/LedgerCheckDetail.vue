<template>
  <!-- 收支核对审批（我的待办 → 办理弹窗）详情体。flowCode = ledger_check -->
  <div v-loading="loading" class="ledger-check-detail">
    <el-alert
      v-if="statusHint"
      type="info"
      :closable="false"
      show-icon
      :title="statusHint"
      class="status-alert"
    />
    <el-descriptions v-if="detail" :column="3" border size="small">
      <el-descriptions-item label="核对单号">{{ detail.checkNo }}</el-descriptions-item>
      <el-descriptions-item label="归属月份">{{ detail.period }}</el-descriptions-item>
      <el-descriptions-item label="状态">{{ statusLabel(detail.status) }}</el-descriptions-item>
      <el-descriptions-item label="对公收入">{{ formatMoney(detail.corpIncome) }}</el-descriptions-item>
      <el-descriptions-item label="对公支出">{{ formatMoney(detail.corpExpense) }}</el-descriptions-item>
      <el-descriptions-item label="对公未匹配">
        {{ detail.corpUnmatchedCount ?? 0 }} 笔 / {{ formatMoney(detail.corpUnmatchedAmount) }}
      </el-descriptions-item>
      <el-descriptions-item label="建行收入">{{ formatMoney(detail.ccbIncome) }}</el-descriptions-item>
      <el-descriptions-item label="建行支出">{{ formatMoney(detail.ccbExpense) }}</el-descriptions-item>
      <el-descriptions-item label="建行未匹配">
        {{ detail.ccbUnmatchedCount ?? 0 }} 笔 / {{ formatMoney(detail.ccbUnmatchedAmount) }}
      </el-descriptions-item>
      <el-descriptions-item label="报销单 / 金额">
        {{ detail.reimburseCount ?? 0 }} 笔 / {{ formatMoney(detail.reimburseAmount) }}
      </el-descriptions-item>
      <el-descriptions-item label="推荐奖 / 金额">
        {{ detail.referralCount ?? 0 }} 笔 / {{ formatMoney(detail.referralAmount) }}
      </el-descriptions-item>
      <el-descriptions-item label="缺流水单据">{{ detail.missingBankCount ?? 0 }} 笔</el-descriptions-item>
      <el-descriptions-item label="提交人">{{ detail.submitterName || '—' }}</el-descriptions-item>
      <el-descriptions-item label="提交时间">{{ formatTime(detail.submitTime) }}</el-descriptions-item>
      <el-descriptions-item label="审核人">{{ detail.auditorName || '—' }}</el-descriptions-item>
    </el-descriptions>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { checkApi } from '@/api/panjia/check';
import type { LedgerCheck } from '@/api/panjia/check';

const props = defineProps<{ businessId: string | number }>();

const loading = ref(false);
const detail = ref<LedgerCheck | null>(null);

const statusLabel = (status?: string) => {
  const map: Record<string, string> = {
    DRAFT: '草稿',
    SUBMITTED: '待审核',
    APPROVED: '已审核',
    REJECTED: '已驳回'
  };
  return map[status ?? ''] ?? status ?? '—';
};

const statusHint = computed(() => {
  if (!detail.value) return '';
  if (detail.value.status === 'SUBMITTED') {
    return '出纳已提交核对结果，总监审核通过后将补齐报销成本到部门收支表。';
  }
  return '';
});

const formatMoney = (value?: number) => {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num.toFixed(2) : '0.00';
};

const formatTime = (value?: string) => (value ? String(value).replace('T', ' ').slice(0, 19) : '—');

onMounted(async () => {
  if (props.businessId === undefined || props.businessId === null) return;
  loading.value = true;
  try {
    detail.value = await checkApi.detail(props.businessId);
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped lang="scss">
.ledger-check-detail {
  .status-alert {
    margin-bottom: 12px;
  }
}
</style>
