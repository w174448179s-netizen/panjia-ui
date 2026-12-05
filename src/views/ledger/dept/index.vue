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

      <div v-loading="loading" class="report-scroll">
        <div v-if="report" class="report-sheet">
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
        <el-empty v-else-if="!loading" description="请选择归属月生成报表" />
      </div>
    </el-card>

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
import { computed, onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import * as XLSX from 'xlsx';
import {
  ledgerApi,
  type LedgerDrilldownRow,
  type LedgerReport,
  type LedgerReportRow
} from '@/api/panjia/ledger';

const loading = ref(false);
const period = ref(currentMonth());
const report = ref<LedgerReport | null>(null);

const drillVisible = ref(false);
const drillLoading = ref(false);
const drillRows = ref<LedgerDrilldownRow[]>([]);
const drillTitle = ref('');

const levelLabels = ['一级科目', '二级科目', '三级科目', '四级科目'];

/** 报表固定最多展示四级，按实际配置的科目层级决定列数 */
const maxSubjectLevel = computed(() => {
  const levels = (report.value?.rows || [])
    .filter((row) => !row.totalRow)
    .map((row) => Number(row.level) || 0);
  return Math.min(4, Math.max(1, ...levels));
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
    report.value = await ledgerApi.getReport(period.value);
  } finally {
    loading.value = false;
  }
}

function displayMoney(value?: number | null) {
  if (value === null || value === undefined) return '';
  if (Math.abs(value) < 0.005) return '-';
  return value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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

onMounted(loadReport);
</script>

<style scoped>
.ledger-report-page {
  padding: 16px;
}
.query-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}
.page-title {
  font-size: 16px;
  font-weight: 600;
  margin-right: 8px;
}
.flex-1 {
  flex: 1;
}
.report-scroll {
  overflow: auto;
  min-height: 200px;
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
.negative {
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
</style>
