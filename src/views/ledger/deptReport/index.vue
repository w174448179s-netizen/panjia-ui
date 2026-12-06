<template>
  <div class="app-container ledger-report-page">
    <el-card shadow="never">
      <div class="query-bar">
        <span class="page-title">部门收支分析表</span>
        <el-date-picker
          v-model="period"
          type="month"
          value-format="YYYY-MM"
          placeholder="归属月"
          :clearable="false"
          style="width: 150px"
          @change="loadReport"
        />
        <el-button type="primary" plain icon="Search" v-hasPermi="['ledger:dept:list']" @click="loadReport">生成报表</el-button>
        <div class="flex-1" />
        <el-button icon="Download" v-hasPermi="['ledger:dept:export']" :disabled="!report" @click="exportExcel">导出 Excel</el-button>
      </div>
    </el-card>

    <div v-loading="loading" class="report-body">
      <template v-if="report">
        <div class="kpi-row">
          <div class="kpi-card income">
            <span class="kpi-label">合计营收</span>
            <span class="kpi-value">{{ formatMoney(report.incomeTotal) }}</span>
            <span class="kpi-sub">{{ report.period }} 全部门合计</span>
          </div>
          <div class="kpi-card expense">
            <span class="kpi-label">合计费用</span>
            <span class="kpi-value">{{ formatMoney(Math.abs(Number(report.expenseTotal || 0))) }}</span>
            <span class="kpi-sub">含工资、社保、房租等</span>
          </div>
          <div class="kpi-card" :class="Number(report.profitTotal) >= 0 ? 'profit' : 'expense'">
            <span class="kpi-label">营业利润</span>
            <span class="kpi-value">{{ formatMoney(report.profitTotal) }}</span>
            <span class="kpi-sub">营收 - 费用</span>
          </div>
          <div class="kpi-card neutral">
            <span class="kpi-label">统计门店</span>
            <span class="kpi-value">{{ deptCompare.length }}</span>
            <span class="kpi-sub">末级部门（不含未分配）</span>
          </div>
        </div>

        <el-card shadow="never" class="tabs-card">
          <el-tabs v-model="activeTab" @tab-change="handleTabChange">
            <el-tab-pane label="收支矩阵" name="matrix">
              <div class="report-scroll">
                <div class="report-sheet">
                  <div class="report-title">
                    {{ report.rootDeptName }} 部门收支分析表
                    <span class="period">{{ report.period }}</span>
                  </div>
                  <table class="report-table">
                    <thead>
                      <tr>
                        <th v-for="level in maxSubjectLevel" :key="level" class="subject-col">
                          {{ levelLabel(level) }}
                        </th>
                        <th v-for="col in report.columns" :key="col.deptId" class="dept-col">
                          {{ col.deptName }}
                        </th>
                        <th class="total-col">合计</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr
                        v-for="(row, index) in report.rows"
                        :key="index"
                        :class="{
                          'total-row': row.totalRow,
                          'profit-row': row.totalRow && row.totalLabel === '营业利润'
                        }"
                      >
                        <template v-if="row.totalRow">
                          <td :colspan="maxSubjectLevel" class="label-cell">{{ row.totalLabel }}</td>
                        </template>
                        <template v-else>
                          <template v-for="level in maxSubjectLevel" :key="level">
                            <td
                              v-if="row.spans[level - 1]"
                              :rowspan="row.spans[level - 1]"
                              :class="['subject-cell', `level-${level}`]"
                            >
                              {{ row.level === level ? row.subjectName : '' }}
                            </td>
                          </template>
                          <td
                            v-for="pad in emptySubjectCellCount(row)"
                            :key="`pad-${pad}`"
                            class="subject-cell empty-cell"
                          ></td>
                        </template>
                        <td
                          v-for="ci in report.columns.length"
                          :key="ci"
                          class="money-cell"
                          :class="{ negative: isNegative(row.values?.[ci - 1]), clickable: canDrill(row, ci - 1) }"
                          @click="canDrill(row, ci - 1) && openDrilldown(row, ci - 1)"
                        >
                          {{ displayMoney(row.values?.[ci - 1]) }}
                        </td>
                        <td class="money-cell total-cell" :class="{ negative: row.total != null && row.total < 0 }">
                          {{ displayMoney(row.total) }}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </el-tab-pane>

            <el-tab-pane label="门店对比" name="dept">
              <div ref="deptChartRef" class="chart" />
              <el-table :data="deptCompare" border size="small" max-height="460" class="compare-table">
                <el-table-column prop="deptName" label="部门 / 门店" min-width="160" show-overflow-tooltip />
                <el-table-column label="营收" min-width="130" align="right">
                  <template #default="{ row }">{{ formatMoney(row.income) }}</template>
                </el-table-column>
                <el-table-column label="费用" min-width="130" align="right">
                  <template #default="{ row }">{{ formatMoney(row.expense) }}</template>
                </el-table-column>
                <el-table-column label="营业利润" min-width="130" align="right">
                  <template #default="{ row }">
                    <span :class="{ 'negative-text': row.profit < 0 }">{{ formatMoney(row.profit) }}</span>
                  </template>
                </el-table-column>
                <el-table-column label="利润率" width="110" align="right">
                  <template #default="{ row }">{{ profitRate(row) }}</template>
                </el-table-column>
              </el-table>
            </el-tab-pane>

            <el-tab-pane label="月度趋势" name="trend">
              <div v-loading="trendLoading" ref="trendChartRef" class="chart trend-chart" />
              <div class="trend-tip">展示所选月份及之前 5 个月（共 6 个月）的营收、费用与营业利润趋势。</div>
            </el-tab-pane>
          </el-tabs>
        </el-card>
      </template>
      <el-empty v-else-if="!loading" description="请选择归属月生成报表" />
    </div>

    <!-- F-031 明细钻取：点击金额查看关联的收支登记信息 -->
    <el-dialog v-model="drillVisible" title="收支登记明细" width="920px" destroy-on-close>
      <div class="drill-subtitle">{{ drillTitle }}</div>
      <el-table v-loading="drillLoading" :data="drillRows" border size="small" max-height="420">
        <el-table-column prop="deptName" label="部门" width="150" show-overflow-tooltip />
        <el-table-column label="来源" width="120" align="center">
          <template #default="{ row }">{{ row.sourceLabel || '手工录入' }}</template>
        </el-table-column>
        <el-table-column label="方向" width="80" align="center">
          <template #default="{ row }">{{ row.direction === 'INCOME' ? '收入' : '支出' }}</template>
        </el-table-column>
        <el-table-column label="计入金额" width="130" align="right">
          <template #default="{ row }">{{ displayMoney(row.amount) }}</template>
        </el-table-column>
        <el-table-column label="原始登记金额" width="130" align="right">
          <template #default="{ row }">
            {{ row.originalAmount !== row.amount ? displayMoney(row.originalAmount) : '—' }}
          </template>
        </el-table-column>
        <el-table-column label="生效期间" width="200" align="center">
          <template #default="{ row }">{{ row.startDate || '—' }} ~ {{ row.endDate || '—' }}</template>
        </el-table-column>
        <el-table-column prop="sourceSerialNo" label="记账流水号" width="180" show-overflow-tooltip />
        <el-table-column prop="remark" label="备注" min-width="140" show-overflow-tooltip />
        <template #empty>
          <el-empty description="该金额由系统自动取数生成，无手工登记明细" />
        </template>
      </el-table>
      <template #footer>
        <el-button @click="drillVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import * as echarts from 'echarts';
