<template>
  <div class="m-page">
    <div v-if="!canAccess" class="m-empty">无「我的待办」权限</div>
    <template v-else>
    <div class="m-chips m-chips-scroll">
      <button
        v-for="tab in tabs"
        :key="tab.code || 'all'"
        type="button"
        class="m-chip"
        :class="{ active: flow === tab.code }"
        @click="switchFlow(tab.code)"
      >
        {{ tab.label }}
      </button>
    </div>

    <div v-if="loading" class="m-tip">加载中…</div>
    <div v-else-if="!rows.length" class="m-empty">暂无待办任务</div>

    <div v-for="item in rows" :key="item.id" class="m-card m-card-tap" @click="openTask(item)">
      <div class="m-card-head">
        <span class="m-flow-tag" :class="flowTone(item.flowCode)">{{ bizType(item) }}</span>
        <span class="m-tag">{{ item.nodeName || '待办' }}</span>
      </div>
      <div class="m-biz-detail">{{ bizDetail(item) }}</div>
      <div class="m-grid">
        <div>
          <label>单号</label>
          <b>{{ item.businessCode || item.businessId || '—' }}</b>
        </div>
        <div>
          <label>申请人</label>
          <b>{{ applicantName(item) }}</b>
        </div>
      </div>
      <div class="m-foot">
        {{ item.flowName || '—' }} · {{ taskTime(item) }}
      </div>
    </div>

    <div v-if="rows.length" class="m-more">
      {{ loadingMore ? '加载中…' : finished ? '没有更多了' : '上滑加载更多' }}
    </div>

    <!-- 办理弹窗 -->
    <div v-if="task" class="m-mask" @click.self="closeTask">
      <div class="m-sheet">
        <div class="m-sheet-head">
          <div>
            <p class="m-sheet-title">{{ bizType(task) }}</p>
            <p class="m-sheet-sub">{{ task.nodeName }} · 单号 {{ task.businessCode || task.businessId }}</p>
          </div>
          <button type="button" class="m-sheet-close" @click="closeTask">×</button>
        </div>

        <div class="m-sheet-body">
          <div class="m-context">
            <span>申请人：{{ task.createByName || '系统自动' }}</span>
            <span>待办时间：{{ formatTime(task.createTime) }}</span>
          </div>

          <div v-if="detailLoading" class="m-tip">加载中…</div>
          <template v-else>
            <!-- 报销 / 老客户推荐单详情 -->
            <div v-if="isLedgerFlow" class="m-grid m-grid-3 m-detail-grid">
              <div v-for="field in detailFields" :key="field.label">
                <label>{{ field.label }}</label>
                <b>{{ field.value }}</b>
              </div>
            </div>
            <!-- 报销附件：发起时上传的发票 / 收据图片 -->
            <div v-if="detail?.attachmentOssIds" class="m-attach">
              <div class="m-attach-title">报销附件</div>
              <OssImageView :oss-ids="detail.attachmentOssIds" :size="56" />
            </div>
            <!-- 其他流程：直接复用电脑端「我的待办」办理弹窗的业务明细体 -->
            <div v-else-if="bodyComponent" class="m-detail-host">
              <component :is="bodyComponent" :business-id="task.businessId" />
            </div>
            <!-- 未接入明细组件的流程：展示任务自带信息 -->
            <div v-else class="m-biz-detail-block">
              <p>{{ task.businessTitle || task.flowName || '—' }}</p>
              <p class="m-tip">该流程暂未提供明细，可核对任务信息后直接办理通过/驳回。</p>
            </div>

            <!-- 总监审核：选择付款账户 -->
            <div v-if="showPayAccount" class="m-pay-accounts">
              <div class="m-pay-title">付款账户 <span class="m-required">*</span></div>
              <button
                v-for="acc in payAccounts"
                :key="acc.id"
                type="button"
                class="m-pay-account"
                :class="{ active: payAccountId === acc.id }"
                @click="payAccountId = acc.id"
              >
                <span>{{ acc.accountName }}</span>
                <span class="m-pay-meta">
                  {{ acc.accountType === 'CCB' ? '私卡' : '对公' }}
                  <template v-if="acc.defaultAccount"> · 默认</template>
                </span>
              </button>
              <div v-if="!payAccounts.length" class="m-tip">暂无可选付款账户</div>
            </div>

            <!-- 出纳转账：填写转账信息并上传凭证 -->
            <div v-if="cashierKind" class="m-cashier">
              <div class="m-cashier-tip">
                出纳转账：请核对付款账户，上传体现“交易流水号”的转账凭证后确认已转账。
              </div>
              <div v-if="cashierDetail" class="m-grid m-grid-3 m-detail-grid">
                <div>
                  <label>金额</label>
                  <b>{{ formatMoney(cashierDetail.totalAmount) }}</b>
                </div>
                <div>
                  <label>收款户名</label>
                  <b>{{ cashierDetail.payeeName || '—' }}</b>
                </div>
                <div>
                  <label>卡号</label>
                  <b>{{ cashierDetail.payeeAccountNo || '—' }}</b>
                </div>
                <div>
                  <label>支行信息</label>
                  <b>{{ cashierDetail.payeeBank || '—' }}</b>
                </div>
              </div>

              <div v-if="!cashierDetail?.paymentAccountType" class="m-form-row">
                <label>付款账户 <span class="m-required">*</span></label>
                <select v-model="cashier.paymentAccountType">
                  <option value="">请选择</option>
                  <option value="CORP">对公账户</option>
                  <option value="CCB">建行私卡</option>
                </select>
              </div>
              <div class="m-form-row">
                <label>转账时间 <span class="m-required">*</span></label>
                <input v-model="cashier.paymentTime" type="datetime-local" />
              </div>
              <div class="m-form-row">
                <label>交易流水号 <span class="m-required">*</span></label>
                <input v-model.trim="cashier.transactionSerialNo" maxlength="64" placeholder="与凭证一致" />
              </div>
              <div class="m-form-row">
                <label>转账凭证 <span class="m-required">*</span></label>
                <ImageUpload v-model="cashier.voucherOssIds" :limit="9" :file-size="10" />
              </div>
              <div class="m-form-row">
                <label>备注</label>
                <input v-model.trim="cashier.remark" maxlength="500" placeholder="选填" />
              </div>
            </div>
          </template>
        </div>

        <div class="m-sheet-foot">
          <button type="button" class="m-btn-plain" :disabled="operating || cashierSubmitting" @click="onReject">
            驳回
          </button>
          <button
            v-if="cashierKind"
            type="button"
            class="m-btn-primary"
            :disabled="operating || cashierSubmitting"
            @click="onCashierPaid"
          >
            确认已转账
          </button>
          <button
            v-else
            type="button"
            class="m-btn-primary"
            :disabled="operating || cashierSubmitting"
            @click="onPass"
          >
            通过
          </button>
        </div>
      </div>
    </div>
    </template>
  </div>
