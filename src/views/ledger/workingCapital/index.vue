<template>
  <div class="app-container wc-page">
    <el-card shadow="never">
      <div class="query-bar">
        <span class="page-title">流动资金管理表</span>
        <el-date-picker
          v-model="period"
          type="month"
          value-format="YYYY-MM"
          placeholder="归属月"
          :clearable="false"
          style="width: 150px"
          @change="loadReport"
        />
        <el-button type="primary" plain icon="Search" @click="loadReport">生成报表</el-button>
        <div class="flex-1" />
        <span class="as-of">截至 {{ period }} 月末</span>
      </div>
    </el-card>

    <div v-loading="loading">
      <div class="kpi-row">
        <div class="kpi-card primary">
          <span class="kpi-label">期末资金合计</span>
          <span class="kpi-value">{{ money(report?.closingBalance) }}</span>
          <span class="kpi-sub">月初资金 {{ money(report?.openingBalance) }}</span>
        </div>
        <div class="kpi-card income">
          <span class="kpi-label">本月流入</span>
          <span class="kpi-value">{{ money(report?.incomeTotal) }}</span>
          <span class="kpi-sub">含对公 / 建行 / 理房通</span>
        </div>
        <div class="kpi-card expense">
          <span class="kpi-label">本月流出</span>
          <span class="kpi-value">{{ money(report?.expenseTotal) }}</span>
          <span class="kpi-sub">含手续费等全部支出</span>
        </div>
        <div class="kpi-card" :class="(report?.netFlow ?? 0) >= 0 ? 'income' : 'expense'">
          <span class="kpi-label">本月净流入</span>
          <span class="kpi-value">{{ money(report?.netFlow) }}</span>
          <span class="kpi-sub">未匹配流水 {{ report?.unmatchedCount ?? 0 }} 笔</span>
        </div>
      </div>

      <div class="account-row">
        <div v-for="account in report?.accounts || []" :key="account.accountType" class="account-card">
          <div class="account-head">
            <span class="account-dot" :class="account.accountType.toLowerCase()" />
            <span class="account-name">{{ account.accountName }}</span>
            <span class="account-count">{{ account.txCount }} 笔</span>
          </div>
          <div class="account-balance">{{ money(account.balance) }}</div>
          <div class="account-meta">
            <span class="income-text">流入 {{ money(account.income) }}</span>
            <span class="expense-text">流出 {{ money(account.expense) }}</span>
          </div>
          <div class="account-foot">
            <span>净流入 {{ money(account.netFlow) }}</span>
            <span :class="{ 'warn-text': account.unmatchedCount > 0 }">未匹配 {{ account.unmatchedCount }}</span>
          </div>
        </div>
      </div>

      <el-card shadow="never" class="detail-card">
        <el-tabs v-model="activeTab" @tab-change="handleTabChange">
          <el-tab-pane label="资金总览" name="overview">
            <div class="chart-row">
              <div class="chart-box">
                <div class="chart-title">账户资金构成</div>
                <div ref="balanceChartRef" class="chart" />
              </div>
              <div class="chart-box">
                <div class="chart-title">每日资金进出账</div>
                <div ref="dailyChartRef" class="chart" />
              </div>
            </div>
          </el-tab-pane>

          <el-tab-pane label="对公流水" name="corp">
            <el-table v-loading="corpLoading" :data="corpRows" border size="small" max-height="520">
              <el-table-column prop="transactionTime" label="交易时间" width="160" />
              <el-table-column prop="statementNo" label="流水号" width="170" show-overflow-tooltip />
              <el-table-column prop="storeName" label="门店" width="130" show-overflow-tooltip />
              <el-table-column prop="summary" label="摘要" min-width="180" show-overflow-tooltip />
              <el-table-column prop="counterpartyName" label="对方户名" min-width="160" show-overflow-tooltip />
              <el-table-column label="收入" width="120" align="right">
                <template #default="{ row }">{{ money(row.incomeAmount) }}</template>
              </el-table-column>
              <el-table-column label="支出" width="120" align="right">
                <template #default="{ row }">{{ money(row.expenseAmount) }}</template>
              </el-table-column>
              <el-table-column label="余额" width="120" align="right">
                <template #default="{ row }">{{ money(row.balanceAmount) }}</template>
              </el-table-column>
              <el-table-column label="匹配" width="90" align="center">
                <template #default="{ row }">
                  <el-tag :type="matchTagType(row.matchStatus)" size="small">{{ matchLabel(row.matchStatus) }}</el-tag>
                </template>
              </el-table-column>
            </el-table>
            <div class="pager">
              <el-pagination
                v-model:current-page="corpQuery.pageNum"
                :page-size="corpQuery.pageSize"
                :total="corpTotal"
                layout="total, prev, pager, next"
                small
                @current-change="loadCorp(true)"
              />
            </div>
          </el-tab-pane>

          <el-tab-pane label="建行流水" name="ccb">
            <el-table v-loading="ccbLoading" :data="ccbRows" border size="small" max-height="520">
              <el-table-column prop="transactionTime" label="交易时间" width="160" />
              <el-table-column prop="serialNo" label="记账流水号" width="170" show-overflow-tooltip />
              <el-table-column prop="summary" label="摘要" min-width="180" show-overflow-tooltip />
              <el-table-column prop="counterpartyName" label="对方户名" min-width="160" show-overflow-tooltip />
              <el-table-column label="收入" width="120" align="right">
                <template #default="{ row }">{{ money(row.incomeAmount) }}</template>
              </el-table-column>
              <el-table-column label="支出" width="120" align="right">
                <template #default="{ row }">{{ money(row.expenseAmount) }}</template>
              </el-table-column>
              <el-table-column label="余额" width="120" align="right">
                <template #default="{ row }">{{ money(row.balanceAmount) }}</template>
              </el-table-column>
              <el-table-column label="匹配" width="90" align="center">
                <template #default="{ row }">
                  <el-tag :type="matchTagType(row.matchStatus)" size="small">{{ matchLabel(row.matchStatus) }}</el-tag>
                </template>
              </el-table-column>
            </el-table>
            <div class="pager">
              <el-pagination
                v-model:current-page="ccbQuery.pageNum"
                :page-size="ccbQuery.pageSize"
                :total="ccbTotal"
                layout="total, prev, pager, next"
                small
                @current-change="loadCcb(true)"
              />
            </div>
          </el-tab-pane>

          <el-tab-pane label="理房通" name="lf">
            <div class="chart-title">门店资金汇总</div>
            <el-table :data="report?.lfStores || []" border size="small" max-height="240" class="lf-store-table">
              <el-table-column prop="storeName" label="门店" min-width="140" show-overflow-tooltip />
              <el-table-column label="流入" width="130" align="right">
                <template #default="{ row }">{{ money(row.income) }}</template>
              </el-table-column>
              <el-table-column label="流出" width="130" align="right">
                <template #default="{ row }">{{ money(row.expense) }}</template>
              </el-table-column>
              <el-table-column label="净流入" width="130" align="right">
                <template #default="{ row }">{{ money(row.netFlow) }}</template>
              </el-table-column>
              <el-table-column label="期末余额" width="140" align="right">
                <template #default="{ row }">{{ money(row.balance) }}</template>
              </el-table-column>
              <el-table-column prop="txCount" label="笔数" width="80" align="center" />
            </el-table>

            <div class="chart-title">流水明细</div>
            <el-table v-loading="lfLoading" :data="lfRows" border size="small" max-height="400">
              <el-table-column prop="transactionTime" label="交易时间" width="160" />
              <el-table-column prop="storeName" label="门店" width="130" show-overflow-tooltip />
              <el-table-column prop="incomeExpenseType" label="收支" width="70" align="center" />
              <el-table-column label="金额" width="120" align="right">
                <template #default="{ row }">{{ money(row.transactionAmount) }}</template>
              </el-table-column>
              <el-table-column label="余额" width="120" align="right">
                <template #default="{ row }">{{ money(row.accountBalance) }}</template>
              </el-table-column>
              <el-table-column prop="transactionType" label="交易类型" width="120" show-overflow-tooltip />
              <el-table-column prop="businessDesc" label="业务说明" min-width="180" show-overflow-tooltip />
              <el-table-column label="匹配" width="100" align="center">
                <template #default="{ row }">{{ lfMatchLabel(row.matchStatus) }}</template>
              </el-table-column>
            </el-table>
            <div class="pager">
              <el-pagination
                v-model:current-page="lfQuery.pageNum"
                :page-size="lfQuery.pageSize"
                :total="lfTotal"
                layout="total, prev, pager, next"
                small
                @current-change="loadLf(true)"
              />
            </div>
          </el-tab-pane>

          <el-tab-pane label="每日进出账" name="daily">
            <el-table :data="report?.daily || []" border size="small" max-height="560">
              <el-table-column prop="date" label="日期" width="120" />
              <el-table-column label="期初余额" width="140" align="right">
                <template #default="{ row }">{{ money(row.openingBalance) }}</template>
              </el-table-column>
              <el-table-column label="流入" width="130" align="right">
                <template #default="{ row }">{{ money(row.income) }}</template>
              </el-table-column>
              <el-table-column label="流出" width="130" align="right">
                <template #default="{ row }">{{ money(row.expense) }}</template>
              </el-table-column>
              <el-table-column label="净流入" width="130" align="right">
                <template #default="{ row }">{{ money(row.netFlow) }}</template>
              </el-table-column>
              <el-table-column label="日终余额" width="140" align="right">
                <template #default="{ row }">{{ money(row.closingBalance) }}</template>
              </el-table-column>
              <el-table-column prop="txCount" label="笔数" width="90" align="center" />
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </el-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import * as echarts from 'echarts';
import { ledgerApi, type WorkingCapitalReport } from '@/api/panjia/ledger';
import { bankApi, type BankCcbStatement, type BankCorpStatement } from '@/api/panjia/bank';
import { lfApi, type LfStatement } from '@/api/panjia/lf';