import * as XLSX from 'xlsx';
import {
  ledgerApi,
  type LedgerDrilldownRow,
  type LedgerReport,
  type LedgerReportRow
} from '@/api/panjia/ledger';

defineOptions({ name: 'LedgerDeptReportEnhanced' });

const loading = ref(false);
const period = ref(currentMonth());
const report = ref<LedgerReport | null>(null);
const activeTab = ref('matrix');

const drillVisible = ref(false);
const drillLoading = ref(false);
const drillRows = ref<LedgerDrilldownRow[]>([]);
const drillTitle = ref('');

const deptChartRef = ref<HTMLDivElement>();
const trendChartRef = ref<HTMLDivElement>();
let deptChart: echarts.ECharts | undefined;
let trendChart: echarts.ECharts | undefined;

const trendLoading = ref(false);
const trendData = ref<Array<{ period: string; income: number; expense: number; profit: number }>>([]);
const monthCache = new Map<string, { income: number; expense: number; profit: number }>();

const levelLabels = ['一级科目', '二级科目', '三级科目', '四级科目'];

/** 报表固定最多展示四级，按实际配置的科目层级决定列数 */
const maxSubjectLevel = computed(() => {
  const levels = (report.value?.rows || [])
    .filter((row) => !row.totalRow)
    .map((row) => Number(row.level) || 0);
  return Math.min(4, Math.max(1, ...levels));
});

