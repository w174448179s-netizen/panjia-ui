<template>
  <div class="app-container asset-page">
    <el-card shadow="never" class="filter-card">
      <el-form :model="queryParams" inline @submit.prevent>
        <el-form-item label="门店">
          <el-select v-model="queryParams.storeName" placeholder="全部门店" clearable style="width: 150px">
            <el-option v-for="item in storeOptions" :key="item.id" :label="item.paramValue" :value="item.paramValue" />
          </el-select>
        </el-form-item>
        <el-form-item label="类别">
          <el-select v-model="queryParams.category" placeholder="全部类别" clearable style="width: 140px">
            <el-option v-for="item in categoryOptions" :key="item.id" :label="item.paramValue" :value="item.paramValue" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="queryParams.status" placeholder="全部状态" clearable style="width: 120px">
            <el-option v-for="item in statusOptions" :key="item.id" :label="item.paramValue" :value="item.paramValue" />
          </el-select>
        </el-form-item>
        <el-form-item label="购置日期">
          <el-date-picker
            v-model="purchaseRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 240px"
            @change="handlePurchaseRange"
          />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input v-model="queryParams.keyword" placeholder="编号/名称/规格/供应商" clearable style="width: 200px" @keyup.enter="handleQuery" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <div class="toolbar">
        <div class="toolbar-left">
          <el-button v-hasPermi="['asset:ledger:add']" type="primary" icon="Plus" @click="handleAdd">新增资产</el-button>
          <el-button
            v-hasPermi="['asset:ledger:export']"
            type="success"
            plain
            icon="Download"
            :loading="exporting"
            @click="handleExport"
          >
            导出 Excel
          </el-button>
          <el-button
            v-hasPermi="['asset:ledger:remove']"
            type="danger"
            plain
            icon="Delete"
            :disabled="selectedIds.length === 0"
            @click="handleBatchDelete"
          >
            批量删除
          </el-button>
        </div>
        <span class="toolbar-tip">折旧按购置日与使用年限自动计算：月折旧 =（原值 − 原值 × 残值率）÷（年限 × 12）</span>
      </div>

      <el-table v-loading="loading" :data="list" border stripe height="520" @selection-change="handleSelectionChange">
        <el-table-column type="selection" width="46" fixed="left" />
        <el-table-column label="资产编号" prop="assetNo" width="130" fixed="left" />
        <el-table-column label="门店" prop="storeName" width="100" />
        <el-table-column label="资产名称" prop="assetName" min-width="190" show-overflow-tooltip />
        <el-table-column label="类别" prop="category" width="100" />
        <el-table-column label="规格型号" prop="specModel" width="130" show-overflow-tooltip />
        <el-table-column label="数量" prop="quantity" width="70" align="right" />
        <el-table-column label="单位" prop="unit" width="60" align="center" />
        <el-table-column label="购置日期" prop="purchaseDate" width="110" align="center" />
        <el-table-column label="单价" prop="unitPrice" width="100" align="right">
          <template #default="{ row }">{{ formatMoney(row.unitPrice) }}</template>
        </el-table-column>
        <el-table-column label="购置原值" prop="originalValue" width="110" align="right">
          <template #default="{ row }"><span class="money-strong">{{ formatMoney(row.originalValue) }}</span></template>
        </el-table-column>
        <el-table-column label="年限(年)" prop="usefulLife" width="80" align="right" />
        <el-table-column label="残值率" prop="residualRate" width="80" align="right">
          <template #default="{ row }">{{ formatPercent(row.residualRate) }}</template>
        </el-table-column>
        <el-table-column label="月折旧" prop="monthlyDepreciation" width="100" align="right">
          <template #default="{ row }">{{ formatMoney(row.monthlyDepreciation) }}</template>
        </el-table-column>
        <el-table-column label="已提月数" prop="depreciatedMonths" width="90" align="right" />
        <el-table-column label="累计折旧" prop="accumulatedDepreciation" width="110" align="right">
          <template #default="{ row }">{{ formatMoney(row.accumulatedDepreciation) }}</template>
        </el-table-column>
        <el-table-column label="账面净值" prop="netValue" width="110" align="right">
          <template #default="{ row }"><span class="money-strong">{{ formatMoney(row.netValue) }}</span></template>
        </el-table-column>
        <el-table-column label="净值率" prop="netRate" width="80" align="right">
          <template #default="{ row }">{{ formatPercent(row.netRate) }}</template>
        </el-table-column>
        <el-table-column label="存放位置" prop="location" width="110" show-overflow-tooltip />
        <el-table-column label="责任人" prop="keeper" width="100" />
        <el-table-column label="状态" prop="status" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="statusTagType(row.status)" effect="light">{{ row.status }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="保修到期" prop="warrantyEnd" width="110" align="center" />
        <el-table-column label="供应商" prop="supplier" width="120" show-overflow-tooltip />
        <el-table-column label="备注" prop="remark" width="160" show-overflow-tooltip />
        <el-table-column label="操作" width="130" fixed="right" align="center">
          <template #default="{ row }">
            <el-button v-hasPermi="['asset:ledger:edit']" link type="primary" icon="Edit" @click="handleUpdate(row)">编辑</el-button>
            <el-button v-hasPermi="['asset:ledger:remove']" link type="danger" icon="Delete" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div v-if="summary" class="summary-bar">
        <span>共 <b>{{ summary.itemCount }}</b> 项</span>
        <span>数量合计 <b>{{ summary.quantityTotal }}</b></span>
        <span>原值合计 <b>{{ formatMoney(summary.originalValue) }}</b></span>
        <span>累计折旧 <b>{{ formatMoney(summary.accumulatedDepreciation) }}</b></span>
        <span>账面净值 <b>{{ formatMoney(summary.netValue) }}</b></span>
        <span>净值率 <b>{{ formatPercent(summary.netRate) }}</b></span>
      </div>

      <pagination
        v-show="total > 0"
        v-model:page="queryParams.pageNum"
        v-model:limit="queryParams.pageSize"
        :total="total"
        @pagination="getList"
      />
    </el-card>

    <el-dialog v-model="dialog.visible" :title="dialog.title" width="900px" append-to-body destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="96px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="所属门店" prop="storeName">
              <el-select v-model="form.storeName" placeholder="请选择门店" style="width: 100%" @change="handleStoreChange">
                <el-option v-for="item in storeOptions" :key="item.id" :label="item.paramValue" :value="item.paramValue" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="资产编号" prop="assetNo">
              <el-input v-model="form.assetNo" placeholder="选择门店后自动生成">
                <template #append>
                  <el-button :loading="generatingNo" @click="generateNo">生成</el-button>
                </template>
              </el-input>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="资产名称" prop="assetName">
              <el-input v-model="form.assetName" placeholder="如：笔记本电脑" maxlength="200" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="资产类别" prop="category">
              <el-select v-model="form.category" placeholder="请选择类别" style="width: 100%">
                <el-option v-for="item in categoryOptions" :key="item.id" :label="item.paramValue" :value="item.paramValue" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="规格型号" prop="specModel">
              <el-input v-model="form.specModel" placeholder="选填" maxlength="120" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="数量" prop="quantity">
              <el-input-number v-model="form.quantity" :min="1" :precision="0" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="计量单位" prop="unit">
              <el-select v-model="form.unit" placeholder="请选择单位" clearable style="width: 100%">
                <el-option v-for="item in unitOptions" :key="item.id" :label="item.paramValue" :value="item.paramValue" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="购置日期" prop="purchaseDate">
              <el-date-picker v-model="form.purchaseDate" type="date" value-format="YYYY-MM-DD" placeholder="请选择日期" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="购置单价" prop="unitPrice">
              <el-input-number v-model="form.unitPrice" :min="0" :precision="2" :step="100" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="使用年限" prop="usefulLife">
              <el-input-number v-model="form.usefulLife" :min="0" :precision="0" style="width: 100%" />
              <div class="form-tip">0 表示不折旧（押金/保证金/备用金等）</div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="残值率" prop="residualRate">
              <el-input-number v-model="form.residualRate" :min="0" :max="1" :precision="2" :step="0.01" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="责任角色" prop="keeper">
              <el-select v-model="form.keeper" placeholder="请选择责任角色" clearable style="width: 100%">
                <el-option v-for="item in keeperOptions" :key="item.id" :label="item.paramValue" :value="item.paramValue" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="存放位置" prop="location">
              <el-input v-model="form.location" placeholder="如：办公区/前台" maxlength="120" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="资产状态" prop="status">
              <el-select v-model="form.status" placeholder="请选择状态" style="width: 100%">
                <el-option v-for="item in statusOptions" :key="item.id" :label="item.paramValue" :value="item.paramValue" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="供应商" prop="supplier">
              <el-input v-model="form.supplier" placeholder="选填" maxlength="120" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="保修到期" prop="warrantyEnd">
              <el-date-picker v-model="form.warrantyEnd" type="date" value-format="YYYY-MM-DD" placeholder="选填" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注" prop="remark">
              <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
            </el-form-item>
          </el-col>
        </el-row>

        <el-alert type="info" :closable="false" show-icon>
          <template #title>
            原值 {{ formatMoney(preview.original) }} ｜ 月折旧 {{ formatMoney(preview.monthly) }} ｜ 已提 {{ preview.months }} 个月 ｜
            累计折旧 {{ formatMoney(preview.accumulated) }} ｜ 账面净值 {{ formatMoney(preview.net) }}
          </template>
        </el-alert>
      </el-form>
      <template #footer>
        <el-button @click="dialog.visible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus';
import * as XLSX from 'xlsx';
import { assetApi } from '@/api/panjia/asset';
import type {
  AssetId,
  AssetParam,
  AssetParamOptions,
  AssetQuery,
  AssetRecord,
  AssetSaveForm,
  AssetSummary
} from '@/api/panjia/asset';

const loading = ref(false);
const exporting = ref(false);
const submitting = ref(false);
const generatingNo = ref(false);
const list = ref<AssetRecord[]>([]);
const total = ref(0);
const selectedIds = ref<AssetId[]>([]);
const summary = ref<AssetSummary | null>(null);
const purchaseRange = ref<string[]>([]);

const paramOptions = ref<AssetParamOptions>({});
const storeOptions = computed<AssetParam[]>(() => paramOptions.value.STORE || []);
const categoryOptions = computed<AssetParam[]>(() => paramOptions.value.CATEGORY || []);
const statusOptions = computed<AssetParam[]>(() => paramOptions.value.STATUS || []);
const unitOptions = computed<AssetParam[]>(() => paramOptions.value.UNIT || []);
const keeperOptions = computed<AssetParam[]>(() => paramOptions.value.KEEPER_ROLE || []);

const queryParams = reactive<AssetQuery>({
  pageNum: 1,
  pageSize: 10,
  storeName: '',
  category: '',
  status: '',
  keyword: '',
  purchaseDateStart: '',
  purchaseDateEnd: ''
});

const dialog = reactive({ visible: false, title: '新增资产', isEdit: false, editId: null as AssetId | null });
const formRef = ref<FormInstance>();
const form = ref<AssetSaveForm>(createEmptyForm());
const rules: FormRules = {
  storeName: [{ required: true, message: '请选择所属门店', trigger: 'change' }],
  assetName: [{ required: true, message: '请输入资产名称', trigger: 'blur' }],
  category: [{ required: true, message: '请选择资产类别', trigger: 'change' }],
  quantity: [{ required: true, message: '请输入数量', trigger: 'blur' }],
  purchaseDate: [{ required: true, message: '请选择购置日期', trigger: 'change' }],
  unitPrice: [{ required: true, message: '请输入购置单价', trigger: 'blur' }],
  usefulLife: [{ required: true, message: '请输入使用年限', trigger: 'blur' }],
  status: [{ required: true, message: '请选择资产状态', trigger: 'change' }]
};

function createEmptyForm(): AssetSaveForm {
  return {
    assetNo: '',
    storeName: '',
    assetName: '',
    category: '',
    specModel: '',
    quantity: 1,
    unit: '',
    purchaseDate: '',
    unitPrice: 0,
    usefulLife: 5,
    residualRate: 0.05,
    location: '',
    keeper: '',
    status: '在用',
    supplier: '',
    warrantyEnd: '',
    remark: ''
  };
}

const preview = computed(() => {
  const original = Number(form.value.unitPrice || 0) * Number(form.value.quantity || 0);
  const life = Number(form.value.usefulLife || 0);
  const rate = Number(form.value.residualRate || 0);
  let monthly = 0;
  let months = 0;
  if (life > 0) {
    monthly = Math.round(((original - original * rate) / (life * 12)) * 100) / 100;
    if (form.value.purchaseDate) {
      const start = new Date(form.value.purchaseDate);
      const now = new Date();
      const diff = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
      months = Math.max(0, Math.min(diff, life * 12));
    }
  }
  const accumulated = Math.round(monthly * months * 100) / 100;
  return { original, monthly, months, accumulated, net: original - accumulated };
});

async function loadOptions() {
  const options = await assetApi.paramOptions();
  paramOptions.value = options || {};
}

async function getList() {
  loading.value = true;
  try {
    const res = await assetApi.list(queryParams);
    list.value = res.rows || [];
    total.value = res.total || 0;
    const raw = (res.summary || {}) as Record<string, number | string>;
    summary.value =
      res.summary && Object.keys(res.summary).length
        ? {
            itemCount: Number(raw.itemCount || 0),
            quantityTotal: Number(raw.quantityTotal || 0),
            originalValue: Number(raw.originalValue || 0),
            accumulatedDepreciation: Number(raw.accumulatedDepreciation || 0),
            netValue: Number(raw.netValue || 0),
            netRate: Number(raw.netRate || 0)
          }
        : null;
  } finally {
    loading.value = false;
  }
}

function handleQuery() {
  queryParams.pageNum = 1;
  getList();
}

function resetQuery() {
  queryParams.pageNum = 1;
  queryParams.storeName = '';
  queryParams.category = '';
  queryParams.status = '';
  queryParams.keyword = '';
  queryParams.purchaseDateStart = '';
  queryParams.purchaseDateEnd = '';
  purchaseRange.value = [];
  getList();
}

function handlePurchaseRange(value: string[] | null) {
  queryParams.purchaseDateStart = value?.[0] || '';
  queryParams.purchaseDateEnd = value?.[1] || '';
}

function handleSelectionChange(rows: AssetRecord[]) {
  selectedIds.value = rows.map((row) => row.id);
}

function handleAdd() {
  dialog.isEdit = false;
  dialog.editId = null;
  dialog.title = '新增资产';
  form.value = createEmptyForm();
  dialog.visible = true;
}

function handleUpdate(row: any) {
  dialog.isEdit = true;
  dialog.editId = row.id;
  dialog.title = `编辑资产 - ${row.assetNo}`;
  form.value = {
    assetNo: row.assetNo,
    storeName: row.storeName,
    assetName: row.assetName,
    category: row.category,
    specModel: row.specModel || '',
    quantity: row.quantity,
    unit: row.unit || '',
    purchaseDate: row.purchaseDate || '',
    unitPrice: Number(row.unitPrice || 0),
    usefulLife: row.usefulLife,
    residualRate: Number(row.residualRate || 0),
    location: row.location || '',
    keeper: row.keeper || '',
    status: row.status,
    supplier: row.supplier || '',
    warrantyEnd: row.warrantyEnd || '',
    remark: row.remark || ''
  };
  dialog.visible = true;
}

async function handleStoreChange() {
  if (dialog.isEdit || !form.value.storeName) return;
  await generateNo();
}

async function generateNo() {
  if (!form.value.storeName) {
    ElMessage.warning('请先选择所属门店');
    return;
  }
  generatingNo.value = true;
  try {
    form.value.assetNo = await assetApi.nextAssetNo(form.value.storeName);
  } catch {
    // 门店未配置代码时后端已提示，这里保留手工填写编号
  } finally {
    generatingNo.value = false;
  }
}

async function submitForm() {
  if (!formRef.value) return;
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;
  submitting.value = true;
  try {
    if (dialog.isEdit && dialog.editId !== null) {
      await assetApi.updateAsset(dialog.editId, form.value);
      ElMessage.success('修改成功');
    } else {
      await assetApi.createAsset(form.value);
      ElMessage.success('新增成功');
    }
    dialog.visible = false;
    getList();
  } finally {
    submitting.value = false;
  }
}

async function handleDelete(row: any) {
  const confirmed = await ElMessageBox.confirm(`确认删除资产「${row.assetName}（${row.assetNo}）」？`, '删除确认', {
    type: 'warning'
  })
    .then(() => true)
    .catch(() => false);
  if (!confirmed) return;
  await assetApi.removeAsset([row.id]);
  ElMessage.success('删除成功');
  getList();
}

async function handleBatchDelete() {
  if (!selectedIds.value.length) return;
  const confirmed = await ElMessageBox.confirm(`确认删除选中的 ${selectedIds.value.length} 项资产？`, '批量删除确认', {
    type: 'warning'
  })
    .then(() => true)
    .catch(() => false);
  if (!confirmed) return;
  await assetApi.removeAsset(selectedIds.value);
  ElMessage.success('删除成功');
  getList();
}

async function handleExport() {
  exporting.value = true;
  try {
    const rows = await assetApi.exportList({ ...queryParams, pageNum: undefined, pageSize: undefined });
    const data = rows.map((row) => ({
      资产编号: row.assetNo,
      所属门店: row.storeName,
      资产名称: row.assetName,
      资产类别: row.category,
      规格型号: row.specModel || '',
      数量: row.quantity,
      单位: row.unit || '',
      购置日期: row.purchaseDate || '',
      购置单价: Number(row.unitPrice || 0),
      购置原值: Number(row.originalValue || 0),
      使用年限: row.usefulLife,
      残值率: formatPercent(row.residualRate),
      月折旧额: Number(row.monthlyDepreciation || 0),
      已计提月数: row.depreciatedMonths,
      累计折旧: Number(row.accumulatedDepreciation || 0),
      账面净值: Number(row.netValue || 0),
      净值率: formatPercent(row.netRate),
      存放位置: row.location || '',
      责任人: row.keeper || '',
      资产状态: row.status,
      供应商: row.supplier || '',
      保修到期: row.warrantyEnd || '',
      备注: row.remark || ''
    }));
    const worksheet = XLSX.utils.json_to_sheet(data);
    worksheet['!cols'] = [
      { wch: 14 }, { wch: 12 }, { wch: 30 }, { wch: 12 }, { wch: 16 }, { wch: 8 }, { wch: 8 }, { wch: 12 },
      { wch: 12 }, { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 14 },
      { wch: 10 }, { wch: 14 }, { wch: 12 }, { wch: 10 }, { wch: 16 }, { wch: 12 }, { wch: 28 }
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, '资产台账');
    XLSX.writeFile(workbook, `资产台账_${new Date().toISOString().slice(0, 10)}.xlsx`);
  } finally {
    exporting.value = false;
  }
}

function formatMoney(value: number | string | undefined | null) {
  const num = Number(value || 0);
  return num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatPercent(value: number | string | undefined | null) {
  const num = Number(value || 0) * 100;
  return `${num.toFixed(2)}%`;
}

function statusTagType(status: string) {
  const map: Record<string, 'success' | 'info' | 'warning' | 'danger' | 'primary'> = {
    在用: 'success',
    闲置: 'info',
    维修中: 'warning',
    已报废: 'danger',
    已调拨: 'primary'
  };
  return map[status] || 'info';
}

onMounted(async () => {
  await loadOptions();
  getList();
});
</script>

<style scoped>
.asset-page .filter-card {
  margin-bottom: 12px;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  gap: 12px;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 4px;
}

.toolbar-tip {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.summary-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  margin-top: 12px;
  padding: 10px 14px;
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
  color: var(--el-text-color-regular);
  font-size: 13px;
}

.summary-bar b {
  color: var(--el-color-primary);
}

.money-strong {
  font-weight: 600;
  color: var(--el-color-primary);
}

.form-tip {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 18px;
}
</style>