</template>

<script setup lang="ts" name="MobileTodo">
import { computed, defineAsyncComponent, onMounted, ref } from 'vue';
import type { Component } from 'vue';
import { ElMessage } from 'element-plus';
import { pageByTaskWait } from '@/api/workflow/task';
import type { FlowTaskVO } from '@/api/workflow/task/types';
import { useScrollPagedList } from '@/hooks/useScrollPagedList';
import { useWorkflowTask } from '@/hooks/workflow/useWorkflowTask';
import { FLOW_TYPE_TABS, bizType, bizDetail } from '@/hooks/workflow/useWorkflowBizCell';
import { reimburseApi, type ReimbursePayAccount } from '@/api/panjia/reimburse';
import { referralApi } from '@/api/panjia/referral';
import ImageUpload from '@/components/ImageUpload/index.vue';
import OssImageView from '@/components/OssImageView/index.vue';
import { resolveMenuIdByPath } from '@/utils/mobileMenu';

/** 与 PC 一致：是否被授权「我的待办」菜单 */
const canAccess = computed(() => Boolean(resolveMenuIdByPath('/task/taskWaiting')));

const tabs = [
  { label: '全部', code: '' },
  { label: '报销', code: 'reimb_apply' },
  { label: '老客户推荐', code: 'referral_apply' },
  ...FLOW_TYPE_TABS.filter((tab) => tab.code),
  { label: '自助购房', code: 'self_purchase_approval' },
  { label: '考勤补卡', code: 'attendance_rectify' },
  { label: '台帐核对', code: 'ledger_check' }
];

