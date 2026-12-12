<template>
  <div class="app-container biz-page">
    <el-card shadow="never">
      <div class="query-bar">
        <span class="page-title">业务分析看板</span>
        <el-date-picker
          v-model="period"
          type="month"
          value-format="YYYY-MM"
          placeholder="归属月"
          :clearable="false"
          style="width: 150px"
          @change="loadReport"
        />
        <el-button type="primary" plain icon="Search" @click="loadReport">生成分析</el-button>
        <div class="flex-1" />
        <span class="as-of">新签业绩口径 · {{ period }}</span>
      </div>
    </el-card>

    <div v-loading="loading">
      <div class="kpi-row">
        <div class="kpi-card primary">
          <span class="kpi-label">成交单量</span>
          <span class="kpi-value">{{ report?.orderCount ?? 0 }}</span>
          <span class="kpi-sub" :class="momentumClass(report?.orderChange)">环比 {{ signed(report?.orderChange) }} 单</span>
        </div>
        <div class="kpi-card income">
          <span class="kpi-label">新签业绩</span>
          <span class="kpi-value">{{ money(report?.performance) }}</span>
          <span class="kpi-sub" :class="momentumClass(report?.performanceMom)">环比 {{ pct(report?.performanceMom) }}</span>
        </div>
        <div class="kpi-card profit">
          <span class="kpi-label">人均业绩</span>
          <span class="kpi-value">{{ money(report?.avgPerformance) }}</span>
          <span class="kpi-sub">在职业绩人数 {{ report?.employeeCount ?? 0 }} 人</span>
        </div>
        <div class="kpi-card neutral">
          <span class="kpi-label">单均业绩</span>
          <span class="kpi-value">{{ money(report?.avgOrderValue) }}</span>
          <span class="kpi-sub">实收业绩 {{ money(report?.receivedPerformance) }}</span>
        </div>
        <div class="kpi-card" :class="(report?.commissionRate ?? 0) >= 85 ? 'income' : 'expense'">
          <span class="kpi-label">结佣率</span>
          <span class="kpi-value">{{ pct(report?.commissionRate) }}</span>
          <span class="kpi-sub">实收 / 新签</span>
        </div>
      </div>

      <div class="grid-2">
        <el-card shadow="never">
          <div class="card-title">各店单量与业绩</div>
          <div ref="storeChartRef" class="chart" />
        </el-card>
        <el-card shadow="never">
          <div class="card-title">业务类型构成（按业绩）</div>
          <div ref="bizChartRef" class="chart" />
        </el-card>
      </div>

      <div class="grid-2">
        <el-card shadow="never">
          <div class="card-title">近 6 个月单量与业绩趋势</div>
          <div ref="trendChartRef" class="chart" />
        </el-card>
        <el-card shadow="never">
          <div class="card-title">门店人均业绩排名</div>
          <div ref="avgChartRef" class="chart" />
        </el-card>
      </div>

      <el-card shadow="never" class="table-card">
        <div class="card-title">门店经营明细</div>
        <el-table :data="report?.stores || []" border size="small" max-height="480">
          <el-table-column prop="storeName" label="门店" min-width="150" show-overflow-tooltip fixed />
          <el-table-column prop="orderCount" label="总单量" width="80" align="center" />
          <el-table-column prop="secondHandCount" label="二手" width="70" align="center" />
          <el-table-column prop="rentCount" label="租赁" width="70" align="center" />
          <el-table-column prop="firstHandCount" label="一手" width="70" align="center" />
          <el-table-column label="新签业绩" width="130" align="right">
            <template #default="{ row }">{{ money(row.performance) }}</template>
          </el-table-column>
          <el-table-column prop="employeeCount" label="员工数" width="80" align="center" />
          <el-table-column label="人均业绩" width="120" align="right">
            <template #default="{ row }">{{ money(row.avgPerformance) }}</template>
          </el-table-column>
          <el-table-column label="单均业绩" width="120" align="right">
            <template #default="{ row }">{{ money(row.avgOrderValue) }}</template>
          </el-table-column>
          <el-table-column label="实收业绩" width="130" align="right">
            <template #default="{ row }">{{ money(row.receivedPerformance) }}</template>
          </el-table-column>
          <el-table-column label="结佣率" width="90" align="right">
            <template #default="{ row }">{{ pct(row.commissionRate) }}</template>
          </el-table-column>
          <el-table-column label="评价" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="evaluationTag(row.evaluation)" size="small">{{ row.evaluation }}</el-tag>
            </template>
          </el-table-column>
        </el-table>
      </el-card>

      <div class="grid-2 bottom">
        <el-card shadow="never">
          <div class="card-title">经纪人业绩 TOP10</div>
          <el-table :data="report?.topAgents || []" border size="small" max-height="360">
            <el-table-column label="排名" width="60" align="center">
              <template #default="{ $index }">
                <span :class="['rank', `rank-${$index + 1}`]">{{ $index + 1 }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="employeeName" label="姓名" width="110" show-overflow-tooltip />
            <el-table-column prop="deptName" label="门店" min-width="120" show-overflow-tooltip />
            <el-table-column prop="mainBizType" label="主力业务" width="110" show-overflow-tooltip />
            <el-table-column prop="orderCount" label="单量" width="70" align="center" />
            <el-table-column label="业绩" width="120" align="right">
              <template #default="{ row }">{{ money(row.performance) }}</template>
            </el-table-column>
            <el-table-column label="占比" width="80" align="right">
              <template #default="{ row }">{{ pct(row.share) }}</template>
            </el-table-column>
          </el-table>
        </el-card>

        <el-card shadow="never">
          <div class="card-title">经营分析</div>
          <ul class="insights">
            <li v-for="(item, index) in report?.insights || []" :key="index">{{ item }}</li>
          </ul>
        </el-card>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import * as echarts from 'echarts';
import { ledgerApi, type BusinessDashboardReport } from '@/api/panjia/ledger';

defineOptions({ name: 'LedgerBusinessDashboard' });

const loading = ref(false);
const period = ref(currentMonth());
const report = ref<BusinessDashboardReport | null>(null);

const storeChartRef = ref<HTMLDivElement>();
const bizChartRef = ref<HTMLDivElement>();
const trendChartRef = ref<HTMLDivElement>();
const avgChartRef = ref<HTMLDivElement>();
let storeChart: echarts.ECharts | undefined;
let bizChart: echarts.ECharts | undefined;
let trendChart: echarts.ECharts | undefined;
let avgChart: echarts.ECharts | undefined;

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function money(value?: number | null) {
  if (value === null || value === undefined) return '-';
  return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function pct(value?: number | null) {
  if (value === null || value === undefined) return '-';
  return `${Number(value).toFixed(1)}%`;
}

function signed(value?: number | null) {
  if (value === null || value === undefined) return '0';
  return value > 0 ? `+${value}` : `${value}`;
}

function momentumClass(value?: number | null) {
  if (value === null || value === undefined || value === 0) return 'flat';
  return value > 0 ? 'up' : 'down';
}

function evaluationTag(value: string) {
  if (value === '高效') return 'success';
  if (value === '稳定') return 'primary';
  if (value === '待提升') return 'warning';
  return 'info';
}

async function loadReport() {
  if (!period.value) return;
  loading.value = true;
  try {
    report.value = await ledgerApi.getBusinessDashboard(period.value);
    await nextTick();
    renderCharts();
  } finally {
    loading.value = false;
  }
}

function renderCharts() {
  renderStoreChart();
  renderBizChart();
  renderTrendChart();
  renderAvgChart();
}

function ensureChart(instance: echarts.ECharts | undefined, element?: HTMLDivElement) {
  if (!element) return undefined;
  return instance || echarts.init(element);
}

function emptyGraphic(hasData: boolean) {
  if (hasData) return undefined;
  return [
    {
      type: 'text',
      left: 'center',
      top: 'middle',
      style: { text: '暂无数据', fill: '#909399', fontSize: 14 }
    }
  ];
}

function renderStoreChart() {
  storeChart = ensureChart(storeChart, storeChartRef.value);
  if (!storeChart || !report.value) return;
  const stores = report.value.stores;
  storeChart.setOption(
    {
      tooltip: { trigger: 'axis' },
      legend: { data: ['单量', '业绩'], bottom: 0 },
      grid: { left: 12, right: 20, top: 24, bottom: 52, containLabel: true },
      xAxis: {
        type: 'category',
        data: stores.map((item) => item.storeName),
        axisLabel: { interval: 0, rotate: stores.length > 8 ? 30 : 0 }
      },
      yAxis: [
        { type: 'value', name: '单量' },
        { type: 'value', name: '业绩', splitLine: { show: false } }
      ],
      graphic: emptyGraphic(stores.some((item) => item.orderCount > 0 || item.performance > 0)),
      series: [
        { name: '单量', type: 'bar', data: stores.map((item) => item.orderCount), barMaxWidth: 26 },
        {
          name: '业绩',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 6,
          data: stores.map((item) => item.performance)
        }
      ]
    },
    true
  );
}

function renderBizChart() {
  bizChart = ensureChart(bizChart, bizChartRef.value);
  if (!bizChart || !report.value) return;
  const items = report.value.bizTypes;
  const data = items.map((item) => ({ name: item.bizType, value: Number(item.performance) }));
  bizChart.setOption(
    {
      tooltip: {
        trigger: 'item',
        formatter: (params: any) =>
          `${params.name}<br/>业绩：¥ ${money(params.value)}（${params.percent}%）`
      },
      legend: { bottom: 0, type: 'scroll' },
      graphic: emptyGraphic(data.some((item) => item.value !== 0)),
      series: [
        {
          type: 'pie',
          radius: ['42%', '66%'],
          center: ['50%', '44%'],
          itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
          label: { formatter: '{b}\n{d}%' },
          data
        }
      ]
    },
    true
  );
}

function renderTrendChart() {
  trendChart = ensureChart(trendChart, trendChartRef.value);
  if (!trendChart || !report.value) return;
  const trend = report.value.trend;
  trendChart.setOption(
    {
      tooltip: { trigger: 'axis' },
      legend: { data: ['单量', '业绩'], bottom: 0 },
      grid: { left: 12, right: 20, top: 24, bottom: 52, containLabel: true },
      xAxis: { type: 'category', data: trend.map((item) => item.period) },
      yAxis: [
        { type: 'value', name: '单量' },
        { type: 'value', name: '业绩', splitLine: { show: false } }
      ],
      graphic: emptyGraphic(trend.some((item) => item.orderCount > 0 || item.performance > 0)),
      series: [
        { name: '单量', type: 'bar', data: trend.map((item) => item.orderCount), barMaxWidth: 30 },
        {
          name: '业绩',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 6,
          data: trend.map((item) => item.performance)
        }
      ]
    },
    true
  );
}

function renderAvgChart() {
  avgChart = ensureChart(avgChart, avgChartRef.value);
  if (!avgChart || !report.value) return;
  const rows = report.value.stores
    .filter((item) => item.employeeCount > 0)
    .toSorted((a, b) => b.avgPerformance - a.avgPerformance)
    .slice(0, 10)
    .toReversed();
  avgChart.setOption(
    {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        valueFormatter: (value: any) => `¥ ${money(Number(value))}`
      },
      grid: { left: 12, right: 28, top: 16, bottom: 24, containLabel: true },
      xAxis: { type: 'value', name: '元/人' },
      yAxis: { type: 'category', data: rows.map((item) => item.storeName) },
      graphic: emptyGraphic(rows.length > 0),
      series: [
        {
          type: 'bar',
          data: rows.map((item) => item.avgPerformance),
          barMaxWidth: 18,
          label: { show: true, position: 'right', formatter: (params: any) => money(params.value) }
        }
      ]
    },
    true
  );
}

function handleResize() {
  storeChart?.resize();
  bizChart?.resize();
  trendChart?.resize();
  avgChart?.resize();
}

onMounted(() => {
  window.addEventListener('resize', handleResize);
  loadReport();
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize);
  storeChart?.dispose();
  bizChart?.dispose();
  trendChart?.dispose();
  avgChart?.dispose();
});
</script>

