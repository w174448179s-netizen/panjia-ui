<template>
  <!-- 老客户推荐奖审批 / 作废审批（我的待办 → 办理弹窗）详情体。flowCode = referral_apply / referral_void -->
  <div v-loading="loading" class="referral-detail">
    <el-alert
      v-if="statusHint"
      type="info"
      :closable="false"
      show-icon
      :title="statusHint"
      class="status-alert"
    />
    <el-descriptions v-if="detail" :column="3" border size="small">
      <el-descriptions-item label="推荐奖单号">{{ detail.applyNo }}</el-descriptions-item>
      <el-descriptions-item label="申请门店">{{ detail.deptName || '—' }}</el-descriptions-item>
      <el-descriptions-item label="申请人">{{ detail.applicantName || '—' }}</el-descriptions-item>
      <el-descriptions-item label="合同号">{{ detail.contractNo }}</el-descriptions-item>
      <el-descriptions-item label="支出金额">{{ formatMoney(detail.totalAmount) }}</el-descriptions-item>
      <el-descriptions-item label="状态">{{ statusLabel(detail.status) }}</el-descriptions-item>
      <el-descriptions-item label="收款对象">
        {{ detail.receiverType === 'STORE_MANAGER' ? '店长（需上传转账记录）' : '其他' }}
      </el-descriptions-item>
      <el-descriptions-item label="收款方">{{ detail.payeeName || '—' }}</el-descriptions-item>
      <el-descriptions-item label="收款账号">{{ detail.payeeAccountNo || '—' }}</el-descriptions-item>
      <el-descriptions-item label="支付节点">
        {{ detail.paymentNodeType === 'TIME' ? '指定时间' : '结佣审批通过' }}
      </el-descriptions-item>
      <el-descriptions-item label="节点时间">
        {{ detail.paymentNodeType === 'TIME' ? formatTime(detail.paymentNodeTime) : formatTime(detail.nodeReachedTime) }}
      </el-descriptions-item>
      <el-descriptions-item label="合同业绩状态">
        <el-tag :type="detail.contractMatched ? 'success' : 'warning'" size="small">
          {{ detail.contractMatched ? '已在新签业绩中' : '未查询到（已补录）' }}
        </el-tag>
      </el-descriptions-item>
      <el-descriptions-item label="付款账户">
        {{ detail.paymentAccountName || payAccountLabel(detail.paymentAccountType) }}
      </el-descriptions-item>
      <el-descriptions-item label="交易流水号">{{ detail.transactionSerialNo || '—' }}</el-descriptions-item>
      <el-descriptions-item label="转账时间">{{ formatTime(detail.paymentTime) }}</el-descriptions-item>
      <el-descriptions-item label="出纳凭证" :span="3">
        <OssImageView :oss-ids="detail.voucherOssIds" />
      </el-descriptions-item>
      <el-descriptions-item label="店长回执" :span="3">
        <OssImageView :oss-ids="detail.receiptOssIds" />
      </el-descriptions-item>
      <el-descriptions-item label="备注" :span="3">{{ detail.remark || '—' }}</el-descriptions-item>
      <el-descriptions-item v-if="detail.voidReason" label="作废原因" :span="3">
        {{ detail.voidReason }}
      </el-descriptions-item>
    </el-descriptions>

    <template v-if="detail?.newSignAmount">
      <div class="detail-table-title">补录新签业绩</div>
      <el-table :data="[detail]" border size="small">
        <el-table-column label="业绩金额" width="150" align="right">
          <template #default="{ row }">{{ formatMoney(row.newSignAmount) }}</template>
        </el-table-column>
        <el-table-column prop="newSignDate" label="签约日期" width="140" align="center" />
        <el-table-column prop="newSignDeptName" label="归属门店" min-width="140" show-overflow-tooltip />
      </el-table>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { referralApi } from '@/api/panjia/referral';
import type { ReferralApply } from '@/api/panjia/referral';
import OssImageView from '@/components/OssImageView/index.vue';

const props = defineProps<{ businessId: string | number }>();

const loading = ref(false);
const detail = ref<ReferralApply | null>(null);

const statusLabel = (status?: string) => {
  const map: Record<string, string> = {
    SUBMITTED: '审批中',
    WAIT_PAY_NODE: '待支付节点',
    APPROVED: '待转账',
    PAID: '已转账',
    REJECTED: '已驳回',
    CANCELLED: '已撤回',
    VOID_SUBMITTED: '作废审批中',
    VOIDED: '已作废'
  };
  return map[status ?? ''] ?? status ?? '—';
};

const payAccountLabel = (type?: string) => {
  if (type === 'CORP') return '对公账户';
  if (type === 'CCB') return '建行私卡';
  return '—';
};

const statusHint = computed(() => {
  if (!detail.value) return '';
  if (detail.value.status === 'VOID_SUBMITTED') {
    return '总监审核通过后推荐奖作废；已转账的将回冲部门收支记录。';
  }
  if (detail.value.status === 'SUBMITTED') {
    return '总监在此选择付款账户并通过后，系统按支付节点推送出纳转账；出纳按指定账户付款。';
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
    detail.value = await referralApi.detail(props.businessId);
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped lang="scss">
.referral-detail {
  .status-alert {
    margin-bottom: 12px;
  }

  .detail-table-title {
    margin: 14px 0 8px;
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }
}
</style>
