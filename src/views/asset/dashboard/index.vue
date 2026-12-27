<template>
  <div v-loading="loading" class="app-container asset-dashboard">
    <div class="dashboard-header">
      <div>
        <div class="dashboard-title">门店资产看板</div>
        <div class="dashboard-subtitle">
          统计基准日 {{ data?.asOfDate || '—' }} ｜ 折旧、净值与管理提醒均由资产台账自动汇总
        </div>
      </div>
      <el-button icon="Refresh" :loading="loading" @click="loadDashboard">刷新</el-button>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">资产项数 / 数量</div>
        <div class="kpi-value">{{ data?.itemCount || 0 }} <span class="kpi-unit">项</span> / {{ data?.quantityTotal || 0 }}</div>
        <div class="kpi-desc">覆盖 {{ data?.stores.length || 0 }} 个门店</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">资产总原值</div>
        <div class="kpi-value">¥ {{ formatMoney(data?.totalOriginalValue) }}</div>
        <div class="kpi-desc">购置原值合计</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">账面净值</div>
        <div class="kpi-value primary">¥ {{ formatMoney(data?.totalNetValue) }}</div>
        <div class="kpi-desc">原值 − 累计折旧</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">累计折旧</div>
        <div class="kpi-value">¥ {{ formatMoney(data?.totalAccumulatedDepreciation) }}</div>
        <div class="kpi-desc">净值率 {{ formatPercent(data?.netRate) }}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">押金保证金</div>
        <div class="kpi-value">¥ {{ formatMoney(data?.reminders.depositTotal) }}</div>
        <div class="kpi-desc">押金保证金类资产原值</div>
      </div>
    </div>

    <el-card shadow="never" class="block-card">
      <template #header><span class="card-title">管理提醒</span></template>
      <div class="reminder-grid">
        <div class="reminder-item warning">
          <div class="reminder-count">{{ data?.reminders.warrantySoonCount || 0 }}</div>
          <div class="reminder-label">保修 60 天内到期</div>
        </div>
        <div class="reminder-item danger">
          <div class="reminder-count">{{ data?.reminders.warrantyExpiredCount || 0 }}</div>
          <div class="reminder-label">保修已过期</div>
        </div>
        <div class="reminder-item danger">
          <div class="reminder-count">{{ data?.reminders.overdueInUseCount || 0 }}</div>
          <div class="reminder-label">超年限仍在用</div>
        </div>
        <div class="reminder-item warning">
          <div class="reminder-count">{{ data?.reminders.repairingCount || 0 }}</div>
          <div class="reminder-label">维修中</div>
        </div>
        <div class="reminder-item info">
          <div class="reminder-count">{{ data?.reminders.idleCount || 0 }}</div>
          <div class="reminder-label">闲置待调拨</div>
        </div>
        <div class="reminder-item info">
          <div class="reminder-count">{{ data?.reminders.scrappedCount || 0 }}</div>
          <div class="reminder-label">已报废未处置</div>
        </div>
      </div>
    </el-card>

    <el-row :gutter="12" class="chart-row">
      <el-col :xs="24" :lg="14">
        <el-card shadow="never" class="block-card chart-card">
          <template #header><span class="card-title">分门店资产价值</span></template>
          <div ref="storeChartRef" class="chart chart-lg"></div>
        </el-card>
      </el-col>
      <el-col :xs="24" :lg="10">
        <el-card shadow="never" class="block-card chart-card">
          <template #header><span class="card-title">资产状态分布</span></template>
          <div ref="statusChartRef" class="chart chart-lg"></div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="12" class="chart-row">
      <el-col :xs="24" :lg="10">
        <el-card shadow="never" class="block-card chart-card">
          <template #header><span class="card-title">资产类别结构（按原值）</span></template>
          <div ref="categoryChartRef" class="chart chart-lg"></div>
        </el-card>
      </el-col>
      <el-col :xs="24" :lg="14">
        <el-card shadow="never" class="block-card">
          <template #header><span class="card-title">类别明细</span></template>
          <el-table :data="data?.categories || []" border stripe size="small" height="330">
            <el-table-column label="类别" prop="category" min-width="110" />
            <el-table-column label="项数" prop="itemCount" width="70" align="right" />
            <el-table-column label="原值" width="120" align="right">
              <template #default="{ row }">{{ formatMoney(row.originalValue) }}</template>
            </el-table-column>
            <el-table-column label="净值" width="120" align="right">
              <template #default="{ row }">{{ formatMoney(row.netValue) }}</template>
            </el-table-column>
            <el-table-column label="原值占比" width="90" align="right">
              <template #default="{ row }">{{ formatPercent(row.originalRatio) }}</template>
            </el-table-column>
            <el-table-column label="月折旧" width="100" align="right">
              <template #default="{ row }">{{ formatMoney(row.monthlyDepreciation) }}</template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
    </el-row>

    <el-card shadow="never" class="block-card">
      <template #header><span class="card-title">门店资产汇总</span></template>
      <el-table :data="data?.stores || []" border stripe show-summary :summary-method="storeSummary" size="small">
        <el-table-column label="门店" prop="storeName" min-width="130" />
        <el-table-column label="项数" prop="itemCount" width="80" align="right" />
        <el-table-column label="数量合计" prop="quantityTotal" width="100" align="right" />
        <el-table-column label="资产原值" width="130" align="right">
          <template #default="{ row }">{{ formatMoney(row.originalValue) }}</template>
        </el-table-column>
        <el-table-column label="累计折旧" width="130" align="right">
          <template #default="{ row }">{{ formatMoney(row.accumulatedDepreciation) }}</template>
        </el-table-column>
        <el-table-column label="账面净值" width="130" align="right">
          <template #default="{ row }"><span class="money-strong">{{ formatMoney(row.netValue) }}</span></template>
        </el-table-column>
        <el-table-column label="净值率" width="90" align="right">
          <template #default="{ row }">{{ formatPercent(row.netRate) }}</template>
        </el-table-column>
        <el-table-column label="超年限在用" prop="overdueCount" width="110" align="right">
          <template #default="{ row }">
            <el-tag v-if="row.overdueCount > 0" type="danger" effect="light">{{ row.overdueCount }}</el-tag>
            <span v-else>0</span>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import * as echarts from 'echarts';