<style scoped>
.biz-page {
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
.kpi-card.profit {
  border-left-color: #7c5cff;
  background: #f5f3ff;
}
.kpi-card.expense {
  border-left-color: #c0392b;
  background: #fdf3f2;
}
.kpi-card.neutral {
  border-left-color: #909399;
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
.kpi-sub.up {
  color: #1f9d55;
}
.kpi-sub.down {
  color: #c0392b;
}
.grid-2 {
  display: flex;
  gap: 12px;
  margin-bottom: 12px;
}
.grid-2 > .el-card {
  flex: 1;
  min-width: 0;
}
.card-title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 8px;
}
.chart {
  width: 100%;
  height: 320px;
}
.table-card {
  margin-bottom: 12px;
}
.bottom > .el-card {
  min-height: 260px;
}
.insights {
  margin: 0;
  padding-left: 18px;
  color: #303133;
  font-size: 13px;
  line-height: 2;
}
.insights li::marker {
  color: #409eff;
}
.rank {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  font-size: 12px;
  color: #909399;
}
.rank-1 {
  background: #fef0f0;
  color: #f56c6c;
}
.rank-2 {
  background: #fdf6ec;
  color: #e6a23c;
}
.rank-3 {
  background: #f0f9eb;
  color: #67c23a;
}
</style>
