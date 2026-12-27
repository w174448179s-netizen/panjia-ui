<template>
  <div class="app-container asset-page">
    <el-card shadow="never" class="filter-card">
      <el-form :model="queryParams" inline @submit.prevent>
        <el-form-item label="盘点批次">
          <el-select v-model="queryParams.batchNo" placeholder="全部批次" clearable style="width: 140px">
            <el-option v-for="batch in batches" :key="batch" :label="batch" :value="batch" />
          </el-select>
        </el-form-item>
        <el-form-item label="门店">
          <el-select v-model="queryParams.storeName" placeholder="全部门店" clearable style="width: 150px">
            <el-option v-for="item in storeOptions" :key="item.id" :label="item.paramValue" :value="item.paramValue" />
          </el-select>
        </el-form-item>
        <el-form-item label="盘点日期">
          <el-date-picker
            v-model="checkRange"
            type="daterange"
            value-format="YYYY-MM-DD"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            style="width: 240px"
            @change="handleCheckRange"
          />
        </el-form-item>
        <el-form-item label="关键字">
          <el-input v-model="queryParams.keyword" placeholder="资产编号/名称" clearable style="width: 200px" @keyup.enter="handleQuery" />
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
          <el-button v-hasPermi="['asset:check:add']" type="primary" icon="Plus" @click="handleAdd">新增盘点</el-button>
          <el-button
            v-hasPermi="['asset:check:remove']"
            type="danger"
            plain
            icon="Delete"
            :disabled="selectedIds.length === 0"
            @click="handleBatchDelete"
          >
            批量删除
          </el-button>
        </div>
        <span class="toolbar-tip">差异数量 = 实盘数量 − 账面数量，保存时自动计算；结论留空将按差异自动判定</span>
      </div>

      <el-table v-loading="loading" :data="list" border stripe height="520" @selection-change="handleSelectionChange">
        <el-table-column type="selection" width="46" fixed="left" />
        <el-table-column label="盘点批次" prop="batchNo" width="110" fixed="left" />
        <el-table-column label="盘点日期" prop="checkDate" width="110" align="center" />
        <el-table-column label="门店" prop="storeName" width="110" />
        <el-table-column label="资产编号" prop="assetNo" width="130" />
        <el-table-column label="资产名称" prop="assetName" min-width="180" show-overflow-tooltip />
        <el-table-column label="账面数量" prop="bookQty" width="90" align="right" />
        <el-table-column label="实盘数量" prop="actualQty" width="90" align="right" />
        <el-table-column label="差异数量" prop="diffQty" width="90" align="right">
          <template #default="{ row }">
            <el-tag :type="diffTagType(row.diffQty)" effect="light">{{ row.diffQty > 0 ? `+${row.diffQty}` : row.diffQty }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="盘点结论" prop="conclusion" width="130">
          <template #default="{ row }">
            <el-tag :type="conclusionTagType(row.conclusion)" effect="plain">{{ row.conclusion || '—' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="保修状态" prop="warrantyStatus" width="100" align="center" />
        <el-table-column label="处置意见" prop="disposalOpinion" min-width="170" show-overflow-tooltip />
        <el-table-column label="盘点人" prop="checker" width="90" />
        <el-table-column label="复核人" prop="reviewer" width="90" />
        <el-table-column label="备注" prop="remark" min-width="150" show-overflow-tooltip />
        <el-table-column label="操作" width="130" fixed="right" align="center">
          <template #default="{ row }">
            <el-button v-hasPermi="['asset:check:edit']" link type="primary" icon="Edit" @click="handleUpdate(row)">编辑</el-button>
            <el-button v-hasPermi="['asset:check:remove']" link type="danger" icon="Delete" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <pagination
        v-show="total > 0"
        v-model:page="queryParams.pageNum"
        v-model:limit="queryParams.pageSize"
        :total="total"
        @pagination="getList"
      />
    </el-card>

    <el-dialog v-model="dialog.visible" :title="dialog.title" width="820px" append-to-body destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="96px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="盘点批次" prop="batchNo">
              <el-input v-model="form.batchNo" placeholder="如：2026-11" maxlength="20" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="盘点日期" prop="checkDate">
              <el-date-picker v-model="form.checkDate" type="date" value-format="YYYY-MM-DD" placeholder="请选择日期" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="选择资产" prop="assetNo">
              <el-select
                v-model="form.assetNo"
                placeholder="从资产台账选择（可输入编号）"
                filterable
                allow-create
                default-first-option
                clearable
                style="width: 100%"
                @change="handleAssetChange"
              >
                <el-option
                  v-for="item in assetOptions"
                  :key="item.id"
                  :label="`${item.assetNo}｜${item.storeName}｜${item.assetName}`"
                  :value="item.assetNo"
                />
              </el-select>
              <div class="form-tip">选择后自动回填门店、资产名称、账面数量与保修状态</div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="所属门店" prop="storeName">
              <el-select v-model="form.storeName" placeholder="请选择门店" style="width: 100%">
                <el-option v-for="item in storeOptions" :key="item.id" :label="item.paramValue" :value="item.paramValue" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="资产名称" prop="assetName">
              <el-input v-model="form.assetName" placeholder="请输入资产名称" maxlength="200" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="账面数量" prop="bookQty">
              <el-input-number v-model="form.bookQty" :min="0" :precision="0" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="实盘数量" prop="actualQty">
              <el-input-number v-model="form.actualQty" :min="0" :precision="0" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="盘点结论" prop="conclusion">
              <el-select v-model="form.conclusion" placeholder="留空自动判定" clearable filterable allow-create style="width: 100%">
                <el-option v-for="item in conclusionOptions" :key="item" :label="item" :value="item" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="保修状态" prop="warrantyStatus">
              <el-select v-model="form.warrantyStatus" placeholder="请选择" clearable style="width: 100%">
                <el-option v-for="item in warrantyOptions" :key="item" :label="item" :value="item" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="盘点人" prop="checker">
              <el-input v-model="form.checker" placeholder="选填" maxlength="60" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="复核人" prop="reviewer">
              <el-input v-model="form.reviewer" placeholder="选填" maxlength="60" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="处置意见" prop="disposalOpinion">
              <el-input v-model="form.disposalOpinion" type="textarea" :rows="2" maxlength="500" show-word-limit />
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
            差异数量：<b>{{ diffQty > 0 ? `+${diffQty}` : diffQty }}</b>
            <span v-if="form.conclusion"> ｜ 当前结论：{{ form.conclusion }}</span>
            <span v-else> ｜ 结论将按差异自动判定</span>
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
import { assetApi } from '@/api/panjia/asset';
import type {
  AssetCheckForm,
  AssetCheckQuery,
  AssetCheckRecord,
  AssetId,
  AssetOption,
  AssetParam,
  AssetParamOptions
} from '@/api/panjia/asset';

const loading = ref(false);
const submitting = ref(false);
const list = ref<AssetCheckRecord[]>([]);
const total = ref(0);
const selectedIds = ref<AssetId[]>([]);
const batches = ref<string[]>([]);
const assetOptions = ref<AssetOption[]>([]);
const checkRange = ref<string[]>([]);
const paramOptions = ref<AssetParamOptions>({});
const storeOptions = computed<AssetParam[]>(() => paramOptions.value.STORE || []);

const conclusionOptions = ['账实相符', '实物缺失', '盘盈', '已报废待处置', '其他'];
const warrantyOptions = ['保修内', '保修已过', '无保修'];

const queryParams = reactive<AssetCheckQuery>({
  pageNum: 1,
  pageSize: 10,
  batchNo: '',
  storeName: '',
  keyword: '',
  checkDateStart: '',
  checkDateEnd: ''
});

const dialog = reactive({ visible: false, title: '新增盘点', isEdit: false, editId: null as AssetId | null });
const formRef = ref<FormInstance>();
const form = ref<AssetCheckForm>(createEmptyForm());
const rules: FormRules = {
  batchNo: [{ required: true, message: '请输入盘点批次', trigger: 'blur' }],
  checkDate: [{ required: true, message: '请选择盘点日期', trigger: 'change' }],
  storeName: [{ required: true, message: '请选择所属门店', trigger: 'change' }],
  assetName: [{ required: true, message: '请输入资产名称', trigger: 'blur' }],
  bookQty: [{ required: true, message: '请输入账面数量', trigger: 'blur' }],
  actualQty: [{ required: true, message: '请输入实盘数量', trigger: 'blur' }]
};

const diffQty = computed(() => Number(form.value.actualQty || 0) - Number(form.value.bookQty || 0));

function currentBatch() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function createEmptyForm(): AssetCheckForm {
  return {
    batchNo: currentBatch(),
    checkDate: today(),
    storeName: '',
    assetNo: '',
    assetName: '',
    bookQty: 1,
    actualQty: 1,
    conclusion: '',
    warrantyStatus: '',
    disposalOpinion: '',
    checker: '',
    reviewer: '',
    remark: ''
  };
}

async function loadBaseData() {
  const [options, batchList, assetList] = await Promise.all([
    assetApi.paramOptions(),
    assetApi.checkBatches(),
    assetApi.assetOptions()
  ]);
  paramOptions.value = options || {};
  batches.value = batchList || [];
  assetOptions.value = assetList || [];
}

async function getList() {
  loading.value = true;
  try {
    const res = await assetApi.listChecks(queryParams);
    list.value = res.rows || [];
    total.value = res.total || 0;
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
  queryParams.batchNo = '';
  queryParams.storeName = '';
  queryParams.keyword = '';
  queryParams.checkDateStart = '';
  queryParams.checkDateEnd = '';
  checkRange.value = [];
  getList();
}

function handleCheckRange(value: string[] | null) {
  queryParams.checkDateStart = value?.[0] || '';
  queryParams.checkDateEnd = value?.[1] || '';
}

function handleSelectionChange(rows: AssetCheckRecord[]) {
  selectedIds.value = rows.map((row) => row.id);
}

function handleAssetChange(assetNo: string) {
  if (!assetNo) return;
  const asset = assetOptions.value.find((item) => item.assetNo === assetNo);
  if (!asset) return;
  form.value.storeName = asset.storeName;
  form.value.assetName = asset.assetName;
  form.value.bookQty = asset.quantity;
  form.value.warrantyStatus = deriveWarrantyStatus(asset.warrantyEnd);
}

function deriveWarrantyStatus(warrantyEnd?: string) {
  if (!warrantyEnd) return '无保修';
  return warrantyEnd < today() ? '保修已过' : '保修内';
}

function handleAdd() {
  dialog.isEdit = false;
  dialog.editId = null;
  dialog.title = '新增盘点';
  form.value = createEmptyForm();
  dialog.visible = true;
}

function handleUpdate(row: any) {
  dialog.isEdit = true;
  dialog.editId = row.id;
  dialog.title = `编辑盘点 - ${row.assetNo || row.assetName}`;
  form.value = {
    batchNo: row.batchNo,
    checkDate: row.checkDate,
    storeName: row.storeName,
    assetNo: row.assetNo || '',
    assetName: row.assetName,
    bookQty: row.bookQty,
    actualQty: row.actualQty,
    conclusion: row.conclusion || '',
    warrantyStatus: row.warrantyStatus || '',
    disposalOpinion: row.disposalOpinion || '',
    checker: row.checker || '',
    reviewer: row.reviewer || '',
    remark: row.remark || ''
  };
  dialog.visible = true;
}

async function submitForm() {
  if (!formRef.value) return;
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;
  submitting.value = true;
  try {
    if (dialog.isEdit && dialog.editId !== null) {
      await assetApi.updateCheck(dialog.editId, form.value);
      ElMessage.success('修改成功');
    } else {
      await assetApi.createCheck(form.value);
      ElMessage.success('新增成功');
    }
    dialog.visible = false;
    loadBaseData();
    getList();
  } finally {
    submitting.value = false;
  }
}

async function handleDelete(row: any) {
  const confirmed = await ElMessageBox.confirm(`确认删除该条盘点记录（${row.assetName}）？`, '删除确认', { type: 'warning' })
    .then(() => true)
    .catch(() => false);
  if (!confirmed) return;
  await assetApi.removeCheck([row.id]);
  ElMessage.success('删除成功');
  getList();
}

async function handleBatchDelete() {
  if (!selectedIds.value.length) return;
  const confirmed = await ElMessageBox.confirm(`确认删除选中的 ${selectedIds.value.length} 条盘点记录？`, '批量删除确认', {
    type: 'warning'
  })
    .then(() => true)
    .catch(() => false);
  if (!confirmed) return;
  await assetApi.removeCheck(selectedIds.value);
  ElMessage.success('删除成功');
  getList();
}

function diffTagType(diff: number) {
  if (diff === 0) return 'success';
  return diff > 0 ? 'warning' : 'danger';
}

function conclusionTagType(conclusion?: string) {
  if (!conclusion) return 'info';
  if (conclusion.includes('相符')) return 'success';
  if (conclusion.includes('缺失')) return 'danger';
  if (conclusion.includes('盘盈')) return 'warning';
  if (conclusion.includes('报废')) return 'info';
  return 'info';
}

onMounted(async () => {
  await loadBaseData();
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

.form-tip {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 18px;
}
</style>