import { assetApi } from '@/api/panjia/asset';
import type { AssetDashboard } from '@/api/panjia/asset';

const loading = ref(false);
const data = ref<AssetDashboard | null>(null);
const storeChartRef = ref<HTMLElement>();
const statusChartRef = ref<HTMLElement>();
const categoryChartRef = ref<HTMLElement>();

let storeChart: echarts.ECharts | undefined;
let statusChart: echarts.ECharts | undefined;
let categoryChart: echarts.ECharts | undefined;

const palette = ['#2f6bff', '#36b37e', '#ffab00', '#ff5630', '#6554c0', '#00b8d9', '#ff8b00', '#97a0af', '#c1c7d0'];

async function loadDashboard() {
  loading.value = true;
  try {
    data.value = await assetApi.dashboard();
    await nextTick();
    renderCharts();
  } finally {
    loading.value = false;
  }
}

function renderCharts() {
  if (!data.value) return;
  renderStoreChart();
  renderStatusChart();
  renderCategoryChart();
}

function renderStoreChart() {
  if (!storeChartRef.value) return;
  if (!storeChart) storeChart = echarts.init(storeChartRef.value);
  const stores = data.value?.stores || [];
  storeChart.setOption(
    {
      color: ['#2f6bff', '#36b37e'],
      tooltip: { trigger: 'axis', valueFormatter: (value: any) => `¥ ${formatMoney(Number(value))}` },
      legend: { top: 0, right: 0 },
      grid: { left: 16, right: 16, top: 40, bottom: 8, containLabel: true },
      xAxis: { type: 'category', data: stores.map((item) => item.storeName), axisLabel: { interval: 0, rotate: 15 } },
      yAxis: { type: 'value', axisLabel: { formatter: (value: number) => `${(value / 10000).toFixed(0)}万` } },
      series: [
        { name: '资产原值', type: 'bar', barMaxWidth: 28, data: stores.map((item) => Number(item.originalValue || 0)) },
        { name: '账面净值', type: 'bar', barMaxWidth: 28, data: stores.map((item) => Number(item.netValue || 0)) }
      ]
    },
    true
  );
}