/** 与电脑端「我的待办」一致：按流程加载业务明细组件 */
const DETAIL_LOADERS: Record<string, () => Promise<any>> = {
  perf_received: () => import('@/components/WorkflowHandle/details/ReceivedDetail.vue'),
  commission_apply: () => import('@/components/WorkflowHandle/details/CommissionApplyDetail.vue'),
  perf_adjust: () => import('@/components/WorkflowHandle/details/PerfAdjustDetail.vue'),
  perf_received_adjust: () => import('@/components/WorkflowHandle/details/ReceivedAdjustDetail.vue'),
  bonus_apply: () => import('@/components/WorkflowHandle/details/BonusDetail.vue'),
  payroll_batch: () => import('@/components/WorkflowHandle/details/PayrollBatchDetail.vue'),
  attendance_approval: () => import('@/components/WorkflowHandle/details/AttendanceApprovalDetail.vue'),
  score_approval: () => import('@/components/WorkflowHandle/details/ScoreApprovalDetail.vue'),
  rate_adjust_approval: () => import('@/components/WorkflowHandle/details/RateAdjustApprovalDetail.vue'),
  attendance_rectify: () => import('@/components/WorkflowHandle/details/AttendanceRectifyDetail.vue'),
  perf_refund: () => import('@/components/WorkflowHandle/details/PerfRefundDetail.vue'),
  self_purchase_approval: () => import('@/components/WorkflowHandle/details/SelfPurchaseDetail.vue'),
  ledger_check: () => import('@/components/WorkflowHandle/details/LedgerCheckDetail.vue')
};

const flow = ref('');

const { rows, loading, loadingMore, finished, reload: load } = useScrollPagedList<FlowTaskVO>(
  async (pageNum, pageSize) => {
    if (!canAccess.value) return { rows: [], total: 0 };
    const res: any = await pageByTaskWait({
      flowCode: flow.value || undefined,
      pageNum,
      pageSize
    });
    return { rows: res.data?.rows ?? [], total: res.data?.total ?? 0 };
  }
);

const switchFlow = async (code: string) => {
  if (flow.value === code) return;
  flow.value = code;
  await load();
};

const flowTone = (flowCode: string) => {
  const map: Record<string, string> = {
    reimb_apply: 'm-tone-blue',
    referral_apply: 'm-tone-blue',
    commission_apply: 'm-tone-blue',
    perf_adjust: 'm-tone-orange',
    perf_received_adjust: 'm-tone-red',
    perf_received: 'm-tone-green',
    perf_refund: 'm-tone-red',
    bonus_apply: 'm-tone-gray',
    payroll_batch: 'm-tone-red',
    attendance_approval: 'm-tone-blue',
    score_approval: 'm-tone-blue',
    rate_adjust_approval: 'm-tone-orange'
  };
  return map[flowCode] || 'm-tone-gray';
};

// ==================== 详情与办理 ====================
const { taskOperating: operating, passTask, rejectTask } = useWorkflowTask();
const task = ref<any>(null);
const bodyComponent = ref<Component | null>(null);
const detail = ref<any>(null);
const detailLoading = ref(false);
const payAccounts = ref<ReimbursePayAccount[]>([]);
const payAccountId = ref<string | number>('');

const isLedgerFlow = computed(() =>
  ['reimb_apply', 'reimb_void', 'referral_apply', 'referral_void'].includes(String(task.value?.flowCode || ''))
);
const isReferralFlow = computed(() => String(task.value?.flowCode || '').startsWith('referral'));

const showPayAccount = computed(
  () =>
    ['reimb_apply', 'referral_apply'].includes(String(task.value?.flowCode || '')) &&
    String(task.value?.nodeName || '').includes('总监')
);

const cashierKind = computed<'reimburse' | 'referral' | ''>(() => {
  const flowCode = task.value?.flowCode;
  if (!String(task.value?.nodeName || '').includes('出纳')) return '';
  if (flowCode === 'reimb_apply') return 'reimburse';
  if (flowCode === 'referral_apply') return 'referral';
  return '';
});

const statusLabel = computed(() => {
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
  const status = detail.value?.status;
  return map[status ?? ''] ?? status ?? '—';
});

const detailFields = computed(() => {
  if (!detail.value) return [];
  if (isReferralFlow.value) {
    return [
      { label: '单号', value: detail.value.applyNo || '—' },
      { label: '合同号', value: detail.value.contractNo || '—' },
      { label: '申请门店', value: detail.value.deptName || '—' },
      { label: '申请人', value: detail.value.applicantName || '—' },
      { label: '支出金额', value: formatMoney(detail.value.totalAmount) },
      { label: '状态', value: statusLabel.value },
      { label: '收款方', value: detail.value.payeeName || '—' },
      { label: '收款账号', value: detail.value.payeeAccountNo || '—' },
      { label: '备注', value: detail.value.remark || '—' }
    ];
  }
  return [
    { label: '单号', value: detail.value.applyNo || '—' },
    { label: '申请门店', value: detail.value.deptName || '—' },
    { label: '申请人', value: detail.value.applicantName || '—' },
    { label: '报销金额', value: formatMoney(detail.value.totalAmount) },
    { label: '状态', value: statusLabel.value },
    { label: '报销明细', value: `${detail.value.items?.length ?? 0} 条` },
    { label: '收款方', value: detail.value.payeeName || '—' },
    { label: '收款账号', value: detail.value.payeeAccountNo || '—' },
    { label: '备注', value: detail.value.remark || '—' }
  ];
});