defineOptions({ name: 'LedgerWorkingCapital' });

const loading = ref(false);
const period = ref(currentMonth());
const report = ref<WorkingCapitalReport | null>(null);
const activeTab = ref('overview');

const corpLoading = ref(false);
const corpRows = ref<BankCorpStatement[]>([]);
const corpTotal = ref(0);
const corpQuery = reactive({ pageNum: 1, pageSize: 20 });

const ccbLoading = ref(false);
const ccbRows = ref<BankCcbStatement[]>([]);
const ccbTotal = ref(0);
const ccbQuery = reactive({ pageNum: 1, pageSize: 20 });

const lfLoading = ref(false);
const lfRows = ref<LfStatement[]>([]);
const lfTotal = ref(0);
const lfQuery = reactive({ pageNum: 1, pageSize: 20 });

const loaded = reactive({ corp: false, ccb: false, lf: false });

const balanceChartRef = ref<HTMLDivElement>();
const dailyChartRef = ref<HTMLDivElement>();
let balanceChart: echarts.ECharts | undefined;
let dailyChart: echarts.ECharts | undefined;

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function money(value?: number | null) {
  if (value === null || value === undefined) return '-';
  return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function matchLabel(status?: string) {
  if (status === 'MATCHED') return '已匹配';
  if (status === 'IGNORED') return '已忽略';
  return '未匹配';
}

function matchTagType(status?: string) {
  if (status === 'MATCHED') return 'success';
  if (status === 'IGNORED') return 'info';
  return 'warning';
}

function lfMatchLabel(status?: string) {
  if (status === 'MATCHED') return '已匹配';
  if (status === 'TOLERANCE_MATCH') return '容差匹配';
  if (!status) return '-';
  return '差异待处理';
}

async function loadReport() {
  if (!period.value) return;
  loading.value = true;
  try {
    report.value = await ledgerApi.getWorkingCapital(period.value);
    loaded.corp = false;
    loaded.ccb = false;
    loaded.lf = false;
    corpQuery.pageNum = 1;
    ccbQuery.pageNum = 1;
    lfQuery.pageNum = 1;
    await renderCharts();
    if (activeTab.value !== 'overview') {
      handleTabChange(activeTab.value);
    }
  } finally {
    loading.value = false;
  }
}

function handleTabChange(name: string | number) {
  if (name === 'overview') {
    renderCharts();
  } else if (name === 'corp' && !loaded.corp) {
    loadCorp();
  } else if (name === 'ccb' && !loaded.ccb) {
    loadCcb();
  } else if (name === 'lf' && !loaded.lf) {
    loadLf();
  }
}

async function loadCorp(force = false) {
  if (loaded.corp && !force) return;
  corpLoading.value = true;
  try {
    const page = await bankApi.listCorp({
      period: period.value,
      pageNum: corpQuery.pageNum,
      pageSize: corpQuery.pageSize
    });
    corpRows.value = page.rows || [];
    corpTotal.value = page.total || 0;
    loaded.corp = true;
  } finally {
    corpLoading.value = false;
  }
}

async function loadCcb(force = false) {
  if (loaded.ccb && !force) return;
  ccbLoading.value = true;
  try {
    const page = await bankApi.listCcb({
      period: period.value,
      pageNum: ccbQuery.pageNum,
      pageSize: ccbQuery.pageSize
    });
    ccbRows.value = page.rows || [];
    ccbTotal.value = page.total || 0;
    loaded.ccb = true;
  } finally {
    ccbLoading.value = false;
  }
}

async function loadLf(force = false) {
  if (loaded.lf && !force) return;
  lfLoading.value = true;
  try {
    const page = await lfApi.listStatements({
      period: period.value,
      pageNum: lfQuery.pageNum,
      pageSize: lfQuery.pageSize
    });
    lfRows.value = page.rows || [];
    lfTotal.value = page.total || 0;
    loaded.lf = true;
  } finally {
    lfLoading.value = false;
  }
}

async function renderCharts() {
  if (activeTab.value !== 'overview' || !report.value) return;
  await nextTick();
  const data = report.value;

  if (balanceChartRef.value) {
    if (!balanceChart) balanceChart = echarts.init(balanceChartRef.value);
    const accountData = data.accounts
      .filter((item) => Number(item.balance) !== 0)
      .map((item) => ({ name: item.accountName, value: Number(item.balance) }));
    balanceChart.setOption(
      {
        tooltip: {
          trigger: 'item',
          valueFormatter: (value: any) => `¥ ${money(Number(value))}`
        },
        legend: { bottom: 0 },
        series: [
          {
            type: 'pie',
            radius: ['45%', '68%'],
            center: ['50%', '45%'],
            avoidLabelOverlap: true,
            itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
            label: { formatter: '{b}\n{d}%' },
            data: accountData.length ? accountData : [{ name: '暂无余额', value: 1 }]
          }
        ]
      },
      true
    );
  }

  if (dailyChartRef.value) {
    if (!dailyChart) dailyChart = echarts.init(dailyChartRef.value);
    const dates = data.daily.map((item) => item.date.slice(5));
    dailyChart.setOption(
      {
        tooltip: { trigger: 'axis', valueFormatter: (value: any) => `¥ ${money(Number(value))}` },
        legend: { data: ['流入', '流出', '日终余额'], bottom: 0 },
        grid: { left: 12, right: 12, top: 24, bottom: 48, containLabel: true },
        xAxis: { type: 'category', data: dates, axisLabel: { interval: 2 } },
        yAxis: [
          { type: 'value', name: '当日', axisLabel: { formatter: (value: any) => `${value}` } },
          { type: 'value', name: '余额', splitLine: { show: false } }
        ],
        series: [
          { name: '流入', type: 'bar', data: data.daily.map((item) => Number(item.income)), barMaxWidth: 12 },
          { name: '流出', type: 'bar', data: data.daily.map((item) => Number(item.expense)), barMaxWidth: 12 },
          {
            name: '日终余额',
            type: 'line',
            yAxisIndex: 1,
            smooth: true,
            symbol: 'none',
            data: data.daily.map((item) => Number(item.closingBalance))
          }
        ]
      },
      true
    );
  }
}

function handleResize() {
  balanceChart?.resize();
  dailyChart?.resize();
}

onMounted(() => {
  window.addEventListener('resize', handleResize);
  loadReport();
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize);
  balanceChart?.dispose();
  dailyChart?.dispose();
});
</script>