/** 门店对比：从矩阵的合计行拆出各门店营收/费用/利润 */
const deptCompare = computed(() => {
  const data = report.value;
  if (!data) return [];
  const incomeRow = data.rows.find((row) => row.totalRow && row.totalLabel === '合计营收');
  const expenseRow = data.rows.find((row) => row.totalRow && row.totalLabel === '合计费用');
  const profitRow = data.rows.find((row) => row.totalRow && row.totalLabel === '营业利润');
  return data.columns
    .map((col, index) => ({
      deptId: col.deptId,
      deptName: col.deptName,
      income: Number(incomeRow?.values?.[index] || 0),
      expense: Math.abs(Number(expenseRow?.values?.[index] || 0)),
      profit: Number(profitRow?.values?.[index] || 0)
    }))
    .filter((row) => Number(row.deptId) !== -1)
    .toSorted((a, b) => b.profit - a.profit);
});

function levelLabel(level: number) {
  return levelLabels[level - 1] || `${level}级科目`;
}

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

async function loadReport() {
  if (!period.value) {
    ElMessage.warning('请选择归属月');
    return;
  }
  loading.value = true;
  try {
    // 手动生成报表时刷新趋势缓存，避免历史月份数据过期
    monthCache.clear();
    report.value = await ledgerApi.getReport(period.value);
    monthCache.set(period.value, {
      income: Number(report.value.incomeTotal || 0),
      expense: Number(report.value.expenseTotal || 0),
      profit: Number(report.value.profitTotal || 0)
    });
    if (activeTab.value === 'dept') {
      await nextTick();
      renderDeptChart();
    } else if (activeTab.value === 'trend') {
      await loadTrend();
    }
  } finally {
    loading.value = false;
  }
}

function handleTabChange(name: string | number) {
  if (name === 'dept') {
    nextTick(renderDeptChart);
  } else if (name === 'trend') {
    loadTrend();
  }
}