// 出纳转账表单
const cashierSubmitting = ref(false);
const cashierDetail = ref<any>(null);
const cashier = ref({
  paymentAccountType: '' as '' | 'CORP' | 'CCB',
  paymentTime: '',
  transactionSerialNo: '',
  voucherOssIds: '',
  remark: ''
});

const openTask = async (row: any) => {
  task.value = row;
  detail.value = null;
  cashierDetail.value = null;
  payAccounts.value = [];
  payAccountId.value = '';
  cashier.value = {
    paymentAccountType: '',
    paymentTime: '',
    transactionSerialNo: '',
    voucherOssIds: '',
    remark: ''
  };
  const loader = DETAIL_LOADERS[row?.flowCode as string];
  bodyComponent.value = loader ? defineAsyncComponent(loader) : null;
  if (!isLedgerFlow.value) return;

  detailLoading.value = true;
  try {
    detail.value = isReferralFlow.value
      ? await referralApi.detail(row.businessId)
      : await reimburseApi.detail(row.businessId);
    if (cashierKind.value) {
      cashierDetail.value = detail.value;
      cashier.value.paymentAccountType =
        detail.value?.paymentAccountType === 'CORP' || detail.value?.paymentAccountType === 'CCB'
          ? detail.value.paymentAccountType
          : '';
    }
    if (showPayAccount.value) {
      payAccounts.value = isReferralFlow.value
        ? await referralApi.payAccounts(row.businessId)
        : await reimburseApi.payAccounts(row.businessId);
      const defaultAccount = payAccounts.value.find((acc) => acc.defaultAccount);
      payAccountId.value = defaultAccount?.id ?? payAccounts.value[0]?.id ?? '';
    }
  } catch (e: any) {
    ElMessage.error(e?.message || '单据详情加载失败');
  } finally {
    detailLoading.value = false;
  }
};

const closeTask = () => {
  task.value = null;
  bodyComponent.value = null;
  detail.value = null;
  cashierDetail.value = null;
  payAccounts.value = [];
  payAccountId.value = '';
  detailLoading.value = false;
};

const onPass = async () => {
  if (showPayAccount.value) {
    if (!payAccountId.value) {
      ElMessage.warning('请选择付款账户');
      return;
    }
    try {
      if (isReferralFlow.value) {
        await referralApi.saveAuditAccount(task.value.businessId, payAccountId.value);
      } else {
        await reimburseApi.saveAuditAccount(task.value.businessId, payAccountId.value);
      }
    } catch (e: any) {
      ElMessage.error(e?.message || '付款账户保存失败');
      return;
    }
  }
  const ok = await passTask(task.value.id);
  if (ok) {
    closeTask();
    await load();
  }
};

const onReject = async () => {
  const ok = await rejectTask(task.value.id);
  if (ok) {
    closeTask();
    await load();
  }
};

const onCashierPaid = async () => {
  if (!cashier.value.paymentTime) {
    ElMessage.warning('请选择转账时间');
    return;
  }
  if (!cashier.value.transactionSerialNo) {
    ElMessage.warning('请填写交易流水号');
    return;
  }
  if (!cashier.value.voucherOssIds) {
    ElMessage.warning('请上传转账凭证');
    return;
  }
  if (cashier.value.paymentAccountType !== 'CORP' && cashier.value.paymentAccountType !== 'CCB') {
    ElMessage.warning('请选择付款账户');
    return;
  }
  const paymentTime = cashier.value.paymentTime.length === 16
    ? `${cashier.value.paymentTime}:00`
    : cashier.value.paymentTime;
  cashierSubmitting.value = true;
  try {
    const payload = {
      paymentAccountType: cashier.value.paymentAccountType,
      paymentTime,
      transactionSerialNo: cashier.value.transactionSerialNo,
      voucherOssIds: cashier.value.voucherOssIds,
      remark: cashier.value.remark || undefined
    };
    if (cashierKind.value === 'reimburse') {
      await reimburseApi.confirmPaid(task.value.businessId, payload as any);
    } else {
      await referralApi.confirmPaid(task.value.businessId, payload as any);
    }
    ElMessage.success('已确认转账');
    closeTask();
    await load();
  } catch (e: any) {
    ElMessage.error(e?.message || '确认转账失败');
  } finally {
    cashierSubmitting.value = false;
  }
};

