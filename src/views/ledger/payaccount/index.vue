<template>
  <div class="app-container pay-account-page">
    <el-card shadow="never">
      <div class="query-bar">
        <div>
          <span class="page-title">付款账户配置</span>
          <div class="page-tip">
            总监审核报销时可按申请门店自动带出默认付款账户；停用的账户不再出现在审核选项中。
          </div>
        </div>
        <div class="flex-1" />
        <el-button icon="Refresh" @click="loadList">刷新</el-button>
        <el-button type="primary" icon="Plus" v-hasPermi="['ledger:payaccount:add']" @click="openAdd">
          新增账户
        </el-button>
      </div>

      <el-table v-loading="loading" :data="rows" border size="small">
        <el-table-column prop="accountName" label="付款账户" min-width="200" show-overflow-tooltip />
        <el-table-column label="账户类型" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="row.accountType === 'CCB' ? 'info' : 'success'" size="small">
              {{ row.accountType === 'CCB' ? '建行私卡' : '对公账户' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="归属门店" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">{{ row.deptName || '全部门店可选' }}</template>
        </el-table-column>
        <el-table-column prop="sortOrder" label="排序" width="90" align="center" />
        <el-table-column label="状态" width="110" align="center">
          <template #default="{ row }">
            <el-switch
              v-model="row.status"
              active-value="0"
              inactive-value="1"
              :disabled="!hasEditPermi"
              @change="toggleStatus(row)"
            />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="140" align="center" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" v-hasPermi="['ledger:payaccount:edit']" @click="openEdit(row)">
              编辑
            </el-button>
            <el-button link type="danger" v-hasPermi="['ledger:payaccount:remove']" @click="handleDelete(row)">
              删除
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无付款账户" />
        </template>
      </el-table>
    </el-card>

    <el-dialog
      v-model="dialogVisible"
      :title="editing ? '编辑付款账户' : '新增付款账户'"
      width="560px"
      destroy-on-close
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-form-item label="账户名称" prop="accountName">
          <el-input v-model.trim="form.accountName" placeholder="如：花照天街公户" maxlength="100" />
        </el-form-item>
        <el-form-item label="账户类型" prop="accountType">
          <el-radio-group v-model="form.accountType">
            <el-radio value="CORP">对公账户</el-radio>
            <el-radio value="CCB">建行私卡</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="归属门店">
          <PanjiaDeptSelect v-model="form.deptId" :scope="false" placeholder="不绑定则全部门店可选" />
          <div class="form-tip">绑定门店后，该门店（含下属店组）的报销审核默认带出此账户。</div>
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="form.sortOrder" :min="0" :max="999" controls-position="right" />
          <span class="form-tip inline">数值越小越靠前，建行私卡建议放最后。</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submitForm">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import type { FormInstance, FormRules } from 'element-plus';
import PanjiaDeptSelect from '@/components/PanjiaDeptSelect/index.vue';
import { payAccountApi, type LedgerPayAccount, type PayAccountId } from '@/api/panjia/payAccount';
import { useUserStore } from '@/store/modules/user';

defineOptions({ name: 'LedgerPayAccount' });

const userStore = useUserStore();
const hasEditPermi = computed(() => (userStore.permissions || []).includes('ledger:payaccount:edit'));

const rows = ref<LedgerPayAccount[]>([]);
const loading = ref(false);
const saving = ref(false);
const dialogVisible = ref(false);
const editing = ref(false);

interface PayAccountForm {
  id?: PayAccountId;
  accountName: string;
  accountType: 'CORP' | 'CCB';
  deptId: PayAccountId | null;
  sortOrder: number;
  status?: string;
}

const form = reactive<PayAccountForm>({
  accountName: '',
  accountType: 'CORP',
  deptId: null,
  sortOrder: 0
});

const rules: FormRules = {
  accountName: [{ required: true, message: '请输入付款账户名称', trigger: 'blur' }],
  accountType: [{ required: true, message: '请选择账户类型', trigger: 'change' }]
};

const formRef = ref<FormInstance>();

const loadList = async () => {
  loading.value = true;
  try {
    rows.value = (await payAccountApi.list()) ?? [];
  } catch (e: any) {
    ElMessage.error(e?.message || '付款账户加载失败');
  } finally {
    loading.value = false;
  }
};

const resetForm = () => {
  form.id = undefined;
  form.accountName = '';
  form.accountType = 'CORP';
  form.deptId = null;
  form.sortOrder = 0;
  form.status = '0';
  formRef.value?.clearValidate();
};

const openAdd = () => {
  editing.value = false;
  resetForm();
  dialogVisible.value = true;
};

const openEdit = (row: any) => {
  editing.value = true;
  form.id = row.id;
  form.accountName = row.accountName;
  form.accountType = row.accountType;
  form.deptId = row.deptId ?? null;
  form.sortOrder = row.sortOrder ?? 0;
  form.status = row.status;
  dialogVisible.value = true;
};

const submitForm = async () => {
  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid) return;
  saving.value = true;
  try {
    const payload = {
      id: form.id,
      accountName: form.accountName,
      accountType: form.accountType,
      deptId: form.deptId,
      sortOrder: form.sortOrder,
      status: form.status
    };
    if (editing.value) {
      await payAccountApi.update(payload);
    } else {
      await payAccountApi.create(payload);
    }
    ElMessage.success(editing.value ? '已保存' : '已新增');
    dialogVisible.value = false;
    loadList();
  } catch (e: any) {
    ElMessage.error(e?.message || '保存失败');
  } finally {
    saving.value = false;
  }
};

const toggleStatus = async (row: any) => {
  try {
    await payAccountApi.update({ id: row.id, status: row.status });
    ElMessage.success(row.status === '0' ? '已启用' : '已停用');
  } catch (e: any) {
    ElMessage.error(e?.message || '状态修改失败');
    loadList();
  }
};

const handleDelete = async (row: any) => {
  try {
    await ElMessageBox.confirm(`确认删除付款账户「${row.accountName}」？`, '删除付款账户', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    });
  } catch {
    return;
  }
  try {
    await payAccountApi.remove(row.id);
    ElMessage.success('已删除');
    loadList();
  } catch (e: any) {
    ElMessage.error(e?.message || '删除失败');
  }
};

onMounted(loadList);
</script>

<style scoped lang="scss">
.pay-account-page {
  .query-bar {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin-bottom: 12px;
  }

  .page-title {
    font-size: 16px;
    font-weight: 600;
  }

  .page-tip {
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .flex-1 {
    flex: 1;
  }

  .form-tip {
    width: 100%;
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .form-tip.inline {
    width: auto;
    margin: 0 0 0 10px;
  }
}
</style>