function renderStatusChart() {
  if (!statusChartRef.value) return;
  if (!statusChart) statusChart = echarts.init(statusChartRef.value);
  const statuses = data.value?.statuses || [];
  statusChart.setOption(
    {
      color: palette,
      tooltip: { trigger: 'item', formatter: '{b}：{c} 项（{d}%）' },
      legend: { bottom: 0, left: 'center' },
      series: [
        {
          name: '资产状态',
          type: 'pie',
          radius: ['42%', '68%'],
          center: ['50%', '45%'],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 4, borderColor: '#fff', borderWidth: 2 },
          label: { formatter: '{b}\n{d}%' },
          data: statuses.map((item) => ({ name: item.status, value: item.itemCount }))
        }
      ]
    },
    true
  );
}

function renderCategoryChart() {
  if (!categoryChartRef.value) return;
  if (!categoryChart) categoryChart = echarts.init(categoryChartRef.value);
  const categories = (data.value?.categories || []).filter((item) => Number(item.originalValue) > 0);
  categoryChart.setOption(
    {
      color: palette,
      tooltip: {
        trigger: 'item',
        formatter: (params: any) => `${params.name}：¥ ${formatMoney(params.value)}（${params.percent}%）`
      },
      legend: { bottom: 0, left: 'center', type: 'scroll' },
      series: [
        {
          name: '资产类别',
          type: 'pie',
          radius: ['38%', '64%'],
          center: ['50%', '43%'],
          itemStyle: { borderRadius: 4, borderColor: '#fff', borderWidth: 2 },
          label: { formatter: '{b}\n{d}%' },
          data: categories.map((item) => ({ name: item.category, value: Number(item.originalValue || 0) }))
        }
      ]
    },
    true
  );
}

function storeSummary({ columns, data: rows }: { columns: any[]; data: any[] }) {
  return columns.map((column, index) => {
    if (index === 0) return '合计';
    if (column.property === 'itemCount') return rows.reduce((sum, row) => sum + Number(row.itemCount || 0), 0);
    if (column.property === 'quantityTotal') return rows.reduce((sum, row) => sum + Number(row.quantityTotal || 0), 0);
    if (column.property === 'originalValue') return formatMoney(rows.reduce((sum, row) => sum + Number(row.originalValue || 0), 0));
    if (column.property === 'accumulatedDepreciation') {
      return formatMoney(rows.reduce((sum, row) => sum + Number(row.accumulatedDepreciation || 0), 0));
    }
    if (column.property === 'netValue') return formatMoney(rows.reduce((sum, row) => sum + Number(row.netValue || 0), 0));
    if (column.property === 'overdueCount') return rows.reduce((sum, row) => sum + Number(row.overdueCount || 0), 0);
    return '';
  });
}

function formatMoney(value: number | string | undefined | null) {
  return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatPercent(value: number | string | undefined | null) {
  return `${(Number(value || 0) * 100).toFixed(2)}%`;
}

function handleResize() {
  storeChart?.resize();
  statusChart?.resize();
  categoryChart?.resize();
}

onMounted(async () => {
  await loadDashboard();
  window.addEventListener('resize', handleResize);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize);
  storeChart?.dispose();
  statusChart?.dispose();
  categoryChart?.dispose();
});
</script>

<style scoped>
.asset-dashboard {
  background: transparent;
}

.dashboard-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.dashboard-title {
  font-size: 20px;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.dashboard-subtitle {
  margin-top: 4px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
  margin-bottom: 12px;
}

.kpi-card {
  padding: 16px;
  border-radius: 8px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
}

.kpi-label {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.kpi-value {
  margin-top: 6px;
  font-size: 22px;
  font-weight: 700;
  color: var(--el-text-color-primary);
  white-space: nowrap;
}

.kpi-value.primary {
  color: var(--el-color-primary);
}

.kpi-unit {
  font-size: 13px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

.kpi-desc {
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.block-card {
  margin-bottom: 12px;
}

.card-title {
  font-weight: 600;
}

.reminder-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 12px;
}

.reminder-item {
  padding: 12px 14px;
  border-radius: 8px;
  border-left: 4px solid var(--el-color-info);
  background: var(--el-fill-color-lighter);
}

.reminder-item.warning {
  border-left-color: var(--el-color-warning);
}

.reminder-item.danger {
  border-left-color: var(--el-color-danger);
}

.reminder-item.info {
  border-left-color: var(--el-color-info);
}

.reminder-count {
  font-size: 22px;
  font-weight: 700;
}

.reminder-label {
  margin-top: 2px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.chart-row {
  margin-bottom: 0;
}

.chart {
  width: 100%;
}

.chart-lg {
  height: 330px;
}

.money-strong {
  font-weight: 600;
  color: var(--el-color-primary);
}
</style>
