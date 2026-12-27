<template>
  <div class="app-container ledger-entry-page">
    <el-card shadow="never">
      <el-tabs v-model="activeDirection" @tab-change="handleDirectionChange">
        <el-tab-pane label="收入录入" name="INCOME" />
        <el-tab-pane label="支出录入" name="EXPENSE" />
      </el-tabs>

      <div class="query-bar">
        <el-date-picker
          v-model="query.period"
          type="month"
          value-format="YYYY-MM"
          placeholder="归属月"
          :clearable="false"
          style="width: 150px"
          @change="loadEntries"
        />
        <PanjiaDeptSelect
          v-model="query.deptId"
          leaf-only
          allow-root
          placeholder="全部末级部门"
          width="200px"
          @change="loadEntries"
        />
        <el-tree-select
          v-model="query.subjectId"
          :data="subjectTree"
          :props="{ label: 'subjectName', children: 'children', disabled: 'disabled' }"
          node-key="id"
          value-key="id"
          check-strictly
          clearable
          filterable
          placeholder="全部科目"
          style="width: 220px"
          @change="loadEntries"
        />
        <el-button type="primary" plain icon="Search" @click="loadEntries">查询</el-button>
        <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        <div class="flex-1" />
        <el-button type="primary" icon="Plus" v-hasPermi="['ledger:entry:add']" @click="handleAdd">
          新增录入
        </el-button>
        <el-button icon="Upload" v-hasPermi="['ledger:entry:import']" @click="openImport">导入</el-button>
        <el-button icon="Download" v-hasPermi="['ledger:entry:export']" @click="handleExport">导出</el-button>
        <el-button icon="Document" v-hasPermi="['ledger:entry:template']" @click="handleDownloadTemplate">
          下载模板
        </el-button>
      </div>

      <el-alert
        v-if="activeDirection === 'EXPENSE'"
        type="info"
        :closable="false"
        show-icon
        class="sign-tip"
        title="支出正常填正数，报表按支出方向显示为负数；冲减/退款类（如宿舍收入）填负数。"
      />

      <el-table v-loading="loading" :data="entries" border size="small">
        <el-table-column prop="sourceSerialNo" label="记账流水号" width="190" show-overflow-tooltip />
        <el-table-column label="收支科目" min-width="220">
          <template #default="{ row }">
            <span class="subject-path">{{ row.subjectPath || row.subjectName }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="deptName" label="部门" width="160" />
        <el-table-column label="金额" width="130" align="right">
          <template #default="{ row }">
            <span :class="{ negative: row.amount < 0 }">{{ formatMoney(row.amount) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="startDate" label="生效日期" width="120" align="center" />
        <el-table-column prop="endDate" label="失效日期" width="120" align="center" />
        <el-table-column label="计入月份" min-width="170">
          <template #default="{ row }">{{ coverMonths(row.startDate, row.endDate) }}</template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="160" show-overflow-tooltip />
        <el-table-column prop="createTime" label="创建时间" width="170" align="center" />
        <el-table-column label="操作" width="130" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" v-hasPermi="['ledger:entry:edit']" @click="handleEdit(row)">
              编辑
            </el-button>
            <el-button link type="danger" v-hasPermi="['ledger:entry:remove']" @click="handleDelete(row)">
              删除
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="当前归属月暂无录入记录" />
        </template>
      </el-table>
    </el-card>

    <el-dialog
      v-model="dialogVisible"
      :title="isEdit ? '编辑收支录入' : `新增${activeDirection === 'INCOME' ? '收入' : '支出'}录入`"
      width="620px"
      destroy-on-close
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-form-item label="记账流水号">
          <el-input
            v-model="form.sourceSerialNo"
            placeholder="不填将自动生成（年月日时分秒+5位随机数）"
            maxlength="100"
            clearable
          />
        </el-form-item>
        <el-form-item label="收支科目" prop="subjectId">
          <el-tree-select
            v-model="form.subjectId"
            :data="subjectTree"
            :props="{ label: 'subjectName', children: 'children', disabled: 'disabled' }"
            node-key="id"
            value-key="id"
            check-strictly
            filterable
            placeholder="仅可选择末级手工科目"
            style="width: 100%"
            @change="handleSubjectChange"
          />
          <div class="form-tip">自动取数科目（佣金/工资/门店租金）不允许手工录入。</div>
          <div v-if="selectedSubject?.dedupePeriod" class="form-tip warn">
            该科目为「不可叠加」科目：同部门下的生效期间不能重叠，重复保存会提示修改已有记录。
          </div>
        </el-form-item>
        <el-form-item label="部门" prop="deptId">
          <PanjiaDeptSelect
            v-model="form.deptId"
            :scope="false"
            leaf-only
            allow-root
            placeholder="末级部门或天街地产总部"
            @change="handleDeptChange"
          />
        </el-form-item>
        <el-form-item :label="amountLabel" prop="amount">
          <el-input-number
            v-model="form.amount"
            :precision="2"
            :step="100"
            :min="-99999999"
            :max="99999999"
            controls-position="right"
            style="width: 220px"
          />
          <span class="form-tip inline">
            {{ isRentSubject ? '填写每月房租金，从起租月起逐月计入' : activeDirection === 'EXPENSE' ? '正数=支出，负数=冲减/退款' : '正数=收入，负数=退款冲减' }}
          </span>
        </el-form-item>

        <el-form-item label="期间方式">
          <el-radio-group v-model="form.dateMode">
            <el-radio value="MONTH">按归属月</el-radio>
            <el-radio value="RANGE">按起止日期</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="form.dateMode === 'MONTH'" label="归属月" prop="month">
          <el-date-picker v-model="form.month" type="month" value-format="YYYY-MM" :clearable="false" />
        </el-form-item>
        <el-form-item v-else label="生效期间" prop="dateRange">
          <el-date-picker
            v-model="form.dateRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            range-separator="至"
            start-placeholder="生效日期"
            end-placeholder="失效日期"
            :clearable="false"
          />
        </el-form-item>
        <el-form-item label="计入说明">
          <div class="preview-box">
            <div>生效期间：{{ previewText }}</div>
            <div v-if="isRentSubject" class="sub">
              房租从起租月起每月各计入 {{ rentMonthlyText }}（BR-005），不按总额分摊；
              失效所在月归下一段期间、本期不计（失效日为月末时该月计入）。
            </div>
            <div v-else class="sub">
              跨月录入时，只要归属月与该期间有交集，该笔金额在该月报表中整笔计入（不按天折算）。
            </div>
          </div>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSubmit">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="importVisible" title="导入部门收支录入" width="560px" @closed="resetImport">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="import-tip"
        title="表格列：记账流水号 / 方向 / 科目路径 / 部门 / 金额 / 生效日期 / 失效日期 / 备注。记账流水号可不填（自动生成），方向可留空（按科目自动判定），科目路径按「一级/二级/三级」填写，部门必须是末级部门。同一科目同期间可填写多行，金额分别计入并累加；记账流水号在文件内及系统中不可重复。科目配置中标记为「不可叠加」的科目（如房租），同部门下的生效期间不能重叠。"
      />
      <el-upload
        drag
        :auto-upload="false"
        :limit="1"
        accept=".xlsx,.xls"
        :on-change="handleFileChange"
        :on-remove="handleFileRemove"
      >
        <div class="el-upload__text">将 Excel 拖到此处，或<em>点击选择</em></div>
      </el-upload>
      <div v-if="importErrors.length" class="import-errors">
        <div class="title">以下数据未通过校验（整批未导入）：</div>
        <div v-for="(msg, i) in importErrors" :key="i" class="line">{{ msg }}</div>
      </div>
      <template #footer>
        <el-button @click="importVisible = false">取消</el-button>
        <el-button type="primary" :loading="importing" :disabled="!importFile" @click="submitImport">
          开始导入
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import PanjiaDeptSelect from '@/components/PanjiaDeptSelect/index.vue';
import {
  ledgerApi,
  type LedgerDirection,
  type LedgerEntry,
  type LedgerSubject
} from '@/api/panjia/ledger';

const loading = ref(false);
const saving = ref(false);
const importVisible = ref(false);
const importing = ref(false);
const importFile = ref<File | null>(null);
const importErrors = ref<string[]>([]);
const entries = ref<LedgerEntry[]>([]);
const subjects = ref<LedgerSubject[]>([]);
const activeDirection = ref<LedgerDirection>('INCOME');

const query = reactive({
  period: currentMonth(),
  deptId: null as string | number | null,
  subjectId: null as string | number | null
});

interface EntryForm {
  id?: string | number;
  sourceSerialNo?: string;
  subjectId: string | number | null;
  deptId: string | number | null;
  amount: number | null;
  dateMode: 'MONTH' | 'RANGE';
  month: string;
  dateRange: [string, string] | null;
  remark?: string;
}

const form = reactive<EntryForm>({
  sourceSerialNo: '',
  subjectId: null,
  deptId: null,
  amount: null,
  dateMode: 'MONTH',
  month: currentMonth(),
  dateRange: null,
  remark: ''
});

const rules = {
  subjectId: [{ required: true, message: '请选择收支科目', trigger: 'change' }],
  deptId: [{ required: true, message: '请选择部门', trigger: 'change' }],
  amount: [{ required: true, message: '请输入金额', trigger: 'blur' }],
  month: [{ required: true, message: '请选择归属月', trigger: 'change' }],
  dateRange: [{ required: true, message: '请选择生效期间', trigger: 'change' }]
};

const dialogVisible = ref(false);
const isEdit = ref(false);
const formRef = ref();

/** 科目树：非末级/自动取数科目置灰，不可选 */
const subjectTree = computed(() => {
  const list = subjects.value.filter((s) => s.direction === activeDirection.value);
  const nodes = new Map<string | number, any>();
  list.forEach((s) =>
    nodes.set(s.id, {
      ...s,
      children: [],
      disabled: s.dataSource !== 'MANUAL'
    })
  );
  const roots: any[] = [];
  list.forEach((s) => {
    const node = nodes.get(s.id);
    if (s.parentId && nodes.has(s.parentId)) nodes.get(s.parentId).children.push(node);
    else roots.push(node);
  });
  const mark = (arr: any[]) => {
    arr.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || String(a.id).localeCompare(String(b.id)));
    arr.forEach((n) => {
      mark(n.children);
      if (n.children.length > 0) n.disabled = true;
    });
  };
  mark(roots);
  return roots;
});

const previewRange = computed<[string, string] | null>(() => {
  if (form.dateMode === 'MONTH') {
    return form.month ? monthRange(form.month) : null;
  }
  return form.dateRange ?? null;
});

const previewText = computed(() => {
  const range = previewRange.value;
  if (!range) return '请选择期间';
  return `${range[0]} ~ ${range[1]}（含当天）`;
});

/** 当前选中科目（用于识别房租科目 ZC0203） */
const selectedSubject = computed(() =>
  subjects.value.find((s) => String(s.id) === String(form.subjectId))
);
const isRentSubject = computed(() => selectedSubject.value?.subjectCode === 'ZC0203');
const amountLabel = computed(() => {
  if (isRentSubject.value) return '每月房租金';
  return activeDirection.value === 'EXPENSE' ? '金额（支出）' : '金额（收入）';
});

/** 房租：从起租月起每月各计入录入金额（月租金）；历史手工录入仍按此口径展示 */
const rentMonthlyText = computed(() => {
  const range = previewRange.value;
  if (!range || form.amount == null) return '—';
  const months = countMonths(range[0], range[1]);
  return `${Number(form.amount).toFixed(2)} 元（共 ${months} 个月）`;
});

/** 房租归属月数量：起租月计入，失效月不计（失效日为月末时计入），至少 1 个月 */
function countMonths(start: string, end: string) {
  const [sy, sm] = start.split('-').map(Number);
  const [ey, em] = end.split('-').map(Number);
  const lastDay = new Date(ey, em, 0).getDate();
  const endIsMonthEnd = Number(end.slice(8, 10)) === lastDay;
  const months = (ey - sy) * 12 + (em - sm) + (endIsMonthEnd ? 0 : -1);
  return Math.max(months + 1, 1);
}

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function monthRange(month: string): [string, string] {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return [`${month}-01`, `${month}-${String(last).padStart(2, '0')}`];
}

function coverMonths(start: string, end: string) {
  if (!start || !end) return '';
  const months: string[] = [];
  let cur = new Date(start.slice(0, 7) + '-01');
  const endMonth = new Date(end.slice(0, 7) + '-01');
  while (cur <= endMonth && months.length < 24) {
    months.push(`${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}`);
    cur = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
  }
  return months.join('、');
}

function formatMoney(value?: number) {
  if (value === null || value === undefined) return '';
  return value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

async function loadSubjects() {
  subjects.value = await ledgerApi.listSubjectOptions();
}

async function loadEntries() {
  loading.value = true;
  try {
    entries.value = await ledgerApi.listEntries({
      period: query.period,
      direction: activeDirection.value,
      deptId: query.deptId ?? undefined,
      subjectId: query.subjectId ?? undefined
    });
  } finally {
    loading.value = false;
  }
}

function handleDirectionChange() {
  query.subjectId = null;
  loadEntries();
}

function resetQuery() {
  query.period = currentMonth();
  query.deptId = null;
  query.subjectId = null;
  loadEntries();
}

function resetForm() {
  form.id = undefined;
  form.sourceSerialNo = '';
  form.subjectId = null;
  form.deptId = null;
  form.amount = null;
  form.dateMode = 'MONTH';
  form.month = query.period || currentMonth();
  form.dateRange = null;
  form.remark = '';
}

function handleAdd() {
  isEdit.value = false;
  resetForm();
  dialogVisible.value = true;
}

function handleEdit(row: any) {
  isEdit.value = true;
  resetForm();
  const month = row.startDate?.slice(0, 7);
  const fullMonth = month && row.startDate === `${month}-01`;
  Object.assign(form, {
    id: row.id,
    sourceSerialNo: row.sourceSerialNo || '',
    subjectId: row.subjectId,
    deptId: row.deptId,
    amount: row.amount,
    dateMode: fullMonth ? 'MONTH' : 'RANGE',
    month: month || currentMonth(),
    dateRange: [row.startDate, row.endDate],
    remark: row.remark
  });
  dialogVisible.value = true;
}

function handleSubjectChange(value: string | number) {
  // 雪花 ID 是字符串，必须按字符串比较，避免 Number 精度丢失
  const subject = subjects.value.find((s) => String(s.id) === String(value));
  if (subject) form.subjectId = subject.id;
}

function handleDeptChange(value: string | number | undefined) {
  // 雪花 ID 保持后端下发的字符串原值，禁止 Number() 转换（会丢精度导致后端查不到部门）
  form.deptId = value === undefined || value === null || value === '' ? null : value;
}

async function handleSubmit() {
  await formRef.value?.validate();
  const range = previewRange.value;
  if (!range) {
    ElMessage.warning('请选择生效期间');
    return;
  }
  saving.value = true;
  try {
    const payload: Partial<LedgerEntry> = {
      id: form.id,
      sourceSerialNo: form.sourceSerialNo || undefined,
      subjectId: form.subjectId!,
      deptId: form.deptId!,
      amount: form.amount!,
      startDate: range[0],
      endDate: range[1],
      remark: form.remark
    };
    if (isEdit.value) {
      await ledgerApi.updateEntry(payload);
      ElMessage.success('录入已更新');
    } else {
      await ledgerApi.createEntry(payload);
      ElMessage.success('录入已保存');
    }
    dialogVisible.value = false;
    await loadEntries();
  } finally {
    saving.value = false;
  }
}

async function handleDelete(row: any) {
  await ElMessageBox.confirm(
    `确定删除「${row.subjectPath || row.subjectName}」在 ${row.deptName || ''} 的这条录入？`,
    '提示',
    { type: 'warning' }
  );
  await ledgerApi.deleteEntry(row.id);
  ElMessage.success('已删除');
  await loadEntries();
}

watch(
  () => form.dateMode,
  () => {
    if (form.dateMode === 'MONTH' && !form.month) form.month = query.period || currentMonth();
  }
);

/** 导入：选择文件后手动触发，避免误传空文件 */
function openImport() {
  importFile.value = null;
  importErrors.value = [];
  importVisible.value = true;
}

function handleFileChange(uploadFile: any) {
  importFile.value = uploadFile?.raw ?? null;
  importErrors.value = [];
}

function handleFileRemove() {
  importFile.value = null;
}

function resetImport() {
  importFile.value = null;
  importErrors.value = [];
}

async function submitImport() {
  if (!importFile.value) {
    ElMessage.warning('请先选择 Excel 文件');
    return;
  }
  importing.value = true;
  try {
    const res = await ledgerApi.importEntries(importFile.value);
    if (res.failCount > 0) {
      importErrors.value = res.errors || ['导入失败，请检查数据'];
      ElMessage.error(`导入失败：${res.failCount} 行数据有误`);
      return;
    }
    ElMessage.success(`导入成功 ${res.successCount} 行`);
    importVisible.value = false;
    await Promise.all([loadEntries(), loadSubjects()]);
  } finally {
    importing.value = false;
  }
}

function handleExport() {
  void ledgerApi.exportEntries({
    period: query.period,
    direction: activeDirection.value,
    deptId: query.deptId,
    subjectId: query.subjectId
  });
}

function handleDownloadTemplate() {
  void ledgerApi.downloadTemplate();
}

onMounted(async () => {
  await Promise.all([loadSubjects(), loadEntries()]);
});
</script>

<style scoped>
.ledger-entry-page {
  padding: 16px;
}
.query-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}
.flex-1 {
  flex: 1;
}
.sign-tip {
  margin-bottom: 8px;
}
.subject-path {
  font-weight: 500;
}
.negative {
  color: #f56c6c;
}
.form-tip {
  width: 100%;
  color: #909399;
  font-size: 12px;
  line-height: 18px;
  margin-top: 4px;
}
.form-tip.inline {
  width: auto;
  margin-left: 10px;
  margin-top: 0;
}
.form-tip.warn {
  color: #e6a23c;
}
.preview-box {
  width: 100%;
  padding: 8px 12px;
  background: #f5f7fa;
  border-radius: 4px;
  font-size: 13px;
  line-height: 20px;
}
.preview-box .sub {
  color: #909399;
  font-size: 12px;
}
.import-tip {
  margin-bottom: 12px;
}
.import-errors {
  margin-top: 12px;
  padding: 8px 12px;
  max-height: 220px;
  overflow-y: auto;
  background: #fef0f0;
  border-radius: 4px;
  font-size: 12px;
  line-height: 20px;
  color: #f56c6c;
}
.import-errors .title {
  font-weight: 600;
  margin-bottom: 4px;
}
</style>
