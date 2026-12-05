<template>
  <div class="app-container ledger-check-page">
    <div class="page-header">
      <div>
        <div class="page-title">收支信息管理</div>
        <div class="page-subtitle">银行流水与业务单据自动复核；出纳核对提交，总监批量审核</div>
      </div>
      <div class="page-actions">
        <el-date-picker
          v-model="period"
          type="month"
          value-format="YYYY-MM"
          placeholder="归属月"
          :clearable="false"
          style="width: 150px"
          @change="handlePeriodChange"
        />
        <el-button icon="Refresh" @click="loadAll">刷新</el-button>
        <el-button
          type="warning"
          plain
          icon="Connection"
          v-hasPermi="['ledger:check:match']"
          :loading="matching"
          @click="handleAutoMatch"
        >
          自动复核匹配
        </el-button>
        <el-button type="primary" icon="Plus" v-hasPermi="['ledger:check:submit']" @click="handleCreate">
          生成核对单
        </el-button>
      </div>
    </div>

    <el-row :gutter="12" class="summary-row">
      <el-col :span="6">
        <el-card shadow="never" class="summary-card">
          <div class="summary-title">对公流水（民生银行）</div>
          <div class="summary-main">
            <span>支出 {{ formatMoney(summary?.corp.expenseAmount) }}</span>
            <span class="sub">收入 {{ formatMoney(summary?.corp.incomeAmount) }}</span>
          </div>
          <div class="summary-foot">
            已匹配 {{ summary?.corp.matchedCount ?? 0 }} 笔
            <el-tag v-if="summary?.corp.unmatchedCount" type="danger" size="small" class="ml8">
              未匹配 {{ summary?.corp.unmatchedCount }} 笔 / {{ formatMoney(summary?.corp.unmatchedAmount) }}
            </el-tag>
            <el-tag v-else type="success" size="small" class="ml8">已全部匹配</el-tag>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="never" class="summary-card">
          <div class="summary-title">建行私卡流水</div>
          <div class="summary-main">
            <span>支出 {{ formatMoney(summary?.ccb.expenseAmount) }}</span>
            <span class="sub">收入 {{ formatMoney(summary?.ccb.incomeAmount) }}</span>
          </div>
          <div class="summary-foot">
            已匹配 {{ summary?.ccb.matchedCount ?? 0 }} 笔
            <el-tag v-if="summary?.ccb.unmatchedCount" type="danger" size="small" class="ml8">
              未匹配 {{ summary?.ccb.unmatchedCount }} 笔 / {{ formatMoney(summary?.ccb.unmatchedAmount) }}
            </el-tag>
            <el-tag v-else type="success" size="small" class="ml8">已全部匹配</el-tag>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="never" class="summary-card">
          <div class="summary-title">已转账业务单据</div>
          <div class="summary-main">
            <span>报销 {{ summary?.reimburse.count ?? 0 }} 笔</span>
            <span class="sub">推荐奖 {{ summary?.referral.count ?? 0 }} 笔</span>
          </div>
          <div class="summary-foot">
            报销 {{ formatMoney(summary?.reimburse.amount) }}
            <span class="sub">｜推荐奖 {{ formatMoney(summary?.referral.amount) }}</span>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="never" class="summary-card">
          <div class="summary-title">复核差异</div>
          <div class="summary-main danger">
            缺流水单据 {{ summary?.missingBankCount ?? 0 }} 笔
          </div>
          <div class="summary-foot">
            建行手续费 {{ summary?.ccb.feeCount ?? 0 }} 笔 / {{ formatMoney(summary?.ccb.feeAmount) }}（并入对应转账成本）
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-card shadow="never" class="detail-card">
      <el-tabs v-model="activeTab">
        <el-tab-pane label="对公流水" name="corp">
          <el-table v-loading="loading" :data="summary?.corp.rows ?? []" border size="small" max-height="440">
            <el-table-column prop="serialNo" label="交易流水号" width="190" show-overflow-tooltip />
            <el-table-column label="交易时间" width="155" align="center">
              <template #default="{ row }">{{ formatTime(row.transactionTime) }}</template>
            </el-table-column>
            <el-table-column prop="summary" label="摘要" min-width="200" show-overflow-tooltip />
            <el-table-column label="收入" width="120" align="right">
              <template #default="{ row }">{{ formatMoney(row.incomeAmount) }}</template>
            </el-table-column>
            <el-table-column label="支出" width="120" align="right">
              <template #default="{ row }">{{ formatMoney(row.expenseAmount) }}</template>
            </el-table-column>
            <el-table-column label="匹配状态" width="140" align="center">
              <template #default="{ row }">
                <el-tag :type="matchTagType(row.matchStatus)" size="small">{{ matchLabel(row.matchStatus) }}</el-tag>
                <span v-if="row.matchBizType" class="biz-type">｜{{ bizLabel(row.matchBizType) }}</span>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="建行流水" name="ccb">
          <el-table v-loading="loading" :data="summary?.ccb.rows ?? []" border size="small" max-height="440">
            <el-table-column prop="serialNo" label="建行记账流水号" width="180" show-overflow-tooltip />
            <el-table-column label="交易时间" width="155" align="center">
              <template #default="{ row }">{{ formatTime(row.transactionTime) }}</template>
            </el-table-column>
            <el-table-column prop="summary" label="摘要" min-width="180" show-overflow-tooltip />
            <el-table-column prop="counterpartyName" label="对方户名" width="150" show-overflow-tooltip />
            <el-table-column label="支出" width="110" align="right">
              <template #default="{ row }">
                <span>{{ formatMoney(row.expenseAmount) }}</span>
                <el-tag v-if="row.feeFlag" type="warning" size="small" class="ml8">手续费</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="匹配状态" width="130" align="center">
              <template #default="{ row }">
                <el-tag :type="matchTagType(row.matchStatus)" size="small">{{ matchLabel(row.matchStatus) }}</el-tag>
                <span v-if="row.matchBizType" class="biz-type">｜{{ bizLabel(row.matchBizType) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="100" align="center">
              <template #default="{ row }">
                <el-button
                  v-if="row.matchStatus === 'UNMATCHED' && !row.feeFlag"
                  link
                  type="primary"
                  v-hasPermi="['ledger:check:match']"
                  @click="openCcbMatch(row)"
                >
                  人工匹配
                </el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="业务单据" name="docs">
          <div class="doc-section-title">报销（已转账，{{ summary?.reimburse.count ?? 0 }} 笔）</div>
          <el-table v-loading="loading" :data="summary?.reimburse.rows ?? []" border size="small" max-height="220">
            <el-table-column prop="docNo" label="报销单号" width="180" show-overflow-tooltip />
            <el-table-column label="金额" width="120" align="right">
              <template #default="{ row }">{{ formatMoney(row.amount) }}</template>
            </el-table-column>
            <el-table-column label="付款账户" width="110" align="center">
              <template #default="{ row }">{{ row.paymentAccountType === 'CORP' ? '对公账户' : '建行私卡' }}</template>
            </el-table-column>
            <el-table-column prop="transactionSerialNo" label="交易流水号" min-width="160" show-overflow-tooltip />
            <el-table-column label="转账时间" width="155" align="center">
              <template #default="{ row }">{{ formatTime(row.paymentTime) }}</template>
            </el-table-column>
            <el-table-column label="银行匹配" width="110" align="center">
              <template #default="{ row }">
                <el-tag :type="row.bankMatched ? 'success' : 'danger'" size="small">
                  {{ row.bankMatched ? '已匹配' : '缺流水' }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>

          <div class="doc-section-title">老客户推荐奖（已转账，{{ summary?.referral.count ?? 0 }} 笔）</div>
          <el-table v-loading="loading" :data="summary?.referral.rows ?? []" border size="small" max-height="220">
            <el-table-column prop="docNo" label="推荐奖单号" width="180" show-overflow-tooltip />
            <el-table-column label="金额" width="120" align="right">
              <template #default="{ row }">{{ formatMoney(row.amount) }}</template>
            </el-table-column>
            <el-table-column label="付款账户" width="110" align="center">
              <template #default="{ row }">{{ row.paymentAccountType === 'CORP' ? '对公账户' : '建行私卡' }}</template>
            </el-table-column>
            <el-table-column prop="transactionSerialNo" label="交易流水号" min-width="160" show-overflow-tooltip />
            <el-table-column label="转账时间" width="155" align="center">
              <template #default="{ row }">{{ formatTime(row.paymentTime) }}</template>
            </el-table-column>
            <el-table-column label="银行匹配" width="110" align="center">
              <template #default="{ row }">
                <el-tag :type="row.bankMatched ? 'success' : 'danger'" size="small">
                  {{ row.bankMatched ? '已匹配' : '缺流水' }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>
      </el-tabs>
    </el-card>

    <el-card shadow="never" class="check-list-card">
      <div class="list-header">
        <span class="list-title">月度核对单</span>
        <div class="flex-1" />
        <el-button
          type="success"
          plain
          v-hasPermi="['ledger:check:audit']"
          :disabled="!selectedChecks.length"
          @click="handleBatchAudit(true)"
        >
          批量通过（{{ selectedChecks.length }}）
        </el-button>
        <el-button
          type="danger"
          plain
          v-hasPermi="['ledger:check:audit']"
          :disabled="!selectedChecks.length"
          @click="handleBatchAudit(false)"
        >
          批量驳回
        </el-button>
      </div>

      <el-table
        v-loading="listLoading"
        :data="checks"
        border
        size="small"
        row-key="id"
        @selection-change="handleSelectionChange"
      >
        <el-table-column type="selection" width="46" align="center" :selectable="canSelect" />
        <el-table-column prop="checkNo" label="核对单号" width="150" show-overflow-tooltip />
        <el-table-column prop="period" label="归属月" width="100" align="center" />
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="checkStatusTag(row.status)" size="small">{{ checkStatusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="对公匹配" width="130" align="center">
          <template #default="{ row }">
            {{ row.corpMatchedCount ?? 0 }} / 未匹配 {{ row.corpUnmatchedCount ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column label="建行匹配" width="130" align="center">
          <template #default="{ row }">
            {{ row.ccbMatchedCount ?? 0 }} / 未匹配 {{ row.ccbUnmatchedCount ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column label="缺流水单据" width="110" align="center">
          <template #default="{ row }">
            <span :class="{ danger: (row.missingBankCount ?? 0) > 0 }">{{ row.missingBankCount ?? 0 }}</span>
          </template>
        </el-table-column>
        <el-table-column label="报销/推荐奖" width="140" align="center">
          <template #default="{ row }">{{ row.reimburseCount ?? 0 }} / {{ row.referralCount ?? 0 }}</template>
        </el-table-column>
        <el-table-column label="提交人/时间" width="180" align="center">
          <template #default="{ row }">
            <span v-if="row.submitterName">{{ row.submitterName }}</span>
            <div class="sub">{{ formatTime(row.submitTime) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="审核人/时间" width="180" align="center">
          <template #default="{ row }">
            <span v-if="row.auditorName">{{ row.auditorName }}</span>
            <div class="sub">{{ formatTime(row.auditTime) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="110" align="center" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="row.status === 'DRAFT' || row.status === 'REJECTED'"
              link
              type="primary"
              v-hasPermi="['ledger:check:submit']"
              @click="handleSubmit(row)"
            >
              提交审核
            </el-button>
            <span v-else-if="row.auditRemark" class="sub">{{ row.auditRemark }}</span>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="当前月份暂无核对单，请点击生成核对单" />
        </template>
      </el-table>
    </el-card>

    <!-- 建行流水人工匹配 -->
    <el-dialog v-model="matchVisible" title="建行流水人工匹配" width="640px" destroy-on-close>
      <el-descriptions :column="2" border size="small" class="match-info">
        <el-descriptions-item label="流水号">{{ matchRow?.serialNo }}</el-descriptions-item>
        <el-descriptions-item label="交易时间">{{ formatTime(matchRow?.transactionTime) }}</el-descriptions-item>
        <el-descriptions-item label="摘要">{{ matchRow?.summary || '—' }}</el-descriptions-item>
        <el-descriptions-item label="支出金额">{{ formatMoney(matchRow?.expenseAmount) }}</el-descriptions-item>
      </el-descriptions>

      <el-empty v-if="!candidates.length" description="没有金额一致的已转账建行私卡单据" />
      <el-radio-group v-else v-model="selectedDoc" class="candidate-list">
        <el-radio v-for="doc in candidates" :key="`${doc.bizType}-${doc.id}`" :value="`${doc.bizType}-${doc.id}`">
          <span class="candidate-line">
            <el-tag size="small" :type="doc.bizType === 'REIMBURSE' ? 'primary' : 'success'">
              {{ doc.bizType === 'REIMBURSE' ? '报销' : '推荐奖' }}
            </el-tag>
            {{ doc.docNo }}｜{{ formatMoney(doc.amount) }}｜{{ formatTime(doc.paymentTime) }}
          </span>
        </el-radio>
      </el-radio-group>

      <template #footer>
        <el-button @click="matchVisible = false">取消</el-button>
        <el-button type="primary" :loading="matching" :disabled="!selectedDoc" @click="submitCcbMatch">
          确认匹配
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { checkApi } from '@/api/panjia/check';
import type { BankRow, CheckSummary, DocRow, LedgerCheck } from '@/api/panjia/check';

defineOptions({ name: 'LedgerCheck' });

const period = ref(currentMonth());
const loading = ref(false);
const listLoading = ref(false);
const matching = ref(false);
const summary = ref<CheckSummary | null>(null);
const checks = ref<LedgerCheck[]>([]);
const selectedChecks = ref<LedgerCheck[]>([]);
const activeTab = ref('corp');
const query = reactive({ pageNum: 1, pageSize: 20 });

const matchVisible = ref(false);
const matchRow = ref<BankRow | null>(null);
const candidates = ref<DocRow[]>([]);
const selectedDoc = ref('');

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

const formatMoney = (value?: number | null) => {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num.toFixed(2) : '0.00';
};

const formatTime = (value?: string) => (value ? String(value).replace('T', ' ').slice(0, 19) : '—');

const matchLabel = (status?: string) => {
  if (status === 'MATCHED') return '已匹配';
  if (status === 'IGNORED') return '已忽略';
  return '未匹配';
};

const matchTagType = (status?: string) => {
  if (status === 'MATCHED') return 'success';
  if (status === 'IGNORED') return 'info';
  return 'danger';
};

const bizLabel = (type?: string) => {
  if (type === 'REIMBURSE') return '报销';
  if (type === 'REFERRAL') return '推荐奖';
  return type || '';
};

const checkStatusLabel = (status?: string) => {
  const map: Record<string, string> = {
    DRAFT: '核对中',
    SUBMITTED: '待审核',
    APPROVED: '已审核',
    REJECTED: '已驳回'
  };
  return map[status ?? ''] ?? status ?? '';
};

const checkStatusTag = (status?: string) => {
  if (status === 'SUBMITTED') return 'warning';
  if (status === 'APPROVED') return 'success';
  if (status === 'REJECTED') return 'danger';
  return 'info';
};

async function loadSummary() {
  loading.value = true;
  try {
    summary.value = await checkApi.summary(period.value);
  } catch (e: any) {
    ElMessage.error(e?.message || '收支复核数据加载失败');
  } finally {
    loading.value = false;
  }
}

async function loadList() {
  listLoading.value = true;
  try {
    const res = await checkApi.list({ ...query, period: period.value || undefined });
    checks.value = res?.rows ?? [];
  } catch (e: any) {
    ElMessage.error(e?.message || '核对单加载失败');
  } finally {
    listLoading.value = false;
  }
}

function loadAll() {
  selectedChecks.value = [];
  loadSummary();
  loadList();
}

function handlePeriodChange() {
  loadAll();
}

async function handleAutoMatch() {
  matching.value = true;
  try {
    const count = await checkApi.autoMatch(period.value);
    ElMessage.success(count > 0 ? `自动匹配成功 ${count} 笔对公流水` : '没有可自动匹配的对公流水');
    await loadSummary();
  } catch (e: any) {
    ElMessage.error(e?.message || '自动复核失败');
  } finally {
    matching.value = false;
  }
}

async function handleCreate() {
  try {
    await checkApi.create(period.value);
    ElMessage.success('核对单已生成，请核对后提交');
    loadAll();
  } catch (e: any) {
    ElMessage.error(e?.message || '生成核对单失败');
  }
}

async function handleSubmit(row: any) {
  try {
    await ElMessageBox.confirm(`确认提交 ${row.checkNo} 给总监审核？`, '提交核对单', {
      type: 'warning',
      confirmButtonText: '确认提交',
      cancelButtonText: '取消'
    });
  } catch {
    return;
  }
  try {
    await checkApi.submit(row.id);
    ElMessage.success('已提交总监审核');
    loadAll();
  } catch (e: any) {
    ElMessage.error(e?.message || '提交失败');
  }
}

function handleSelectionChange(rows: LedgerCheck[]) {
  selectedChecks.value = rows;
}

function canSelect(row: LedgerCheck) {
  return row.status === 'SUBMITTED';
}

async function handleBatchAudit(approve: boolean) {
  if (!selectedChecks.value.length) {
    ElMessage.warning('请勾选待审核的核对单');
    return;
  }
  let remark = '';
  try {
    const result = await ElMessageBox.prompt(
      approve ? '确认批量审核通过？通过后将补齐报销成本到部门收支表。' : '请输入驳回原因',
      approve ? '批量通过' : '批量驳回',
      {
        type: approve ? 'success' : 'warning',
        confirmButtonText: approve ? '确认通过' : '确认驳回',
        cancelButtonText: '取消',
        inputValidator: approve ? undefined : (value) => (value && value.trim() ? true : '驳回原因不能为空')
      }
    );
    remark = result.value || '';
  } catch {
    return;
  }
  try {
    const count = await checkApi.batchAudit({
      ids: selectedChecks.value.map((row) => row.id),
      approve,
      remark: remark.trim() || undefined
    });
    ElMessage.success(`已${approve ? '通过' : '驳回'} ${count} 笔核对单`);
    loadAll();
  } catch (e: any) {
    ElMessage.error(e?.message || '批量审核失败');
  }
}

async function openCcbMatch(row: any) {
  matchRow.value = row;
  selectedDoc.value = '';
  matchVisible.value = true;
  matching.value = true;
  try {
    candidates.value = await checkApi.ccbCandidates(row.id);
  } catch (e: any) {
    candidates.value = [];
    ElMessage.error(e?.message || '候选单据加载失败');
  } finally {
    matching.value = false;
  }
}

async function submitCcbMatch() {
  if (!matchRow.value || !selectedDoc.value) return;
  const [bizType, bizId] = selectedDoc.value.split('-');
  matching.value = true;
  try {
    await checkApi.ccbMatch({
      statementId: matchRow.value.id,
      bizType: bizType as 'REIMBURSE' | 'REFERRAL',
      bizId
    });
    ElMessage.success('匹配成功');
    matchVisible.value = false;
    await loadSummary();
  } catch (e: any) {
    ElMessage.error(e?.message || '匹配失败');
  } finally {
    matching.value = false;
  }
}

onMounted(loadAll);
</script>

<style scoped lang="scss">
.ledger-check-page {
  .page-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 14px;
  }

  .page-title {
    font-size: 18px;
    font-weight: 600;
  }

  .page-subtitle {
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .page-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .summary-row {
    margin-bottom: 4px;
  }

  .summary-card {
    margin-bottom: 12px;
  }

  .summary-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--el-text-color-secondary);
    margin-bottom: 8px;
  }

  .summary-main {
    font-size: 16px;
    font-weight: 600;
    display: flex;
    gap: 10px;

    &.danger {
      color: var(--el-color-danger);
    }
  }

  .summary-foot {
    margin-top: 8px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .sub {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    font-weight: 400;
  }

  .ml8 {
    margin-left: 8px;
  }

  .danger {
    color: var(--el-color-danger);
    font-weight: 600;
  }

  .detail-card {
    margin-bottom: 12px;
  }

  .biz-type {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .doc-section-title {
    margin: 10px 0 8px;
    font-size: 13px;
    font-weight: 600;
  }

  .list-header {
    display: flex;
    align-items: center;
    margin-bottom: 10px;
  }

  .list-title {
    font-size: 15px;
    font-weight: 600;
  }

  .flex-1 {
    flex: 1;
  }

  .match-info {
    margin-bottom: 12px;
  }

  .candidate-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .candidate-line {
    font-size: 13px;
  }
}
</style>
