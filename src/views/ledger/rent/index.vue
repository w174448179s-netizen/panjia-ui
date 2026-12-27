<template>
  <div class="app-container rent-page">
    <div class="page-header">
      <div>
        <div class="page-title">门店租金管理</div>
        <div class="page-subtitle">
          录入起租日与付款方式，系统按周期推算交租日并提醒；租金自动折算月租计入「部门收支 → 房屋租金」
        </div>
      </div>
      <div class="page-actions">
        <el-button type="primary" icon="Plus" v-hasPermi="['ledger:rent:add']" @click="openCreate">新增租赁</el-button>
        <el-button icon="Setting" v-hasPermi="['ledger:rent:config']" @click="openConfig">提醒设置</el-button>
        <el-button icon="Refresh" @click="loadAll">刷新</el-button>
      </div>
    </div>

    <el-alert v-if="dueList.length" type="warning" :closable="false" class="due-alert" show-icon>
      <template #title>
        <span class="due-title">有 {{ dueList.length }} 家门店需要交租：</span>
        <span v-for="(item, index) in dueList" :key="item.id" class="due-item">
          {{ item.deptName }}（{{ cycleLabel(item.payCycle) }} {{ formatMoney(item.rentAmount) }} 元，
          {{ item.nextPayDate }}<template v-if="(item.daysLeft ?? 0) < 0">，已逾期 {{ Math.abs(item.daysLeft ?? 0) }} 天</template
          ><template v-else-if="item.daysLeft === 0">，今天到期</template
          ><template v-else>，还剩 {{ item.daysLeft }} 天</template>）<span v-if="index < dueList.length - 1">；</span>
        </span>
      </template>
    </el-alert>

    <el-card shadow="never">
      <el-form :inline="true" class="filter-form" @submit.prevent>
        <el-form-item label="门店">
          <PanjiaDeptSelect
            v-model="query.deptId"
            :scope="false"
            placeholder="全部门店"
            width="180px"
            @change="loadList"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" placeholder="全部" clearable style="width: 130px" @change="loadList">
            <el-option label="提醒中" value="ACTIVE" />
            <el-option label="已结束" value="FINISHED" />
            <el-option label="已退租" value="STOPPED" />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model.trim="query.keyword"
            placeholder="门店名称 / 备注"
            clearable
            style="width: 200px"
            @keyup.enter="loadList"
            @clear="loadList"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="loadList">搜索</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <el-table v-loading="loading" :data="rows" border size="small" row-key="id">
        <el-table-column prop="deptName" label="门店" min-width="130" show-overflow-tooltip />
        <el-table-column label="付款方式" width="100" align="center">
          <template #default="{ row }">{{ cycleLabel(row.payCycle) }}</template>
        </el-table-column>
        <el-table-column prop="startDate" label="起租日" width="110" align="center" />
        <el-table-column label="租赁止日" width="110" align="center">
          <template #default="{ row }">{{ row.endDate || '长期' }}</template>
        </el-table-column>
        <el-table-column label="每期租金" width="120" align="right">
          <template #default="{ row }">{{ formatMoney(row.rentAmount) }}</template>
        </el-table-column>
        <el-table-column label="下次交租日" width="120" align="center">
          <template #default="{ row }">
            <span v-if="row.status === 'ACTIVE'">{{ row.nextPayDate || '—' }}</span>
            <span v-else class="muted">{{ row.nextPayDate || '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="剩余天数" width="110" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.status !== 'ACTIVE'" type="info" size="small">
              {{ row.status === 'FINISHED' ? '已结束' : '已退租' }}
            </el-tag>
            <el-tag v-else-if="row.daysLeft === null || row.daysLeft === undefined" type="info" size="small">—</el-tag>
            <el-tag v-else :type="daysTagType(row.daysLeft)" size="small">{{ daysText(row.daysLeft) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="提前提醒" width="90" align="center">
          <template #default="{ row }">{{ row.remindDays }} 天</template>
        </el-table-column>
        <el-table-column prop="lastPaidDate" label="最近交租" width="110" align="center">
          <template #default="{ row }">{{ row.lastPaidDate || '—' }}</template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="120" show-overflow-tooltip />
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'" size="small">
              {{ statusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="280" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="row.status === 'ACTIVE' && row.nextPayDate"
              link
              type="primary"
              v-hasPermi="['ledger:rent:paid']"
              @click="openPaid(row)"
            >
              确认交租
            </el-button>
            <el-button link type="warning" v-hasPermi="['ledger:rent:adjust']" @click="openAdjust(row)">
              调整租金
            </el-button>
            <el-button link @click="openHistory(row)">历史</el-button>
            <el-button link type="primary" v-hasPermi="['ledger:rent:edit']" @click="openEdit(row)">编辑</el-button>
            <el-button link type="danger" v-hasPermi="['ledger:rent:remove']" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 新增 / 编辑 -->
    <el-dialog v-model="formVisible" :title="isEdit ? '编辑租赁' : '新增租赁'" width="560px" destroy-on-close>
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-form-item label="门店" prop="deptId">
          <PanjiaDeptSelect v-model="form.deptId" :scope="false" placeholder="选择门店" />
        </el-form-item>
        <el-form-item label="付款方式" prop="payCycle">
          <el-select v-model="form.payCycle" style="width: 100%">
            <el-option v-for="opt in cycleOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="起租日" prop="startDate">
          <el-date-picker v-model="form.startDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          <div class="form-tip">起租日即首期交租日，之后按付款方式逐期推算（如 1 月 31 日起租，月付下一期为 2 月末）。</div>
        </el-form-item>
        <el-form-item label="租赁止日">
          <el-date-picker
            v-model="form.endDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="不填表示长期"
            clearable
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="每期租金" prop="rentAmount">
          <el-input-number v-model="form.rentAmount" :min="0" :precision="2" :step="100" controls-position="right" style="width: 100%" />
          <div class="form-tip">涨租/降租直接修改金额并选择生效日期，历史租金会自动留痕可查。</div>
        </el-form-item>
        <el-form-item v-if="isEdit" label="变更生效日">
          <el-date-picker v-model="form.effectiveDate" type="date" value-format="YYYY-MM-DD" placeholder="默认今天" clearable style="width: 100%" />
          <div class="form-tip">仅当本次修改了租金金额时生效，作为新租金开始生效的日期。</div>
        </el-form-item>
        <el-form-item label="提前提醒" prop="remindDays">
          <el-select v-model="form.remindDays" style="width: 100%">
            <el-option v-for="day in remindOptions" :key="day" :label="`提前 ${day} 天`" :value="day" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="isEdit" label="状态">
          <el-radio-group v-model="form.status">
            <el-radio value="ACTIVE">提醒中</el-radio>
            <el-radio value="STOPPED">已退租（不再提醒）</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submitForm">保存</el-button>
      </template>
    </el-dialog>

    <!-- 确认交租 -->
    <el-dialog v-model="paidVisible" title="确认交租" width="480px" destroy-on-close>
      <el-form label-width="110px">
        <el-form-item label="门店">{{ paidRow?.deptName }}</el-form-item>
        <el-form-item label="本期交租日">{{ paidRow?.nextPayDate }}</el-form-item>
        <el-form-item label="应交租金">{{ formatMoney(paidRow?.rentAmount) }} 元</el-form-item>
        <el-form-item label="交租日期">
          <el-date-picker v-model="paidForm.paidDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
        <el-form-item label="实交金额">
          <el-input-number v-model="paidForm.amount" :min="0" :precision="2" :step="100" controls-position="right" style="width: 100%" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="paidForm.remark" type="textarea" :rows="2" maxlength="500" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="paidVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submitPaid">确认已交</el-button>
      </template>
    </el-dialog>

    <!-- 调整租金 -->
    <el-dialog v-model="adjustVisible" title="调整租金（涨租 / 降租）" width="480px" destroy-on-close>
      <el-form label-width="110px">
        <el-form-item label="门店">{{ adjustRow?.deptName }}</el-form-item>
        <el-form-item label="当前租金">{{ formatMoney(adjustRow?.rentAmount) }} 元</el-form-item>
        <el-form-item label="调整后租金" required>
          <el-input-number v-model="adjustForm.afterAmount" :min="0" :precision="2" :step="100" controls-position="right" style="width: 100%" />
        </el-form-item>
        <el-form-item label="生效日期">
          <el-date-picker v-model="adjustForm.effectiveDate" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
        <el-form-item label="调整原因">
          <el-input v-model="adjustForm.reason" type="textarea" :rows="2" maxlength="500" placeholder="如：合同约定每年递增 5%" />
        </el-form-item>
      </el-form>
      <div class="form-tip dialog-tip">调整后只影响生效日之后各期，原租金与变更记录保留在「历史」中可查。</div>
      <template #footer>
        <el-button @click="adjustVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submitAdjust">保存</el-button>
      </template>
    </el-dialog>

    <!-- 历史 -->
    <el-dialog v-model="historyVisible" :title="`历史记录 - ${historyRow?.deptName || ''}`" width="720px" destroy-on-close>
      <el-tabs v-model="historyTab">
        <el-tab-pane label="交租记录" name="payment">
          <el-table :data="payments" border size="small">
            <el-table-column prop="periodDate" label="本期交租日" width="130" align="center" />
            <el-table-column label="实交金额" width="130" align="right">
              <template #default="{ row }">{{ formatMoney(row.amount) }}</template>
            </el-table-column>
            <el-table-column prop="paidDate" label="交租日期" width="130" align="center" />
            <el-table-column prop="remark" label="备注" min-width="140" show-overflow-tooltip />
          </el-table>
          <el-empty v-if="!payments.length" description="暂无交租记录" :image-size="60" />
        </el-tab-pane>
        <el-tab-pane label="租金变更" name="change">
          <el-table :data="changeList" border size="small">
            <el-table-column prop="effectiveDate" label="生效日期" width="130" align="center" />
            <el-table-column label="调整前" width="120" align="right">
              <template #default="{ row }">{{ formatMoney(row.beforeAmount) }}</template>
            </el-table-column>
            <el-table-column label="调整后" width="120" align="right">
              <template #default="{ row }">{{ formatMoney(row.afterAmount) }}</template>
            </el-table-column>
            <el-table-column label="类型" width="80" align="center">
              <template #default="{ row }">
                <el-tag :type="row.changeType === 'UP' ? 'danger' : 'success'" size="small">
                  {{ row.changeType === 'UP' ? '涨租' : '降租' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="reason" label="原因" min-width="140" show-overflow-tooltip />
          </el-table>
          <el-empty v-if="!changeList.length" description="暂无租金变更" :image-size="60" />
        </el-tab-pane>
      </el-tabs>
    </el-dialog>

    <!-- 提醒设置 -->
    <el-dialog v-model="configVisible" title="提醒设置" width="520px" destroy-on-close>
      <el-form label-width="100px">
        <el-form-item label="提醒角色">
          <el-select v-model="configForm.roleIds" multiple filterable style="width: 100%" placeholder="选择接收交租提醒的角色">
            <el-option v-for="role in roleOptions" :key="String(role.roleId)" :label="role.roleName" :value="String(role.roleId)" />
          </el-select>
          <div class="form-tip">
            当前：{{ selectedRoleNames || '未配置' }}。后续如需改为助理兼出纳，在这里调整角色即可，无需改代码。
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="configVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submitConfig">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  rentApi,
  type RentAmountChange,
  type RentItem,
  type RentPayCycle,
  type RentPayment,
  type RentRoleOption,
  type RentSavePayload,
  type RentStatus
} from '@/api/panjia/rent';

const cycleOptions = [
  { label: '月付', value: 'MONTH' },
  { label: '季付', value: 'QUARTER' },
  { label: '半年付', value: 'HALF_YEAR' },
  { label: '年付', value: 'YEAR' }
];
const remindOptions = [1, 10, 15, 30];

const loading = ref(false);
const saving = ref(false);
const rows = ref<RentItem[]>([]);
const dueList = ref<RentItem[]>([]);

const query = reactive({
  deptId: null as string | number | null,
  status: '' as RentStatus | '',
  keyword: ''
});

const formVisible = ref(false);
const isEdit = ref(false);
const formRef = ref();
const form = reactive({
  id: undefined as string | number | undefined,
  deptId: null as string | number | null,
  payCycle: 'MONTH' as RentPayCycle,
  startDate: '',
  endDate: '' as string | null,
  rentAmount: 0,
  remindDays: 10,
  effectiveDate: '' as string,
  status: 'ACTIVE' as RentStatus,
  remark: ''
});

const rules = {
  deptId: [{ required: true, message: '请选择门店', trigger: 'change' }],
  payCycle: [{ required: true, message: '请选择付款方式', trigger: 'change' }],
  startDate: [{ required: true, message: '请选择起租日', trigger: 'change' }],
  rentAmount: [{ required: true, message: '请输入每期租金', trigger: 'blur' }],
  remindDays: [{ required: true, message: '请选择提前提醒天数', trigger: 'change' }]
};

const paidVisible = ref(false);
const paidRow = ref<RentItem | null>(null);
const paidForm = reactive({ paidDate: today(), amount: 0, remark: '' });

const adjustVisible = ref(false);
const adjustRow = ref<RentItem | null>(null);
const adjustForm = reactive({ afterAmount: 0, effectiveDate: today(), reason: '' });

const historyVisible = ref(false);
const historyTab = ref('payment');
const historyRow = ref<RentItem | null>(null);
const payments = ref<RentPayment[]>([]);
const changeList = ref<RentAmountChange[]>([]);

const configVisible = ref(false);
const roleOptions = ref<RentRoleOption[]>([]);
const configForm = reactive({ roleIds: [] as string[], roleNames: '' });

/** 已选角色的名称（优先按下拉选项回显，找不到时用后端返回的名称兜底） */
const selectedRoleNames = computed(() => {
  const nameMap = new Map(roleOptions.value.map((role) => [String(role.roleId), role.roleName]));
  const names = configForm.roleIds.map((id) => nameMap.get(String(id)) || '').filter(Boolean);
  return names.length ? names.join('、') : configForm.roleNames;
});

function today() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const cycleLabel = (cycle?: string) => cycleOptions.find((o) => o.value === cycle)?.label || cycle || '—';
const statusLabel = (status?: string) =>
  status === 'ACTIVE' ? '提醒中' : status === 'FINISHED' ? '已结束' : status === 'STOPPED' ? '已退租' : '—';
const formatMoney = (value?: number | string | null) => {
  if (value === null || value === undefined) return '0.00';
  return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
const daysTagType = (days: number) => {
  if (days <= 0) return 'danger';
  if (days <= 7) return 'warning';
  return 'info';
};
const daysText = (days: number) => {
  if (days < 0) return `逾期 ${Math.abs(days)} 天`;
  if (days === 0) return '今天到期';
  return `${days} 天`;
};

async function loadList() {
  loading.value = true;
  try {
    rows.value = await rentApi.list({ ...query, status: query.status || undefined });
  } finally {
    loading.value = false;
  }
}

async function loadDue() {
  try {
    dueList.value = await rentApi.due();
  } catch (e) {
    dueList.value = [];
  }
}

function loadAll() {
  loadList();
  loadDue();
}

function resetQuery() {
  query.deptId = null;
  query.status = '';
  query.keyword = '';
  loadList();
}

function resetForm() {
  form.id = undefined;
  form.deptId = null;
  form.payCycle = 'MONTH';
  form.startDate = '';
  form.endDate = '';
  form.rentAmount = 0;
  form.remindDays = 10;
  form.effectiveDate = '';
  form.status = 'ACTIVE';
  form.remark = '';
}

function openCreate() {
  isEdit.value = false;
  resetForm();
  form.startDate = today();
  formVisible.value = true;
}

function openEdit(row: any) {
  const item = row as RentItem;
  isEdit.value = true;
  resetForm();
  Object.assign(form, {
    id: item.id,
    deptId: item.deptId,
    payCycle: item.payCycle,
    startDate: item.startDate,
    endDate: item.endDate || '',
    rentAmount: Number(item.rentAmount ?? 0),
    remindDays: item.remindDays ?? 10,
    effectiveDate: today(),
    status: item.status === 'STOPPED' ? 'STOPPED' : 'ACTIVE',
    remark: item.remark || ''
  });
  formVisible.value = true;
}

async function submitForm() {
  await formRef.value?.validate();
  saving.value = true;
  try {
    const payload: RentSavePayload = {
      id: form.id,
      deptId: form.deptId,
      payCycle: form.payCycle,
      startDate: form.startDate,
      endDate: form.endDate || null,
      rentAmount: form.rentAmount,
      remindDays: form.remindDays,
      effectiveDate: form.effectiveDate || undefined,
      remark: form.remark,
      status: form.status
    };
    if (isEdit.value) {
      await rentApi.update(payload);
      ElMessage.success('租赁信息已更新');
    } else {
      await rentApi.create(payload);
      ElMessage.success('租赁已新增，将按周期提醒交租');
    }
    formVisible.value = false;
    loadAll();
  } finally {
    saving.value = false;
  }
}

function openPaid(row: any) {
  const item = row as RentItem;
  paidRow.value = item;
  paidForm.paidDate = today();
  paidForm.amount = Number(item.rentAmount ?? 0);
  paidForm.remark = '';
  paidVisible.value = true;
}

async function submitPaid() {
  if (!paidRow.value) return;
  saving.value = true;
  try {
    const next = await rentApi.confirmPaid(paidRow.value.id, {
      paidDate: paidForm.paidDate,
      amount: paidForm.amount,
      remark: paidForm.remark
    });
    paidVisible.value = false;
    ElMessage.success(next ? `已确认交租，下次交租日 ${next}` : '已确认交租，该租赁已结束');
    loadAll();
  } finally {
    saving.value = false;
  }
}

function openAdjust(row: any) {
  const item = row as RentItem;
  adjustRow.value = item;
  adjustForm.afterAmount = Number(item.rentAmount ?? 0);
  adjustForm.effectiveDate = today();
  adjustForm.reason = '';
  adjustVisible.value = true;
}

async function submitAdjust() {
  if (!adjustRow.value) return;
  if (!adjustForm.afterAmount && adjustForm.afterAmount !== 0) {
    ElMessage.warning('请输入调整后的租金');
    return;
  }
  saving.value = true;
  try {
    await rentApi.adjust(adjustRow.value.id, {
      afterAmount: adjustForm.afterAmount,
      effectiveDate: adjustForm.effectiveDate,
      reason: adjustForm.reason
    });
    adjustVisible.value = false;
    ElMessage.success('租金已调整，历史租金已保留');
    loadAll();
  } finally {
    saving.value = false;
  }
}

async function openHistory(row: any) {
  const item = row as RentItem;
  historyRow.value = item;
  historyTab.value = 'payment';
  historyVisible.value = true;
  const [pays, changes] = await Promise.all([rentApi.payments(item.id), rentApi.changes(item.id)]);
  payments.value = pays || [];
  changeList.value = changes || [];
}

async function handleDelete(row: any) {
  const item = row as RentItem;
  await ElMessageBox.confirm(`确定删除「${item.deptName}」的交租提醒？交租记录与租金变更历史将一并删除。`, '提示', {
    type: 'warning'
  });
  await rentApi.remove(item.id);
  ElMessage.success('已删除');
  loadAll();
}

async function openConfig() {
  configVisible.value = true;
  const [cfg, options] = await Promise.all([rentApi.getConfig(), rentApi.roleOptions()]);
  // 合并「全部启用角色」与「已配置角色」：即使角色被停用，回显也显示角色名而不是数字 ID
  const merged = new Map<string, RentRoleOption>();
  for (const role of [...(options || []), ...(cfg?.roles || [])]) {
    const id = String(role.roleId);
    if (!id || merged.has(id)) continue;
    merged.set(id, { roleId: id, roleName: role.roleName || '已失效角色' });
  }
  roleOptions.value = [...merged.values()];
  configForm.roleIds = (cfg?.roleIds || []).map(String);
  configForm.roleNames = cfg?.roleNames || '';
}

async function submitConfig() {
  if (!configForm.roleIds.length) {
    ElMessage.warning('请至少选择一个提醒角色');
    return;
  }
  saving.value = true;
  try {
    // 角色 ID 为 19 位长整型，转 Number 会丢精度（…0010 → …0000），必须以字符串提交
    await rentApi.saveConfig(configForm.roleIds);
    configVisible.value = false;
    ElMessage.success('提醒角色已保存');
  } finally {
    saving.value = false;
  }
}

onMounted(loadAll);
</script>

<style scoped>
.rent-page {
  padding: 16px;
}
.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
}
.page-title {
  font-size: 18px;
  font-weight: 600;
}
.page-subtitle {
  margin-top: 4px;
  color: #909399;
  font-size: 12px;
}
.page-actions {
  display: flex;
  gap: 8px;
}
.due-alert {
  margin-bottom: 12px;
}
.due-title {
  font-weight: 600;
}
.due-item {
  line-height: 22px;
}
.filter-form {
  margin-bottom: 8px;
}
.muted {
  color: #c0c4cc;
}
.form-tip {
  width: 100%;
  color: #909399;
  font-size: 12px;
  line-height: 18px;
  margin-top: 4px;
}
.dialog-tip {
  padding-left: 12px;
}
</style>
