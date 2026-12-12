<template>
  <div class="m-page">
    <div class="m-filter">
      <input v-model="period" type="month" @change="load" />
      <button type="button" @click="load">刷新</button>
    </div>

    <div class="m-filter m-filter-extra">
      <select v-model="bizType" @change="load">
        <option value="">全部类型</option>
        <option v-for="item in bizTypes" :key="item" :value="item">{{ item }}</option>
      </select>
      <input v-model="keyword" type="search" placeholder="合同号/订单号" @keyup.enter="load" />
    </div>

    <div v-if="loading" class="m-tip">加载中…</div>
    <div v-else-if="!rows.length" class="m-empty">{{ period || '全部期间' }} 暂无新签业绩</div>

    <div v-for="row in rows" :key="`${row.contractNo}-${row.orderNo || ''}-${row.period || ''}`" class="m-card">
      <div class="m-card-head">
        <span>{{ bizNo(row) }}</span>
        <span class="m-tag" :class="statusTone(row)">{{ statusLabel(row) }}</span>
      </div>

      <div class="m-hero">
        <span class="m-hero-num">{{ formatMoney(row.amount) }}</span>
        <span class="m-hero-unit">新签业绩（元）</span>
      </div>
      <div class="m-converted">计薪业绩（折算）：{{ formatMoney(row.convertedAmount) }}</div>

      <div class="m-info">
        <label>期间 / 类型</label>
        <b>{{ row.period || '—' }} · {{ row.bizType || '—' }}</b>
      </div>
      <div class="m-info">
        <label>合同号 / 订单号</label>
        <b>{{ row.contractNo || '—' }}<template v-if="row.orderNo"> / {{ row.orderNo }}</template></b>
      </div>
      <div v-if="row.propertyAddress" class="m-foot">{{ row.propertyAddress }}</div>

      <div v-if="canAdjustRow(row)" class="m-actions">
        <button type="button" class="m-action" @click="openAdjust(row)">调整</button>
        <button type="button" class="m-action" @click="openOffset(row)">冲正</button>
      </div>
    </div>

    <div v-if="rows.length" class="m-more">
      {{ loadingMore ? '加载中…' : finished ? '没有更多了' : '上滑加载更多' }}
    </div>

    <!-- 业绩调整 -->
    <div v-if="adjustInfo" class="m-mask" @click.self="closeAdjust">
      <div class="m-sheet">
        <div class="m-sheet-head">
          <div>
            <p class="m-sheet-title">业绩调整</p>
            <p class="m-sheet-sub">{{ bizNo(adjustInfo) }}</p>
          </div>
          <button type="button" class="m-sheet-close" @click="closeAdjust">×</button>
        </div>

        <div class="m-sheet-body">
          <div class="m-form-row">
            <label>调整类型</label>
            <select v-model="adjustType">
              <option value="AMOUNT">业绩调整（总额不变）</option>
              <option value="DEDUCT">业绩扣减（总额减少）</option>
              <option value="INCREASE">业绩增加（总额增加）</option>
            </select>
          </div>

          <div v-if="adjustLoading" class="m-tip">加载中…</div>
          <div v-else-if="!adjustRows.length" class="m-empty">暂无可调整明细</div>
          <div v-else class="m-edit-list">
            <div v-for="item in adjustRows" :key="item.factId" class="m-edit-row">
              <div class="m-edit-name">
                <b>{{ item.employeeName || '—' }}</b>
                <span>{{ item.roleType || '—' }}</span>
              </div>
              <div class="m-edit-amount">
                <span class="m-edit-origin">原 {{ formatMoney(item.amount) }}</span>
                <input v-model.number="item.targetAmount" type="number" step="0.01" inputmode="decimal" />
              </div>
            </div>
          </div>

          <div v-if="adjustRows.length" class="m-summary">
            <span>调整前 {{ formatMoney(adjustOriginalTotal) }}</span>
            <span>调整后 {{ formatMoney(adjustTargetTotal) }}</span>
            <span :class="adjustDelta < 0 ? 'm-down' : 'm-up'">
              {{ adjustDelta >= 0 ? '+' : '' }}{{ formatMoney(adjustDelta) }}
            </span>
          </div>

          <div class="m-form-row">
            <label>调整原因</label>
            <input v-model="adjustReason" type="text" placeholder="选填，默认业绩调整" maxlength="100" />
          </div>
        </div>

        <div class="m-sheet-foot">
          <button type="button" class="m-btn-plain" :disabled="adjustSubmitting" @click="closeAdjust">取消</button>
          <button type="button" class="m-btn-primary" :disabled="adjustSubmitting || !adjustRows.length" @click="submitAdjust">
            提交审批
          </button>
        </div>
      </div>
    </div>

    <!-- 业绩冲正 -->
    <div v-if="offsetInfo" class="m-mask" @click.self="closeOffset">
      <div class="m-sheet">
        <div class="m-sheet-head">
          <div>
            <p class="m-sheet-title">业绩冲正 / 补录</p>
            <p class="m-sheet-sub">{{ bizNo(offsetInfo) }}</p>
          </div>
          <button type="button" class="m-sheet-close" @click="closeOffset">×</button>
        </div>

        <div class="m-sheet-body">
          <div class="m-form-row">
            <label>冲正期间 <span class="m-required">*</span></label>
            <input v-model="offsetPeriod" type="month" />
          </div>

          <div class="m-form-row">
            <label>冲正金额合计</label>
            <input
              v-model.number="offsetTotalInput"
              type="number"
              step="0.01"
              inputmode="decimal"
              placeholder="正数补录 / 负数冲正"
              @input="onOffsetTotalInput"
            />
          </div>
          <div class="m-form-tip">录入合计后按现有业绩占比自动平分，可逐行微调</div>

          <div v-if="offsetLoading" class="m-tip">加载中…</div>
          <div v-else-if="!offsetRows.length" class="m-empty">暂无可冲正明细</div>
          <div v-else class="m-edit-list">
            <div v-for="item in offsetRows" :key="item.factId" class="m-edit-row">
              <div class="m-edit-name">
                <b>{{ item.employeeName || '—' }}</b>
                <span>{{ item.roleType || '—' }} · 当前 {{ formatMoney(item.amount) }}</span>
              </div>
              <div class="m-edit-amount">
                <input
                  v-model.number="item.offsetAmount"
                  type="number"
                  step="0.01"
                  inputmode="decimal"
                  placeholder="冲正金额"
                  @input="onOffsetRowInput"
                />
              </div>
            </div>
          </div>

          <div class="m-form-row">
            <label>冲正原因</label>
            <input v-model="offsetReason" type="text" placeholder="选填，默认业绩冲正" maxlength="100" />
          </div>
        </div>

        <div class="m-sheet-foot">
          <button type="button" class="m-btn-plain" :disabled="offsetSubmitting" @click="closeOffset">取消</button>
          <button type="button" class="m-btn-primary" :disabled="offsetSubmitting || !offsetRows.length" @click="submitOffset">
            提交审批
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts" name="MobilePerfManage">
import { computed, onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import {
  performanceApi,
  type AdjustCreateForm,
  type PerformanceManageContract,
  type PerformanceManageRow
} from '@/api/panjia/performance';
import { useScrollPagedList } from '@/hooks/useScrollPagedList';
import { useUserStore } from '@/store/modules/user';
import { checkPermi } from '@/utils/permission';
import { resolveBizNo } from '@/utils/panjiaBiz';
import { currentMonth, formatMoney } from '../utils';

const userStore = useUserStore();
const isAgent = computed(() => userStore.roles.includes('agent'));
// 调整/冲正均走 createAdjust（perf:adjust:add）
const hasAdjustPerm = computed(() => checkPermi(['perf:adjust:add']));

const period = ref(currentMonth());
const bizType = ref('');
const keyword = ref('');
const bizTypes = ref<string[]>([]);

const { rows, loading, loadingMore, finished, reload: load } = useScrollPagedList<PerformanceManageContract>(
  async (pageNum, pageSize) => {
    const res: any = await performanceApi.listManageByContract({
      period: period.value,
      factType: 'PERF_EXPECT',
      bizType: bizType.value || undefined,
      keyword: keyword.value.trim() || undefined,
      factStatus: 'ALL',
      pageNum,
      pageSize
    });
    const list: string[] = res.data?.bizTypes ?? [];
    bizTypes.value = list;
    if (bizType.value && !list.includes(bizType.value)) bizType.value = '';
    return {
      rows: res.data?.rows ?? [],
      total: res.data?.total ?? 0
    };
  }
);

const bizNo = (row: PerformanceManageContract) =>
  resolveBizNo(row.bizType, row.contractNo, row.orderNo) || '—';

const statusLabel = (row: PerformanceManageContract) => {
  if (row.factStatus === 'VOIDED') return '已作废';
  if (row.refunded) return '已退单';
  if (row.adjustPending) return '调整审批中';
  return '有效';
};

const statusTone = (row: PerformanceManageContract) => {
  if (row.factStatus === 'VOIDED') return 'm-tag-gray';
  if (row.refunded) return 'm-tag-red';
  if (row.adjustPending) return 'm-tag-orange';
  return 'm-tag-green';
};

const canAdjustRow = (row: PerformanceManageContract) =>
  hasAdjustPerm.value && !isAgent.value && row.factStatus !== 'VOIDED';

const loadDetails = async (row: PerformanceManageContract): Promise<PerformanceManageRow[]> => {
  const res: any = await performanceApi.listManageContractDetails({
    period: row.period || period.value,
    factType: 'PERF_EXPECT',
    contractNos: row.contractNo,
    orderNos: row.orderNo
  });
  return (res.data ?? []).filter(
    (item: PerformanceManageRow) =>
      item.factStatus !== 'VOIDED' &&
      item.id != null &&
      (!row.period || !period.value || item.period === (row.period || period.value))
  );
};

// ==================== 业绩调整 ====================
interface AdjustEditRow {
  factId: string;
  employeeName: string;
  roleType?: string;
  amount: number;
  targetAmount: number;
}

const adjustInfo = ref<PerformanceManageContract | null>(null);
const adjustLoading = ref(false);
const adjustSubmitting = ref(false);
const adjustType = ref<'AMOUNT' | 'DEDUCT' | 'INCREASE'>('AMOUNT');
const adjustReason = ref('');
const adjustRows = ref<AdjustEditRow[]>([]);

const adjustOriginalTotal = computed(() =>
  round2(adjustRows.value.reduce((sum, item) => sum + num(item.amount), 0))
);
const adjustTargetTotal = computed(() =>
  round2(adjustRows.value.reduce((sum, item) => sum + num(item.targetAmount), 0))
);
const adjustDelta = computed(() => round2(adjustTargetTotal.value - adjustOriginalTotal.value));

const openAdjust = async (row: PerformanceManageContract) => {
  adjustInfo.value = row;
  adjustType.value = 'AMOUNT';
  adjustReason.value = '';
  adjustRows.value = [];
  adjustLoading.value = true;
  try {
    const details = await loadDetails(row);
    adjustRows.value = details.map((item) => ({
      factId: String(item.id),
      employeeName: item.employeeName || '',
      roleType: item.roleType || item.roleName,
      amount: num(item.amount),
      targetAmount: num(item.amount)
    }));
    if (!adjustRows.value.length) ElMessage.warning('该合同在所选期间暂无可调整明细');
  } catch (e: any) {
    ElMessage.error(e?.message || '明细加载失败');
  } finally {
    adjustLoading.value = false;
  }
};

const closeAdjust = () => {
  adjustInfo.value = null;
  adjustRows.value = [];
  adjustReason.value = '';
};

const submitAdjust = async () => {
  if (!adjustInfo.value) return;
  const changed = adjustRows.value.some((item) => Math.abs(num(item.targetAmount) - num(item.amount)) >= 0.005);
  if (!changed) {
    ElMessage.warning('无任何业绩变动，无需调整');
    return;
  }
  const delta = adjustDelta.value;
  if (adjustType.value === 'AMOUNT' && Math.abs(delta) >= 0.005) {
    ElMessage.warning('业绩调整必须保证调整后合同金额不变');
    return;
  }
  if (adjustType.value === 'DEDUCT' && delta >= 0) {
    ElMessage.warning('业绩扣减要求调整后合同金额必须小于原金额');
    return;
  }
  if (adjustType.value === 'INCREASE' && delta <= 0) {
    ElMessage.warning('业绩增加要求调整后合同金额必须大于原金额');
    return;
  }

  const form: AdjustCreateForm = {
    adjustType: adjustType.value,
    period: adjustInfo.value.period || period.value,
    factType: 'PERF_EXPECT',
    contractNo: adjustInfo.value.contractNo,
    orderNo: adjustInfo.value.orderNo,
    reason: adjustReason.value.trim() || '业绩调整',
    detailTargets: adjustRows.value.map((item) => ({
      factId: item.factId,
      targetAmount: round2(num(item.targetAmount))
    })),
    targetAmount: adjustTargetTotal.value
  };

  adjustSubmitting.value = true;
  try {
    await performanceApi.createAdjust(form);
    ElMessage.success('调整已提交审批');
    closeAdjust();
    await load();
  } catch (e: any) {
    ElMessage.error(e?.message || '提交失败');
  } finally {
    adjustSubmitting.value = false;
  }
};

// ==================== 业绩冲正 ====================
interface OffsetEditRow {
  factId: string;
  employeeId: string;
  employeeCode?: string;
  employeeName: string;
  deptName?: string;
  roleType: string;
  roleName?: string;
  shareRatio?: number;
  amount: number;
  offsetAmount: number | null;
}

const offsetInfo = ref<PerformanceManageContract | null>(null);
const offsetLoading = ref(false);
const offsetSubmitting = ref(false);
const offsetPeriod = ref(currentMonth());
const offsetTotalInput = ref<number | null>(null);
const offsetReason = ref('');
const offsetRows = ref<OffsetEditRow[]>([]);

const openOffset = async (row: PerformanceManageContract) => {
  offsetInfo.value = row;
  offsetPeriod.value = currentMonth();
  offsetTotalInput.value = null;
  offsetReason.value = '';
  offsetRows.value = [];
  offsetLoading.value = true;
  try {
    const details = await loadDetails(row);
    offsetRows.value = details.map((item) => ({
      factId: String(item.id),
      employeeId: String(item.employeeId),
      employeeCode: item.employeeCode,
      employeeName: item.employeeName || '',
      deptName: item.deptPath,
      roleType: item.roleType || '合作人',
      roleName: item.roleName,
      shareRatio: item.shareRatio,
      amount: num(item.amount),
      offsetAmount: null
    }));
    if (!offsetRows.value.length) ElMessage.warning('该合同在所选期间暂无可冲正明细');
  } catch (e: any) {
    ElMessage.error(e?.message || '明细加载失败');
  } finally {
    offsetLoading.value = false;
  }
};

const closeOffset = () => {
  offsetInfo.value = null;
  offsetRows.value = [];
  offsetTotalInput.value = null;
  offsetReason.value = '';
};

/** 录入冲正合计：按现有业绩占比自动分摊到各行 */
const onOffsetTotalInput = () => {
  const total = round2(num(offsetTotalInput.value));
  const parts = allocateByAmount(
    offsetRows.value.map((item) => item.amount),
    total
  );
  offsetRows.value.forEach((item, index) => {
    item.offsetAmount = parts[index] ?? 0;
  });
};

/** 行手动编辑：同步更新合计输入框 */
const onOffsetRowInput = () => {
  offsetTotalInput.value = round2(
    offsetRows.value.reduce((sum, item) => sum + num(item.offsetAmount), 0)
  );
};

const submitOffset = async () => {
  if (!offsetInfo.value) return;
  if (!offsetPeriod.value) {
    ElMessage.warning('请选择冲正期间');
    return;
  }
  const items = offsetRows.value
    .filter((item) => item.offsetAmount != null && Math.abs(num(item.offsetAmount)) >= 0.005)
    .map((item) => ({
      employeeId: item.employeeId,
      roleType: item.roleType || '合作人',
      roleName: item.roleName,
      amount: round2(num(item.offsetAmount)),
      factId: item.factId,
      employeeCode: item.employeeCode,
      deptName: item.deptName,
      shareRatio: item.shareRatio,
      originalAmount: round2(num(item.amount))
    }));
  if (!items.length) {
    ElMessage.warning('请至少录入一行冲正金额');
    return;
  }

  offsetSubmitting.value = true;
  try {
    await performanceApi.createAdjust({
      adjustType: 'MANUAL_OFFSET',
      contractNo: offsetInfo.value.contractNo,
      orderNo: offsetInfo.value.orderNo,
      factType: 'PERF_EXPECT',
      period: offsetPeriod.value,
      reason: offsetReason.value.trim() || '业绩冲正',
      offsetItems: items
    });
    ElMessage.success('冲正已提交审批');
    closeOffset();
    await load();
  } catch (e: any) {
    ElMessage.error(e?.message || '提交失败');
  } finally {
    offsetSubmitting.value = false;
  }
};

// ==================== 工具 ====================
function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** 等比分摊（与后端 / 电脑端冲正弹窗口径一致） */
function allocateByAmount(amounts: number[], deltaTotal: number): number[] {
  const count = amounts.length;
  if (!count) return [];
  const delta = round2(deltaTotal);
  if (Math.abs(delta) < 0.005) return amounts.map(() => 0);
  const total = round2(amounts.reduce((sum, value) => sum + value, 0));
  if (Math.abs(total) < 0.005) {
    const base = Math.round((delta / count) * 100) / 100;
    const parts = amounts.map(() => base);
    parts[0] = round2(parts[0] + round2(delta - round2(base * count)));
    return parts;
  }
  const parts = amounts.map((value) => round2((Math.round((value / total) * 1e8) / 1e8) * delta));
  const diff = round2(delta - parts.reduce((sum, value) => sum + value, 0));
  if (Math.abs(diff) > 0.004) {
    let maxIndex = 0;
    let maxAbs = -1;
    parts.forEach((value, index) => {
      const abs = Math.abs(value);
      if (abs > maxAbs) {
        maxAbs = abs;
        maxIndex = index;
      }
    });
    parts[maxIndex] = round2(parts[maxIndex] + diff);
  }
  return parts;
}

onMounted(load);
</script>

<style scoped>
.m-filter-extra {
  margin-top: 8px;
}

.m-converted {
  margin-top: 2px;
  font-size: 12px;
  color: #909399;
}

.m-tag-gray {
  color: #909399;
  background: #f4f4f5;
}

.m-tag-red {
  color: #f56c6c;
  background: #fef0f0;
}

.m-tag-orange {
  color: #e6a23c;
  background: #fdf6ec;
}

.m-tag-green {
  color: #67c23a;
  background: #f0f9eb;
}

.m-actions {
  display: flex;
  gap: 10px;
  margin-top: 12px;
}

.m-action {
  flex: 1;
  height: 34px;
  font-size: 14px;
  color: #409eff;
  background: #ecf5ff;
  border: 1px solid #b3d8ff;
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

.m-required {
  color: #f56c6c;
}

.m-form-tip {
  margin: -6px 0 12px;
  font-size: 12px;
  color: #909399;
}

.m-edit-list {
  margin-bottom: 10px;
}

.m-edit-row {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  padding: 9px 0;
  border-bottom: 1px solid #f0f2f5;
}

.m-edit-name {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;

  b {
    font-size: 14px;
    font-weight: 500;
  }

  span {
    font-size: 12px;
    color: #909399;
  }
}

.m-edit-amount {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;

  input {
    width: 110px;
    height: 32px;
    padding: 0 8px;
    font-size: 14px;
    text-align: right;
    background: #f5f7fa;
    border: 1px solid #e4e7ed;
    border-radius: 8px;
    box-sizing: border-box;
    outline: none;
  }
}

.m-edit-origin {
  font-size: 12px;
  color: #909399;
}

.m-summary {
  display: flex;
  gap: 14px;
  justify-content: flex-end;
  padding: 8px 0 12px;
  font-size: 12px;
  color: #606266;
}

.m-up {
  color: #67c23a;
}

.m-down {
  color: #f56c6c;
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
