<template>
  <el-dialog
    v-model="visible"
    :title="dialogTitle"
    width="1100px"
    top="5vh"
    append-to-body
    destroy-on-close
    class="workflow-handle-dialog"
  >
    <!-- 任务上下文条：让审批人不离开列表即可看清"这是谁的什么单、卡在哪个环节" -->
    <div v-if="task" class="task-context">
      <el-tag type="primary" effect="dark" size="small" class="ctx-tag">{{ bizTypeLabel }}</el-tag>
      <span class="ctx-node">{{ task.nodeName }}</span>
      <span class="ctx-sep">|</span>
      <span class="ctx-item">申请人：{{ task.createByName || '系统自动' }}</span>
      <span class="ctx-sep">|</span>
      <span class="ctx-item">待办时间：{{ task.createTime || '—' }}</span>
      <span class="ctx-sep">|</span>
      <span class="ctx-item">单号 {{ task.businessCode || task.businessId }}</span>
    </div>

    <!-- 按流程类型装载对应业务详情体：先展示单据内容 -->
    <component v-if="bodyComponent" :is="bodyComponent" :business-id="task?.businessId" />
    <!-- 未接入弹窗明细的流程：展示任务自带信息，仍可直接办理（鉴权由工作流引擎负责） -->
    <div v-else class="unsupported">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        :title="`该流程类型（${task?.flowCode || '未知'}）暂未接入明细弹窗，可核对以下任务信息后直接办理`"
      />
      <el-descriptions class="fallback-desc" :column="2" border size="small">
        <el-descriptions-item label="流程">{{ task?.flowName || '—' }}</el-descriptions-item>
        <el-descriptions-item label="当前环节">{{ task?.nodeName || '—' }}</el-descriptions-item>
        <el-descriptions-item label="业务编码">{{ task?.businessCode || task?.businessId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="申请人">{{ task?.createByName || '系统自动' }}</el-descriptions-item>
        <el-descriptions-item label="业务标题" :span="2">{{ task?.businessTitle || '—' }}</el-descriptions-item>
      </el-descriptions>
    </div>

    <!-- 报销 / 老客户推荐奖总监审核：内容下方选择付款账户（审批仍由工作流引擎办理） -->
    <div v-if="showPayAccount" v-loading="payAccountLoading" class="pay-account-pick">
      <div class="pick-label">付款账户 <span class="req">*</span></div>
      <el-radio-group v-model="selectedPayAccountId">
        <el-radio v-for="acc in payAccounts" :key="acc.id" :value="acc.id" class="pick-radio">
          {{ acc.accountName }}
          <el-tag size="small" :type="acc.accountType === 'CCB' ? 'info' : 'success'">
            {{ acc.accountType === 'CCB' ? '私卡' : '对公' }}
          </el-tag>
          <el-tag v-if="acc.defaultAccount" size="small" type="warning">默认</el-tag>
        </el-radio>
      </el-radio-group>
      <div class="pick-tip">默认账户按申请门店自动带出，可按实际付款账户改选；通过后进入出纳转账环节。</div>
    </div>

    <!-- 出纳转账节点：核对付款账户 + 上传体现交易流水号的凭证，确认后直接办理转账节点 -->
    <div v-if="cashierKind" v-loading="cashierLoading" class="cashier-pay">
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        title="出纳转账：请核对付款账户，上传体现“交易流水号”的转账凭证后点击“确认已转账”"
      />
      <el-descriptions class="cashier-desc" :column="2" border size="small">
        <el-descriptions-item label="单号">{{ task?.businessCode || task?.businessId || '—' }}</el-descriptions-item>
        <el-descriptions-item label="金额">{{ cashierAmountLabel }}</el-descriptions-item>
        <el-descriptions-item label="付款账户" :span="2">{{ cashierAccountLabel }}</el-descriptions-item>
        <el-descriptions-item label="收款户名">{{ cashierDetail?.payeeName || '—' }}</el-descriptions-item>
        <el-descriptions-item label="卡号">{{ cashierDetail?.payeeAccountNo || '—' }}</el-descriptions-item>
        <el-descriptions-item label="支行信息" :span="2">{{ cashierDetail?.payeeBank || '—' }}</el-descriptions-item>
      </el-descriptions>
      <el-form :model="cashierForm" label-width="110px">
        <el-form-item v-if="!cashierDetail?.paymentAccountType" label="付款账户" required>
          <el-radio-group v-model="cashierForm.paymentAccountType">
            <el-radio value="CORP">对公账户</el-radio>
            <el-radio value="CCB">建行私卡</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="转账时间" required>
          <el-date-picker
            v-model="cashierForm.paymentTime"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="请选择实际转账时间"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="交易流水号" required>
          <el-input
            v-model.trim="cashierForm.transactionSerialNo"
            maxlength="64"
            placeholder="请输入银行交易流水号（与凭证一致）"
          />
        </el-form-item>
        <el-form-item label="转账凭证" required>
          <ImageUpload v-model="cashierForm.voucherOssIds" :limit="9" :file-size="10" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="cashierForm.remark" type="textarea" :rows="2" maxlength="500" placeholder="选填" />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <el-button @click="visible = false">{{ readOnly ? '关 闭' : '取 消' }}</el-button>
      <template v-if="!readOnly">
        <el-button v-if="!cashierKind" type="danger" :loading="taskOperating" @click="onReject">驳 回</el-button>
        <el-button v-if="cashierKind" type="success" :loading="cashierSubmitting" @click="onCashierPaid">
          确认已转账
        </el-button>
        <el-button v-else type="success" :loading="taskOperating" @click="onPass">通 过</el-button>
      </template>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, reactive, computed, defineAsyncComponent } from 'vue';
import type { Component } from 'vue';
import { ElMessage } from 'element-plus';
import { useWorkflowTask } from '@/hooks/workflow/useWorkflowTask';
import { reimburseApi, type ReimbursePayAccount } from '@/api/panjia/reimburse';
import { referralApi } from '@/api/panjia/referral';
import ImageUpload from '@/components/ImageUpload/index.vue';

/**
 * 「我的待办」原地弹窗办理组件。
 *
 * 设计约定（与越权修复口径一致）：
 * - 这里只负责「展示明细 + 调用 passTask/rejectTask 完成任务」，
 *   是否有权办理该节点由工作流引擎按 flow_user 名单判权，前端不做本地判断；
 * - 不调用任何业务模块的 approve/reject 接口（业务直批 = 越权入口）；
 * - 业务详情体按 flowCode 从注册表懒加载，新增流程只需在 details/ 下补一个组件并登记。
 */
const emit = defineEmits<{
  /** 任务办理完成（通过或驳回），父组件应刷新待办列表 */
  (e: 'handled'): void;
}>();

const { taskOperating, passTask, rejectTask } = useWorkflowTask();

/** flowCode → 详情组件（与 flow_definition.flow_code 一一对应） */
const DETAIL_LOADERS: Record<string, () => Promise<any>> = {
  perf_received: () => import('./details/ReceivedDetail.vue'),
  commission_apply: () => import('./details/CommissionApplyDetail.vue'),
  perf_adjust: () => import('./details/PerfAdjustDetail.vue'),
  perf_received_adjust: () => import('./details/ReceivedAdjustDetail.vue'),
  bonus_apply: () => import('./details/BonusDetail.vue'),
  payroll_batch: () => import('./details/PayrollBatchDetail.vue'),
  attendance_approval: () => import('./details/AttendanceApprovalDetail.vue'),
  score_approval: () => import('./details/ScoreApprovalDetail.vue'),
  rate_adjust_approval: () => import('./details/RateAdjustApprovalDetail.vue'),
  attendance_rectify: () => import('./details/AttendanceRectifyDetail.vue'),
  perf_refund: () => import('./details/PerfRefundDetail.vue'),
  self_purchase_approval: () => import('./details/SelfPurchaseDetail.vue'),
  reimb_apply: () => import('./details/ReimburseDetail.vue'),
  reimb_void: () => import('./details/ReimburseDetail.vue'),
  referral_apply: () => import('./details/ReferralDetail.vue'),
  referral_void: () => import('./details/ReferralDetail.vue'),
  ledger_check: () => import('./details/LedgerCheckDetail.vue'),
};

const visible = ref(false);
const readOnly = ref(false);
const task = ref<any>(null);
const bodyComponent = ref<Component | null>(null);

/** 报销 / 老客户推荐奖-总监审核节点：通过前必须选择付款账户 */
const payAccounts = ref<ReimbursePayAccount[]>([]);
const payAccountLoading = ref(false);
const selectedPayAccountId = ref<string | number>('');
const showPayAccount = computed(
  () =>
    !readOnly.value &&
    ['reimb_apply', 'referral_apply'].includes(task.value?.flowCode) &&
    String(task.value?.nodeName || '').includes('总监')
);

const loadPayAccounts = async () => {
  selectedPayAccountId.value = '';
  payAccounts.value = [];
  if (!showPayAccount.value || !task.value?.businessId) return;
  payAccountLoading.value = true;
  try {
    payAccounts.value =
      (task.value?.flowCode === 'referral_apply'
        ? await referralApi.payAccounts(task.value.businessId)
        : await reimburseApi.payAccounts(task.value.businessId)) ?? [];
    const defaultAccount = payAccounts.value.find((acc) => acc.defaultAccount);
    selectedPayAccountId.value = defaultAccount?.id ?? payAccounts.value[0]?.id ?? '';
  } catch (e: any) {
    ElMessage.error(e?.message || '付款账户加载失败');
  } finally {
    payAccountLoading.value = false;
  }
};

/** 出纳转账节点：报销 / 推荐奖 */
const cashierKind = computed<'reimburse' | 'referral' | ''>(() => {
  if (readOnly.value) return '';
  const flowCode = task.value?.flowCode;
  const nodeName = String(task.value?.nodeName || '');
  if (!nodeName.includes('出纳')) return '';
  if (flowCode === 'reimb_apply') return 'reimburse';
  if (flowCode === 'referral_apply') return 'referral';
  return '';
});

const cashierLoading = ref(false);
const cashierSubmitting = ref(false);
const cashierDetail = ref<any>(null);
const cashierForm = reactive({
  paymentAccountType: '' as '' | 'CORP' | 'CCB',
  paymentTime: '',
  transactionSerialNo: '',
  voucherOssIds: '',
  remark: ''
});

const cashierAccountLabel = computed(() => {
  const name = cashierDetail.value?.paymentAccountName;
  if (name) return name;
  const type = cashierDetail.value?.paymentAccountType;
  if (type === 'CCB') return '建行私卡';
  if (type === 'CORP') return '对公账户';
  return '—';
});

const cashierAmountLabel = computed(() => {
  const amount = Number(cashierDetail.value?.totalAmount ?? 0);
  return Number.isFinite(amount) ? `¥${amount.toFixed(2)}` : '—';
});

const resetCashierForm = () => {
  cashierLoading.value = false;
  cashierSubmitting.value = false;
  cashierDetail.value = null;
  cashierForm.paymentAccountType = '';
  cashierForm.paymentTime = '';
  cashierForm.transactionSerialNo = '';
  cashierForm.voucherOssIds = '';
  cashierForm.remark = '';
};

const loadCashierContext = async () => {
  if (!cashierKind.value || !task.value?.businessId) return;
  cashierLoading.value = true;
  try {
    const detail =
      cashierKind.value === 'reimburse'
        ? await reimburseApi.detail(task.value.businessId)
        : await referralApi.detail(task.value.businessId);
    cashierDetail.value = detail;
    cashierForm.paymentAccountType =
      detail?.paymentAccountType === 'CORP' || detail?.paymentAccountType === 'CCB'
        ? detail.paymentAccountType
        : '';
  } catch (e: any) {
    ElMessage.error(e?.message || '付款信息加载失败');
  } finally {
    cashierLoading.value = false;
  }
};

/** 业务扩展标题由后端按「类型｜明细…」格式拼装，这里取类型做标题 */
const bizTypeLabel = computed(() => {
  const title = String(task.value?.businessTitle ?? '');
  if (title.includes('｜')) return title.split('｜')[0].trim();
  return task.value?.flowName || '待办';
});

const dialogTitle = computed(() => readOnly.value ? `查看：${bizTypeLabel.value}` : `办理：${bizTypeLabel.value}`);

/** 打开弹窗办理一条待办 */
const open = (row: any) => {
  readOnly.value = false;
  task.value = row;
  resetCashierForm();
  const loader = DETAIL_LOADERS[row?.flowCode as string];
  bodyComponent.value = loader ? defineAsyncComponent(loader) : null;
  visible.value = true;
  loadPayAccounts();
  loadCashierContext();
};

/** 打开弹窗只读查看一条流程（已办/我发起的"查看"按钮共用，不显示通过/驳回按钮） */
const openView = (row: any) => {
  readOnly.value = true;
  task.value = row;
  payAccounts.value = [];
  selectedPayAccountId.value = '';
  resetCashierForm();
  const loader = DETAIL_LOADERS[row?.flowCode as string];
  bodyComponent.value = loader ? defineAsyncComponent(loader) : null;
  visible.value = true;
};

const onPass = async () => {
  if (showPayAccount.value) {
    if (!selectedPayAccountId.value) {
      ElMessage.warning('请选择付款账户');
      return;
    }
    try {
      if (task.value?.flowCode === 'referral_apply') {
        await referralApi.saveAuditAccount(task.value.businessId, selectedPayAccountId.value);
      } else {
        await reimburseApi.saveAuditAccount(task.value.businessId, selectedPayAccountId.value);
      }
    } catch (e: any) {
      ElMessage.error(e?.message || '付款账户保存失败');
      return;
    }
  }
  const ok = await passTask(task.value?.id);
  if (ok) {
    visible.value = false;
    emit('handled');
  }
};

const onReject = async () => {
  const ok = await rejectTask(task.value?.id);
  if (ok) {
    visible.value = false;
    emit('handled');
  }
};

/** 出纳转账：业务接口保存转账信息并同步办理工作流出纳节点 */
const onCashierPaid = async () => {
  if (!cashierForm.paymentTime) {
    ElMessage.warning('请选择转账时间');
    return;
  }
  if (!cashierForm.transactionSerialNo) {
    ElMessage.warning('请填写交易流水号');
    return;
  }
  if (!cashierForm.voucherOssIds) {
    ElMessage.warning('请上传转账凭证');
    return;
  }
  const accountType = cashierForm.paymentAccountType;
  if (accountType !== 'CORP' && accountType !== 'CCB') {
    ElMessage.warning('请选择付款账户');
    return;
  }
  const payload = {
    paymentAccountType: accountType,
    paymentTime: cashierForm.paymentTime,
    transactionSerialNo: cashierForm.transactionSerialNo,
    voucherOssIds: cashierForm.voucherOssIds,
    remark: cashierForm.remark || undefined
  };
  try {
    cashierSubmitting.value = true;
    if (cashierKind.value === 'reimburse') {
      await reimburseApi.confirmPaid(task.value.businessId, payload);
    } else {
      await referralApi.confirmPaid(task.value.businessId, payload);
    }
    ElMessage.success('已确认转账');
    visible.value = false;
    emit('handled');
  } catch (e: any) {
    ElMessage.error(e?.message || '确认转账失败');
  } finally {
    cashierSubmitting.value = false;
  }
};

defineExpose({ open, openView });
</script>

<style lang="scss" scoped>
.task-context {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 12px;
  margin-bottom: 14px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
  font-size: 13px;
  color: var(--el-text-color-regular);

  .ctx-tag {
    flex: 0 0 auto;
  }

  .ctx-node {
    font-weight: 600;
    color: var(--el-color-primary);
  }

  .ctx-sep {
    color: var(--el-text-color-placeholder);
  }
}

.cashier-pay {
  margin-top: 14px;
}

.pay-account-pick {
  padding: 10px 12px;
  margin-top: 14px;
  margin-bottom: 14px;
  border: 1px solid var(--el-color-primary-light-7);
  background: var(--el-color-primary-light-9);
  border-radius: 6px;

  .pick-label {
    margin-bottom: 8px;
    font-weight: 600;

    .req {
      color: var(--el-color-danger);
    }
  }

  .el-radio-group {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
  }

  .pick-radio {
    height: auto;
    margin-right: 0;
  }

  .pick-tip {
    margin-top: 6px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.unsupported {
  .fallback-desc {
    margin-top: 14px;
  }
}
</style>