// ==================== 工具 ====================
const formatMoney = (value?: number) => {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num.toFixed(2) : '0.00';
};

const formatTime = (value?: string | Date) =>
  value ? String(value).replace('T', ' ').slice(0, 19) : '—';

/** 后端待办任务补充了申请人名称 */
const applicantName = (row: any) => row?.createByName || '系统自动';
const taskTime = (row: any) => formatTime(row?.createTime);

onMounted(load);
</script>

<style scoped>
.m-chips-scroll {
  flex-wrap: nowrap;
  overflow-x: auto;
  padding-bottom: 4px;
}

.m-chips-scroll .m-chip {
  flex: 0 0 auto;
}

.m-flow-tag {
  padding: 2px 8px;
  font-size: 12px;
  border-radius: 4px;
}

.m-tone-blue {
  color: #409eff;
  background: #ecf5ff;
}

.m-tone-green {
  color: #67c23a;
  background: #f0f9eb;
}

.m-tone-orange {
  color: #e6a23c;
  background: #fdf6ec;
}

.m-tone-red {
  color: #f56c6c;
  background: #fef0f0;
}

.m-tone-gray {
  color: #909399;
  background: #f4f4f5;
}

.m-detail-host {
  overflow-x: auto;
}

.m-detail-host :deep(.el-descriptions) {
  min-width: 320px;
}

.m-detail-host :deep(.el-descriptions__cell) {
  word-break: break-all;
}

.m-biz-detail {
  margin: 6px 0;
  font-size: 14px;
  font-weight: 500;
  color: #303133;
  word-break: break-all;
}

.m-biz-detail-block {
  padding: 10px 12px;
  font-size: 14px;
  line-height: 1.6;
  color: #303133;
  background: #f5f7fa;
  border-radius: 8px;
}

.m-context {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  padding: 8px 10px;
  margin-bottom: 12px;
  font-size: 12px;
  color: #606266;
  background: #f5f7fa;
  border-radius: 8px;
}

.m-detail-grid {
  margin-top: 0;

  label {
    display: block;
    font-size: 12px;
    color: #909399;
  }

  b {
    font-size: 14px;
    font-weight: 500;
    word-break: break-all;
  }
}

.m-pay-accounts {
  margin-top: 14px;
}

.m-attach {
  margin-top: 12px;
}

.m-attach-title {
  margin-bottom: 6px;
  font-size: 12px;
  color: #909399;
}

.m-pay-title {
  margin-bottom: 8px;
  font-size: 13px;
  color: #606266;
}

.m-required {
  color: #f56c6c;
}

.m-pay-account {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 10px 12px;
  margin-bottom: 8px;
  font-size: 14px;
  color: #303133;
  text-align: left;
  background: #f5f7fa;
  border: 1px solid #e4e7ed;
  border-radius: 8px;
}

.m-pay-account.active {
  color: #409eff;
  background: #ecf5ff;
  border-color: #409eff;
}

.m-pay-meta {
  font-size: 12px;
  color: #909399;
}

.m-cashier {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed #ebeef5;
}

.m-cashier-tip {
  padding: 8px 10px;
  margin-bottom: 12px;
  font-size: 12px;
  line-height: 1.6;
  color: #e6a23c;
  background: #fdf6ec;
  border-radius: 8px;
}

.m-form-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;

  label {
    font-size: 13px;
    color: #606266;
  }

  input,
  select {
    height: 36px;
    padding: 0 10px;
    font-size: 14px;
    color: #303133;
    background: #f5f7fa;
    border: 1px solid #e4e7ed;
    border-radius: 8px;
    box-sizing: border-box;
    outline: none;
  }
}

.m-sheet-foot {
  display: flex;
  gap: 12px;
  padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
  border-top: 1px solid #ebeef5;
}

.m-btn-plain,
.m-btn-primary {
  flex: 1;
  height: 40px;
  font-size: 15px;
  border-radius: 20px;
}

.m-btn-plain {
  color: #606266;
  background: #fff;
  border: 1px solid #dcdfe6;
}

.m-btn-primary {
  color: #fff;
  background: #409eff;
  border: 1px solid #409eff;
}

.m-btn-plain:disabled,
.m-btn-primary:disabled {
  opacity: 0.6;
}
</style>
