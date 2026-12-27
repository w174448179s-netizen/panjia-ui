<template>
  <div class="app-container asset-param">
    <el-card shadow="never">
      <div class="toolbar">
        <el-tabs v-model="activeType" class="type-tabs">
          <el-tab-pane v-for="tab in tabs" :key="tab.value" :label="tab.label" :name="tab.value" />
        </el-tabs>
        <el-button v-hasPermi="['asset:param:add']" type="primary" icon="Plus" @click="handleAdd">新增参数</el-button>
      </div>

      <el-alert type="info" :closable="false" show-icon class="param-tip">
        <template #title>
          门店代码用于生成资产编号（MD-门店代码-流水号）；停用后不再出现在台账/盘点的下拉选项中，历史数据不受影响。
        </template>
      </el-alert>

      <el-table v-loading="loading" :data="rows" border stripe>
        <el-table-column label="参数类型" width="130">
          <template #default="{ row }">{{ typeLabel(row.paramType) }}</template>
        </el-table-column>
        <el-table-column label="参数值" prop="paramValue" min-width="160" />
        <el-table-column v-if="activeType === 'STORE'" label="门店代码" prop="paramCode" width="120" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.paramCode" effect="plain">{{ row.paramCode }}</el-tag>
            <span v-else class="text-muted">未配置</span>
          </template>
        </el-table-column>
        <el-table-column label="排序" prop="sortOrder" width="90" align="right" />
        <el-table-column label="状态" prop="status" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="row.status === '0' ? 'success' : 'info'" effect="light">
              {{ row.status === '0' ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="备注" prop="remark" min-width="180" show-overflow-tooltip />
        <el-table-column label="操作" width="130" align="center">
          <template #default="{ row }">
            <el-button v-hasPermi="['asset:param:edit']" link type="primary" icon="Edit" @click="handleUpdate(row)">编辑</el-button>
            <el-button v-hasPermi="['asset:param:remove']" link type="danger" icon="Delete" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialog.visible" :title="dialog.title" width="520px" append-to-body destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="96px">
        <el-form-item label="参数类型" prop="paramType">
          <el-select v-model="form.paramType" style="width: 100%" :disabled="dialog.isEdit">
            <el-option v-for="tab in tabs" :key="tab.value" :label="tab.label" :value="tab.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="参数值" prop="paramValue">
          <el-input v-model="form.paramValue" placeholder="请输入参数值" maxlength="60" />
        </el-form-item>
        <el-form-item v-if="form.paramType === 'STORE'" label="门店代码" prop="paramCode">
          <el-input v-model="form.paramCode" placeholder="如 TJ0，用于资产编号" maxlength="30" />
        </el-form-item>
        <el-form-item label="排序" prop="sortOrder">
          <el-input-number v-model="form.sortOrder" :min="0" :precision="0" style="width: 100%" />
        </el-form-item>
        <el-form-item label="状态" prop="status">
          <el-radio-group v-model="form.status">
            <el-radio value="0">启用</el-radio>
            <el-radio value="1">停用</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="200" show-word-limit />
        </el-form-item>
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
import type { AssetParam, AssetParamType } from '@/api/panjia/asset';

interface ParamTab {
  label: string;
  value: AssetParamType;
}

const tabs: ParamTab[] = [
  { label: '门店', value: 'STORE' },
  { label: '资产类别', value: 'CATEGORY' },
  { label: '资产状态', value: 'STATUS' },
  { label: '计量单位', value: 'UNIT' },
  { label: '责任人角色', value: 'KEEPER_ROLE' }
];

const loading = ref(false);
const submitting = ref(false);
const activeType = ref<AssetParamType>('STORE');
const allParams = ref<AssetParam[]>([]);
const rows = computed(() => allParams.value.filter((item) => item.paramType === activeType.value));

const dialog = reactive({ visible: false, title: '新增参数', isEdit: false, editId: null as string | number | null });
const formRef = ref<FormInstance>();
const form = ref<Partial<AssetParam>>(createEmptyForm());
const rules: FormRules = {
  paramType: [{ required: true, message: '请选择参数类型', trigger: 'change' }],
  paramValue: [{ required: true, message: '请输入参数值', trigger: 'blur' }],
  paramCode: [
    {
      validator: (_rule, value, callback) => {
        if (form.value.paramType === 'STORE' && !value) {
          callback(new Error('门店必须填写门店代码'));
          return;
        }
        callback();
      },
      trigger: 'blur'
    }
  ]
};

function createEmptyForm(): Partial<AssetParam> {
  return {
    paramType: activeType.value,
    paramValue: '',
    paramCode: '',
    sortOrder: 0,
    status: '0',
    remark: ''
  };
}

function typeLabel(value: string) {
  return tabs.find((tab) => tab.value === value)?.label || value;
}

async function getList() {
  loading.value = true;
  try {
    allParams.value = await assetApi.listParams();
  } finally {
    loading.value = false;
  }
}

function handleAdd() {
  dialog.isEdit = false;
  dialog.editId = null;
  dialog.title = `新增${typeLabel(activeType.value)}`;
  form.value = createEmptyForm();
  dialog.visible = true;
}

function handleUpdate(row: any) {
  dialog.isEdit = true;
  dialog.editId = row.id;
  dialog.title = `编辑${typeLabel(row.paramType)}`;
  form.value = {
    paramType: row.paramType,
    paramValue: row.paramValue,
    paramCode: row.paramCode || '',
    sortOrder: row.sortOrder,
    status: row.status,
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
      await assetApi.updateParam(dialog.editId, form.value);
      ElMessage.success('修改成功');
    } else {
      await assetApi.createParam(form.value);
      ElMessage.success('新增成功');
      if (form.value.paramType) {
        activeType.value = form.value.paramType as AssetParamType;
      }
    }
    dialog.visible = false;
    getList();
  } finally {
    submitting.value = false;
  }
}

async function handleDelete(row: any) {
  const confirmed = await ElMessageBox.confirm(
    `确认删除参数「${row.paramValue}」？删除后不影响历史台账中的文字记录。`,
    '删除确认',
    { type: 'warning' }
  )
    .then(() => true)
    .catch(() => false);
  if (!confirmed) return;
  await assetApi.removeParam(row.id);
  ElMessage.success('删除成功');
  getList();
}

onMounted(getList);
</script>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.type-tabs {
  flex: 1;
}

.param-tip {
  margin-bottom: 12px;
}

.text-muted {
  color: var(--el-text-color-placeholder);
}
</style>