<style scoped>
.wc-page {
  padding: 16px;
}
.query-bar {
  display: flex;
  align-items: center;
  gap: 8px;
}
.page-title {
  font-size: 16px;
  font-weight: 600;
  margin-right: 8px;
}
.flex-1 {
  flex: 1;
}
.as-of {
  font-size: 13px;
  color: #909399;
}
.kpi-row {
  display: flex;
  gap: 12px;
  margin: 12px 0;
}
.kpi-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px 18px;
  border-radius: 8px;
  background: #f6f8fb;
  border-left: 4px solid #c0c4cc;
}
.kpi-card.primary {
  border-left-color: #409eff;
  background: #f2f7ff;
}
.kpi-card.income {
  border-left-color: #1f9d55;
  background: #f1faf4;
}
.kpi-card.expense {
  border-left-color: #c0392b;
  background: #fdf3f2;
}
.kpi-label {
  font-size: 13px;
  color: #606266;
}
.kpi-value {
  font-size: 22px;
  font-weight: 700;
  color: #303133;
  font-variant-numeric: tabular-nums;
}
.kpi-sub {
  font-size: 12px;
  color: #909399;
}
.account-row {
  display: flex;
  gap: 12px;
  margin-bottom: 12px;
}
.account-card {
  flex: 1;
  padding: 16px 18px;
  border-radius: 8px;
  border: 1px solid #e4e7ed;
  background: #fff;
}
.account-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
.account-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #409eff;
}
.account-dot.ccb {
  background: #e6a23c;
}
.account-dot.lf {
  background: #1f9d55;
}
.account-count {
  margin-left: auto;
  font-size: 12px;
  font-weight: 400;
  color: #909399;
}
.account-balance {
  margin: 10px 0 8px;
  font-size: 24px;
  font-weight: 700;
  color: #303133;
  font-variant-numeric: tabular-nums;
}
.account-meta,
.account-foot {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #909399;
}
.account-meta {
  margin-bottom: 6px;
}
.income-text {
  color: #1f9d55;
}
.expense-text {
  color: #c0392b;
}
.warn-text {
  color: #e6a23c;
  font-weight: 600;
}
.detail-card {
  margin-top: 4px;
}
.chart-row {
  display: flex;
  gap: 16px;
}
.chart-box {
  flex: 1;
  min-width: 0;
}
.chart-title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
  margin: 4px 0 8px;
}
.lf-store-table {
  margin-bottom: 16px;
}
.chart {
  height: 320px;
  width: 100%;
}
.pager {
  display: flex;
  justify-content: flex-end;
  padding-top: 10px;
}
</style>