function displayMoney(value?: number | null) {
  if (value === null || value === undefined) return '';
  if (Math.abs(value) < 0.005) return '-';
  return value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatMoney(value?: number | null) {
  return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function profitRate(row: { income: number; profit: number }) {
  if (!row.income) return '-';
  return `${((row.profit / row.income) * 100).toFixed(1)}%`;
}

function isNegative(value?: number | null) {
  return typeof value === 'number' && value < 0;
}

/** 仅末级科目的非零金额可钻取（父级科目无汇总值） */
function canDrill(row: LedgerReportRow, index: number) {
  if (row.totalRow || !row.subjectId) return false;
  const value = row.values?.[index];
  return value !== null && value !== undefined && Math.abs(value) >= 0.005;
}

async function openDrilldown(row: LedgerReportRow, index: number) {
  if (!report.value || !row.subjectId) return;
  const column = report.value.columns[index];
  drillTitle.value = `${row.subjectName || ''}｜${column?.deptName || ''}｜${report.value.period}`;
  drillRows.value = [];
  drillVisible.value = true;
  drillLoading.value = true;
  try {
    drillRows.value = await ledgerApi.getDrilldown(report.value.period, row.subjectId, column?.deptId);
  } catch (e: any) {
    ElMessage.error(e?.message || '明细加载失败');
  } finally {
    drillLoading.value = false;
  }
}

/** 当前行只渲染到自己的层级，后面补空单元格，避免金额列错位 */
function emptySubjectCellCount(row: { level?: number }) {
  return Math.max(0, maxSubjectLevel.value - (row.level || 0));
}

/** 近 count 个月（升序，含结束月） */
function recentMonths(end: string, count: number) {
  const [year, month] = end.split('-').map(Number);
  const result: string[] = [];
  for (let offset = count - 1; offset >= 0; offset--) {
    const date = new Date(year, month - 1 - offset, 1);
    result.push(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`);
  }
  return result;
}

async function loadTrend() {
  const months = recentMonths(period.value, 6);
  const missing = months.filter((month) => !monthCache.has(month));
  if (missing.length) {
    trendLoading.value = true;
    try {
      const reports = await Promise.all(missing.map((month) => ledgerApi.getReport(month)));
      missing.forEach((month, index) => {
        const item = reports[index];
        monthCache.set(month, {
          income: Number(item.incomeTotal || 0),
          expense: Number(item.expenseTotal || 0),
          profit: Number(item.profitTotal || 0)
        });
      });
    } catch (e: any) {
      ElMessage.error(e?.message || '趋势数据加载失败');
      return;
    } finally {
      trendLoading.value = false;
    }
  }
  trendData.value = months.map((month) => ({ period: month, ...monthCache.get(month)! }));
  await nextTick();
  renderTrendChart();
}

function renderDeptChart() {
  if (!deptChartRef.value) return;
  if (!deptChart) deptChart = echarts.init(deptChartRef.value);
  const rows = deptCompare.value;
  deptChart.setOption(
    {
      tooltip: {
        trigger: 'axis',
        valueFormatter: (value: any) => `¥ ${formatMoney(Number(value))}`
      },
      legend: { data: ['营收', '费用', '营业利润'], bottom: 0 },
      grid: { left: 12, right: 16, top: 24, bottom: 52, containLabel: true },
      xAxis: {
        type: 'category',
        data: rows.map((row) => row.deptName),
        axisLabel: { interval: 0, rotate: rows.length > 8 ? 30 : 0 }
      },
      yAxis: { type: 'value' },
      series: [
        { name: '营收', type: 'bar', data: rows.map((row) => row.income), barMaxWidth: 24 },
        { name: '费用', type: 'bar', data: rows.map((row) => row.expense), barMaxWidth: 24 },
        { name: '营业利润', type: 'line', data: rows.map((row) => row.profit), smooth: true }
      ]
    },
    true
  );
}

function renderTrendChart() {
  if (!trendChartRef.value) return;
  if (!trendChart) trendChart = echarts.init(trendChartRef.value);
  const rows = trendData.value;
  trendChart.setOption(
    {
      tooltip: {
        trigger: 'axis',
        valueFormatter: (value: any) => `¥ ${formatMoney(Number(value))}`
      },
      legend: { data: ['营收', '费用', '营业利润'], bottom: 0 },
      grid: { left: 12, right: 16, top: 24, bottom: 52, containLabel: true },
      xAxis: { type: 'category', data: rows.map((row) => row.period) },
      yAxis: { type: 'value' },
      series: [
        { name: '营收', type: 'line', smooth: true, data: rows.map((row) => row.income) },
        { name: '费用', type: 'line', smooth: true, data: rows.map((row) => Math.abs(row.expense)) },
        { name: '营业利润', type: 'line', smooth: true, data: rows.map((row) => row.profit) }
      ]
    },
    true
  );
}

function handleResize() {
  deptChart?.resize();
  trendChart?.resize();
}

function exportExcel() {
  if (!report.value) return;
  const data = report.value;
  const levelCount = maxSubjectLevel.value;
  const header = [...levelLabels.slice(0, levelCount), ...data.columns.map((c) => c.deptName), '合计'];
  const title = `${data.rootDeptName} 部门收支分析表（${data.period}）`;
  const aoa: any[][] = [[title], header];
  const merges: any[] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: header.length - 1 } }
  ];

  data.rows.forEach((row, rowIndex) => {
    const excelRow = rowIndex + 2;
    if (row.totalRow) {
      const line: any[] = Array(levelCount).fill('');
      line[0] = row.totalLabel || '';
      for (let ci = 0; ci < data.columns.length; ci++) line.push(exportValue(row.values?.[ci]));
      line.push(exportValue(row.total));
      aoa.push(line);
      merges.push({ s: { r: excelRow, c: 0 }, e: { r: excelRow, c: levelCount - 1 } });
      return;
    }
    const levels: string[] = Array(levelCount).fill('');
    if (row.level >= 1 && row.level <= levelCount) {
      levels[row.level - 1] = row.subjectName || '';
    }
    const line: any[] = [...levels];
    for (let ci = 0; ci < data.columns.length; ci++) line.push(exportValue(row.values?.[ci]));
    line.push(exportValue(row.total));
    aoa.push(line);

    for (let lv = 0; lv < levelCount; lv++) {
      const span = row.spans?.[lv] || 0;
      if (span > 1 && levels[lv]) {
        merges.push({ s: { r: excelRow, c: lv }, e: { r: excelRow + span - 1, c: lv } });
      }
    }
  });

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = merges;
  ws['!cols'] = [
    ...Array.from({ length: levelCount }, () => ({ wch: 14 })),
    ...data.columns.map(() => ({ wch: 14 })),
    { wch: 14 }
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '部门收支分析');
  XLSX.writeFile(wb, `${data.rootDeptName}_部门收支分析表_${data.period}.xlsx`);
}

function exportValue(value?: number | null) {
  if (value === null || value === undefined || Math.abs(value) < 0.005) return '';
  return value;
}

onMounted(() => {
  window.addEventListener('resize', handleResize);
  loadReport();
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize);
  deptChart?.dispose();
  trendChart?.dispose();
});
</script>

<style scoped>
.ledger-report-page {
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
.report-body {
  min-height: 300px;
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
.kpi-card.income {
  border-left-color: #1f9d55;
  background: #f1faf4;
}
.kpi-card.expense {
  border-left-color: #c0392b;
  background: #fdf3f2;
}
.kpi-card.profit {
  border-left-color: #409eff;
  background: #f2f7ff;
}
.kpi-card.neutral {
  border-left-color: #909399;
  background: #f6f8fb;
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
.tabs-card {
  margin-top: 4px;
}
.report-scroll {
  overflow: auto;
}
.report-sheet {
  min-width: 900px;
}
.report-title {
  text-align: center;
  font-size: 20px;
  font-weight: 700;
  padding: 12px 0 16px;
  color: #303133;
}
.report-title .period {
  margin-left: 12px;
  font-size: 14px;
  font-weight: 400;
  color: #606266;
}
.report-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  table-layout: fixed;
}
.report-table th,
.report-table td {
  border: 1px solid #cfd8e3;
  padding: 6px 8px;
  text-align: center;
  vertical-align: middle;
}
.report-table th {
  background: #eef3f9;
  font-weight: 600;
  color: #303133;
  position: sticky;
  top: 0;
  z-index: 2;
}
.report-table .subject-col {
  width: 120px;
}
.report-table .dept-col {
  width: 120px;
}
.report-table .total-col {
  width: 110px;
}
.subject-cell {
  text-align: left;
  font-weight: 500;
  background: #fbfcfe;
}
.subject-cell.level-1 {
  background: #f2f6fb;
  font-weight: 600;
}
.empty-cell {
  background: #fff;
}
.money-cell {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.money-cell.clickable {
  cursor: pointer;
  color: #2b6cb0;
  text-decoration: underline dotted;
}
.money-cell.clickable:hover {
  background: #eef3f9;
}
.drill-subtitle {
  margin-bottom: 10px;
  font-size: 13px;
  color: #606266;
}
.total-cell {
  font-weight: 600;
  background: #fafbfd;
}
.negative,
.negative-text {
  color: #c0392b;
}
.total-row td {
  background: #f7f9fc;
  font-weight: 700;
}
.total-row .label-cell {
  text-align: left;
  letter-spacing: 1px;
}
.profit-row td {
  background: #eef7ee;
  color: #1f7a33;
}
.chart {
  width: 100%;
  height: 320px;
}
.trend-chart {
  height: 380px;
}
.compare-table {
  margin-top: 12px;
}
.trend-tip {
  margin-top: 8px;
  font-size: 12px;
  color: #909399;
}
</style>
