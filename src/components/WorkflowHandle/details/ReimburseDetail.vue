<template>
  <!-- 报销审批 / 报销作废审批（我的待办 → 办理弹窗）详情体。flowCode = reimb_apply / reimb_void -->
  <div v-loading="loading" class="reimburse-detail">
    <el-alert
      v-if="statusHint"
      type="info"
      :closable="false"
      show-icon
      :title="statusHint"
      class="status-alert"
    />
    <el-descriptions v-if="detail" :column="3" border size="small">
      <el-descriptions-item label="报销单号">{{ detail.applyNo }}</el-descriptions-item>
      <el-descriptions-item label="申请门店">{{ detail.deptName || '—' }}</el-descriptions-item>
      <el-descriptions-item label="申请人">{{ detail.applicantName || '—' }}</el-descriptions-item>
      <el-descriptions-item label="报销金额">{{ formatMoney(detail.totalAmount) }}</el-descriptions-item>
      <el-descriptions-item label="状态">{{ statusLabel(detail.status) }}</el-descriptions-item>
      <el-descriptions-item label="申请时间">{{ formatTime(detail.createTime) }}</el-descriptions-item>
      <el-descriptions-item label="收款方">
        <span class="payee-text">{{ detail.payeeName || '—' }}</span>
      </el-descriptions-item>
      <el-descriptions-item label="收款账号">
        <span class="payee-text">{{ detail.payeeAccountNo || '—' }}</span>
      </el-descriptions-item>
      <el-descriptions-item label="开户行">
        <span class="payee-text">{{ detail.payeeBank || '—' }}</span>
      </el-descriptions-item>
      <el-descriptions-item label="付款账户">
        {{ detail.paymentAccountName || payAccountLabel(detail.paymentAccountType) }}
      </el-descriptions-item>
      <el-descriptions-item label="交易流水号">{{ detail.transactionSerialNo || '—' }}</el-descriptions-item>
      <el-descriptions-item label="备注">
        <span class="remark-text">{{ detail.remark || '—' }}</span>
      </el-descriptions-item>
      <el-descriptions-item label="报销附件" :span="3">
        <OssImageView :oss-ids="detail.attachmentOssIds" />
      </el-descriptions-item>
      <el-descriptions-item label="凭证附件" :span="3">
        <OssImageView :oss-ids="detail.voucherOssIds" />
      </el-descriptions-item>
      <el-descriptions-item v-if="detail.voidReason" label="作废原因" :span="3">
        {{ detail.voidReason }}
      </el-descriptions-item>
    </el-descriptions>

    <div class="detail-table-title">报销明细</div>
    <el-table :data="detail?.items || []" border size="small" max-height="300">
      <el-table-column label="科目" min-width="190" show-overflow-tooltip>
        <template #default="{ row }">{{ row.subjectPath || row.subjectName || '—' }}</template>
      </el-table-column>
      <el-table-column label="承担店组" prop="deptName" min-width="130" show-overflow-tooltip />
      <el-table-column label="金额" width="140" align="right">
        <template #default="{ row }">{{ formatMoney(row.amount) }}</template>
      </el-table-column>
      <el-table-column label="备注" prop="remark" min-width="120" show-overflow-tooltip />
      <template #empty>
        <span class="empty-tip">无明细</span>
      </template>
    </el-table>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { reimburseApi } from '@/api/panjia/reimburse';
import type { ReimburseApply } from '@/api/panjia/reimburse';
import OssImageView from '@/components/OssImageView/index.vue';

const props = defineProps<{ businessId: string | number }>();

const loading = ref(false);
const detail = ref<ReimburseApply | null>(null);

const statusLabel = (status?: string) => {
  const map: Record<string, string> = {
    SUBMITTED: '审批中',
    APPROVED: '待转账',
    PAID: '已转账',
    REJECTED: '已驳回',
    CANCELLED: '已撤回',
    VOID_SUBMITTED: '作废审批中',
    VOIDED: '已作废'
  };
  return map[status ?? ''] ?? status ?? '—';
};

const statusHint = computed(() => {
  if (!detail.value) return '';
  if (detail.value.status === 'VOID_SUBMITTED') {
    return '总监审核通过后将作废该报销单，并回冲已计入部门收支的成本。';
  }
  if (detail.value.status === 'SUBMITTED') {
    return '总监审核通过时需选择付款账户，出纳按指定账户确认转账后计入部门收支。';
  }
  return '';
});

const payAccountLabel = (type?: string) => {
  if (type === 'CORP') return '对公账户';
  if (type === 'CCB') return '建行私卡';
  return '—';
};

const formatMoney = (value?: number) => {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num.toFixed(2) : '0.00';
};

const formatTime = (value?: string) => (value ? String(value).replace('T', ' ').slice(0, 19) : '—');

onMounted(async () => {
  if (props.businessId === undefined || props.businessId === null) return;
  loading.value = true;
  try {
    detail.value = await reimburseApi.detail(props.businessId);
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped lang="scss">
.reimburse-detail {
  .status-alert {
    margin-bottom: 12px;
  }

  .payee-text {
    color: var(--el-color-primary);
  }

  .remark-text {
    font-weight: 600;
  }

  .detail-table-title {
    margin: 14px 0 8px;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .empty-tip {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}
</style>
