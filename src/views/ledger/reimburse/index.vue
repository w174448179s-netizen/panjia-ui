<template>
  <div class="app-container reimburse-page">
    <div class="page-header">
      <div>
        <div class="page-title">报销管理</div>
        <div class="page-subtitle">发起 → 总监审核（指定付款账户）→ 出纳转账 → 计入部门收支成本</div>
      </div>
      <div class="page-actions">
        <el-button type="primary" icon="Plus" v-hasPermi="['ledger:reimburse:add']" @click="openCreate">
          发起报销
        </el-button>
        <el-button icon="Refresh" @click="getList">刷新</el-button>
      </div>
    </div>

    <el-card shadow="never">
      <el-form :inline="true" class="filter-form" @submit.prevent>
        <el-form-item label="申请月份">
          <el-date-picker
            v-model="query.month"
            type="month"
            value-format="YYYY-MM"
            placeholder="选择月份"
            clearable
            style="width: 140px"
            @change="handleSearch"
          />
        </el-form-item>
        <el-form-item label="申请门店">
          <PanjiaDeptSelect
            v-model="query.deptId"
            :scope="false"
            leaf-only
            placeholder="全部门店"
            width="180px"
            @change="handleSearch"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 140px" @change="handleSearch">
            <el-option v-for="opt in statusOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model.trim="query.keyword"
            placeholder="单号 / 收款方 / 流水号"
            clearable
            style="width: 220px"
            @keyup.enter="handleSearch"
            @clear="handleSearch"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleSearch">搜索</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <el-table v-loading="loading" :data="rows" border size="small" row-key="id">
        <el-table-column prop="applyNo" label="报销单号" width="185" show-overflow-tooltip />
        <el-table-column prop="deptName" label="申请门店" width="120" show-overflow-tooltip />
        <el-table-column prop="applicantName" label="申请人" width="90" align="center" />
        <el-table-column prop="itemSummary" label="报销科目" min-width="220" show-overflow-tooltip />
        <el-table-column label="金额" width="120" align="right">
          <template #default="{ row }">{{ formatMoney(row.totalAmount) }}</template>
        </el-table-column>
        <el-table-column prop="payeeName" label="收款方" min-width="130" show-overflow-tooltip />
        <el-table-column label="状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="statusTagType(row.status)" size="small">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="付款账户" width="130" align="center">
          <template #default="{ row }">
            {{ row.paymentAccountName || payAccountLabel(row.paymentAccountType) }}
          </template>
        </el-table-column>
        <el-table-column prop="transactionSerialNo" label="交易流水号" width="160" show-overflow-tooltip />
        <el-table-column prop="createTime" label="申请时间" width="155" align="center">
          <template #default="{ row }">{{ formatTime(row.createTime) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="290" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDetail(row)">查看</el-button>
            <el-button
              v-if="row.status === 'SUBMITTED'"
              link
              type="success"
              v-hasPermi="['ledger:reimburse:audit']"
              @click="openAudit(row)"
            >
              审核
            </el-button>
            <el-button
              v-if="row.status === 'SUBMITTED' && String(row.applicantId) === currentUserId"
              link
              type="warning"
              @click="handleWithdraw(row)"
            >
              撤回
            </el-button>
            <el-button
              v-if="row.status === 'APPROVED'"
              link
              type="success"
              v-hasPermi="['ledger:reimburse:pay']"
              @click="openPaid(row)"
            >
              确认已转账
            </el-button>
            <el-button
              v-if="row.status === 'APPROVED' || row.status === 'PAID'"
              link
              type="danger"
              v-hasPermi="['ledger:reimburse:void']"
              @click="handleVoid(row)"
            >
              作废
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无报销单" />
        </template>
      </el-table>

      <el-pagination
        v-if="total > 0"
        v-model:current-page="pageQuery.pageNum"
        v-model:page-size="pageQuery.pageSize"
        :page-sizes="[20, 50, 100]"
        :total="total"
        layout="total, sizes, prev, pager, next"
        class="pagination"
        @current-change="getList"
        @size-change="handleSizeChange"
      />
    </el-card>

    <!-- 发起报销 -->
    <el-dialog v-model="createVisible" title="发起报销" width="920px" destroy-on-close @closed="resetCreate">
      <el-form ref="createFormRef" :model="form" label-width="100px">
        <el-form-item label="报销科目" required>
          <div class="subject-list">
            <div v-for="(item, index) in form.items" :key="index" class="subject-row">
              <el-select
                v-model="item.subjectL2Id"
                placeholder="二级科目"
                filterable
                style="width: 170px"
                @change="onL2Change(index)"
              >
                <el-option v-for="s in level2Options" :key="s.id" :label="s.subjectName" :value="s.id" />
              </el-select>
              <el-select
                v-if="!isLeafSubject(item.subjectL2Id)"
                v-model="item.subjectId"
                :placeholder="item.subjectL2Id ? '三级科目' : '请先选二级科目'"
                filterable
                :disabled="!item.subjectL2Id"
                style="width: 170px"
              >
                <el-option
                  v-for="s in level3Options(item.subjectL2Id)"
                  :key="s.id"
                  :label="s.subjectName"
                  :value="s.id"
                />
              </el-select>
              <span v-else class="subject-leaf-hint">二级即末级，无需选择</span>
              <PanjiaDeptSelect
                v-model="item.deptId"
                :scope="false"
                leaf-only
                placeholder="承担店组"
                width="170px"
              />
              <el-input-number
                v-model="item.amount"
                :precision="2"
                :min="0.01"
                :step="100"
                controls-position="right"
                placeholder="金额"
                style="width: 150px"
              />
              <el-input v-model="item.remark" placeholder="备注（选填）" style="width: 150px" />
              <el-button
                v-if="form.items.length > 1"
                link
                type="danger"
                icon="Delete"
                @click="form.items.splice(index, 1)"
              />
            </div>
            <el-button link type="primary" icon="Plus" @click="addSubjectRow">添加科目</el-button>
          </div>
        </el-form-item>

        <el-divider content-position="left">收款信息</el-divider>
        <el-form-item label="收款账户" required>
          <el-radio-group v-model="form.payeeType">
            <el-radio value="SELF">本人收款（花名册银行卡）</el-radio>
            <el-radio value="MANUAL">手动添加</el-radio>
          </el-radio-group>
        </el-form-item>

        <template v-if="form.payeeType === 'SELF'">
          <el-form-item label="本人收款卡">
            <div v-if="myCard && myCard.bankCardNo" class="my-card-box">
              <div><span class="card-label">户名：</span>{{ myCard.employeeName || '—' }}</div>
              <div><span class="card-label">卡号：</span>{{ myCard.bankCardNo }}</div>
              <div><span class="card-label">开户行：</span>{{ formatBank(myCard) }}</div>
            </div>
            <el-alert
              v-else
              type="warning"
              :closable="false"
              show-icon
              title="未在花名册维护银行卡信息，请先到花名册完善本人收款卡，或选择「手动添加」。"
            />
          </el-form-item>
        </template>
        <template v-else>
          <el-form-item label="收款方户名">
            <el-input v-model.trim="form.payeeName" placeholder="请输入收款方户名" style="width: 320px" />
          </el-form-item>
          <el-form-item label="收款方账号">
            <el-input v-model.trim="form.payeeAccountNo" placeholder="请输入收款方账号" style="width: 320px" />
          </el-form-item>
          <el-form-item label="开户行">
            <el-input v-model.trim="form.payeeBank" placeholder="选填" style="width: 320px" />
          </el-form-item>
        </template>

        <el-form-item label="备注">
          <el-input v-model.trim="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
        <el-form-item label="报销合计">
          <span class="total-amount">{{ formatMoney(totalAmount) }}</span>
          <span class="total-tip">提交后由总监审核并指定付款账户，出纳按指定账户确认转账。</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" :disabled="!canSubmit" @click="submitCreate">提交审批</el-button>
      </template>
    </el-dialog>

    <!-- 出纳确认转账 -->
    <el-dialog v-model="paidVisible" title="确认已转账" width="620px" destroy-on-close>
      <el-form :model="paidForm" label-width="110px">
        <el-form-item label="报销单号">
          <span>{{ paidTarget?.applyNo }}</span>
          <span class="paid-amount">￥{{ formatMoney(paidTarget?.totalAmount) }}</span>
        </el-form-item>
        <el-form-item label="付款账户" required>
          <span v-if="paidTarget?.paymentAccountName" class="paid-account-name">
            {{ paidTarget.paymentAccountName }}
            <el-tag size="small" type="info" class="ml8">总监审核指定</el-tag>
          </span>
          <span v-else-if="paidTarget?.paymentAccountType">
            {{ payAccountLabel(paidTarget.paymentAccountType) }}
            <span class="account-hint">（总监审核未指定具体账户，请按原账户类型付款）</span>
          </span>
          <el-radio-group v-else v-model="paidForm.paymentAccountType">
            <el-radio value="CORP">对公账户</el-radio>
            <el-radio value="CCB">建行私卡</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="转账时间" required>
          <el-date-picker
            v-model="paidForm.paymentTime"
            type="datetime"
            value-format="YYYY-MM-DDTHH:mm:ss"
            placeholder="选择转账时间"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="交易流水号" :required="paidForm.paymentAccountType === 'CORP'">
          <el-input
            v-model.trim="paidForm.transactionSerialNo"
            placeholder="对公转账必填，用于与对公流水自动匹配"
            maxlength="80"
          />
        </el-form-item>
        <el-form-item label="转账凭证">
          <ImageUpload v-model="paidForm.voucherOssIds" :limit="9" :file-size="10" />
        </el-form-item>
        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="确认后系统将报销金额按科目与承担店组同步到部门收支表，并自动匹配对公流水。"
        />
      </el-form>
      <template #footer>
        <el-button @click="paidVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitPaid">确认已转账</el-button>
      </template>
    </el-dialog>

    <!-- 总监审核 -->
    <el-dialog v-model="auditVisible" title="总监审核" width="640px" destroy-on-close>
      <el-form :model="auditForm" label-width="110px">
        <el-form-item label="报销单号">
          <span>{{ auditTarget?.applyNo }}</span>
          <span class="paid-amount">￥{{ formatMoney(auditTarget?.totalAmount) }}</span>
        </el-form-item>
        <el-form-item label="申请门店">{{ auditTarget?.deptName || '—' }}</el-form-item>
        <el-form-item label="收款方">{{ auditTarget?.payeeName || '—' }}</el-form-item>
        <el-form-item label="审核结果" required>
          <el-radio-group v-model="auditForm.action">
            <el-radio value="PASS">审核通过</el-radio>
            <el-radio value="REJECT">驳回</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="auditForm.action === 'PASS'" label="付款账户" required>
          <el-radio-group v-model="auditForm.payAccountId" class="pay-account-group">
            <el-radio v-for="acc in payAccounts" :key="acc.id" :value="acc.id" class="pay-account-radio">
              {{ acc.accountName }}
              <el-tag size="small" :type="acc.accountType === 'CCB' ? 'info' : 'success'" class="ml8">
                {{ acc.accountType === 'CCB' ? '私卡' : '对公' }}
              </el-tag>
              <el-tag v-if="acc.defaultAccount" size="small" type="warning" class="ml8">默认</el-tag>
            </el-radio>
          </el-radio-group>
          <div class="form-tip">默认账户按申请门店自动带出，可按实际付款账户改选。</div>
        </el-form-item>
        <el-form-item label="审核意见">
          <el-input
            v-model.trim="auditForm.comment"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="驳回时请填写原因"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="auditVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitAudit">提交审核</el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-drawer v-model="detailVisible" title="报销单详情" size="620px">
      <template v-if="detail">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="报销单号">{{ detail.applyNo }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="statusTagType(detail.status)" size="small">{{ statusLabel(detail.status) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="申请门店">{{ detail.deptName }}</el-descriptions-item>
          <el-descriptions-item label="申请人">{{ detail.applicantName }}</el-descriptions-item>
          <el-descriptions-item label="报销金额">{{ formatMoney(detail.totalAmount) }}</el-descriptions-item>
          <el-descriptions-item label="申请时间">{{ formatTime(detail.createTime) }}</el-descriptions-item>
          <el-descriptions-item label="收款方">{{ detail.payeeName }}</el-descriptions-item>
          <el-descriptions-item label="收款账号">{{ detail.payeeAccountNo }}</el-descriptions-item>
          <el-descriptions-item label="付款账户">
            {{ detail.paymentAccountName || payAccountLabel(detail.paymentAccountType) }}
          </el-descriptions-item>
          <el-descriptions-item label="交易流水号">{{ detail.transactionSerialNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="转账时间">{{ formatTime(detail.paymentTime) }}</el-descriptions-item>
          <el-descriptions-item label="凭证附件">
            {{ voucherCount(detail.voucherOssIds) ? `${voucherCount(detail.voucherOssIds)} 个附件` : '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="审批人">{{ detail.approverId ? detail.approverId : '—' }}</el-descriptions-item>
          <el-descriptions-item label="审批时间">{{ formatTime(detail.approveTime) }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
          <el-descriptions-item v-if="detail.voidReason" label="作废原因" :span="2">
            {{ detail.voidReason }}
          </el-descriptions-item>
        </el-descriptions>

        <div class="detail-section-title">报销明细</div>
        <el-table :data="detail.items || []" border size="small">
          <el-table-column prop="subjectPath" label="科目" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">{{ row.subjectPath || row.subjectName }}</template>
          </el-table-column>
          <el-table-column prop="deptName" label="承担店组" min-width="120" show-overflow-tooltip />
          <el-table-column label="金额" width="120" align="right">
            <template #default="{ row }">{{ formatMoney(row.amount) }}</template>
          </el-table-column>
          <el-table-column prop="remark" label="备注" min-width="120" show-overflow-tooltip />
        </el-table>

        <template v-if="detail.matchedBanks?.length">
          <div class="detail-section-title">已关联银行流水</div>
          <el-table :data="detail.matchedBanks" border size="small">
            <el-table-column label="账户类型" width="110" align="center">
              <template #default="{ row }">{{ row.bankType === 'CORP' ? '对公账户' : '建行私卡' }}</template>
            </el-table-column>
            <el-table-column prop="serialNo" label="流水号" min-width="170" show-overflow-tooltip />
            <el-table-column label="交易时间" width="155" align="center">
              <template #default="{ row }">{{ formatTime(row.transactionTime) }}</template>
            </el-table-column>
            <el-table-column label="金额" width="110" align="right">
              <template #default="{ row }">{{ formatMoney(row.amount) }}</template>
            </el-table-column>
          </el-table>
        </template>
      </template>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import type { FormInstance } from 'element-plus';
import ImageUpload from '@/components/ImageUpload/index.vue';
import { useDeptScope } from '@/hooks/useDeptScope';
import { useUserStore } from '@/store/modules/user';
import { reimburseApi } from '@/api/panjia/reimburse';
import type {
  LedgerSubjectOption,
  MyPayeeCard,
  ReimburseApply,
  ReimbursePayAccount,
  ReimburseQuery
} from '@/api/panjia/reimburse';

defineOptions({ name: 'LedgerReimburse' });

const userStore = useUserStore();
const currentUserId = computed(() => String(userStore.userId ?? ''));
const { loadDeptTree } = useDeptScope();

const loading = ref(false);
const submitting = ref(false);
const rows = ref<ReimburseApply[]>([]);
const total = ref(0);
const subjectOptions = ref<LedgerSubjectOption[]>([]);

const query = reactive<ReimburseQuery>({ month: '', deptId: undefined, status: '', keyword: '' });
const pageQuery = reactive({ pageNum: 1, pageSize: 20 });

const statusOptions = [
  { label: '审批中', value: 'SUBMITTED' },
  { label: '待转账', value: 'APPROVED' },
  { label: '已转账', value: 'PAID' },
  { label: '已驳回', value: 'REJECTED' },
  { label: '已撤回', value: 'CANCELLED' },
  { label: '作废审批中', value: 'VOID_SUBMITTED' },
  { label: '已作废', value: 'VOIDED' }
];

const statusLabel = (status?: string) =>
  statusOptions.find((opt) => opt.value === status)?.label ?? status ?? '—';

const statusTagType = (status?: string) => {
  switch (status) {
    case 'APPROVED':
      return 'warning';
    case 'PAID':
      return 'success';
    case 'REJECTED':
    case 'CANCELLED':
      return 'info';
    case 'VOID_SUBMITTED':
      return 'warning';
    case 'VOIDED':
      return 'danger';
    default:
      return 'primary';
  }
};

const payAccountLabel = (type?: string) => {
  if (type === 'CORP') return '对公账户';
  if (type === 'CCB') return '建行私卡';
  return '—';
};

const formatMoney = (value?: number | string) => {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num.toFixed(2) : '0.00';
};

const formatTime = (value?: string) => (value ? String(value).replace('T', ' ').slice(0, 19) : '—');

const voucherCount = (ossIds?: string) => (ossIds ? ossIds.split(',').filter(Boolean).length : 0);

/** 支出科目级联：二级科目列表（全量启用支出科目中 level=2） */
const level2Options = computed(() => subjectOptions.value.filter((s) => s.level === 2));

/** 某二级科目下可选的三级末级手工科目 */
const level3Options = (l2Id: string | number | null | undefined) =>
  subjectOptions.value.filter(
    (s) =>
      s.leaf &&
      s.dataSource === 'MANUAL' &&
      s.parentId != null &&
      l2Id != null &&
      String(s.parentId) === String(l2Id)
  );

/** 判断某科目是否为末级（叶子），二级科目若是叶子则无需再选三级 */
const isLeafSubject = (id: string | number | null | undefined) => {
  if (id == null) return false;
  return subjectOptions.value.some((s) => String(s.id) === String(id) && s.leaf);
};

const formatBank = (card: MyPayeeCard) => {
  const name = card.bankName?.trim();
  const branch = card.bankBranch?.trim();
  if (name && branch) return `${name} ${branch}`;
  return name || branch || '—';
};

const getList = async () => {
  loading.value = true;
  try {
    const res = await reimburseApi.list({ ...query, ...pageQuery });
    rows.value = res?.rows ?? [];
    total.value = res?.total ?? 0;
  } catch (e: any) {
    ElMessage.error(e?.message || '报销列表加载失败');
  } finally {
    loading.value = false;
  }
};

const handleSearch = () => {
  pageQuery.pageNum = 1;
  getList();
};

const resetQuery = () => {
  query.month = '';
  query.deptId = undefined;
  query.status = '';
  query.keyword = '';
  handleSearch();
};

const handleSizeChange = () => {
  pageQuery.pageNum = 1;
  getList();
};

const loadSubjectOptions = async () => {
  try {
    subjectOptions.value = (await reimburseApi.subjectOptions()) ?? [];
  } catch (e: any) {
    ElMessage.error(e?.message || '科目加载失败');
  }
};

// ---------------- 发起报销 ----------------
interface SubjectRow {
  subjectL2Id: string | number | null;
  subjectId: string | number | null;
  deptId: string | number | null;
  amount: number | undefined;
  remark: string;
}

const createVisible = ref(false);
const createFormRef = ref<FormInstance>();
const myCard = ref<MyPayeeCard | null>(null);

const form = reactive({
  payeeType: 'SELF' as 'SELF' | 'MANUAL',
  items: [{ subjectL2Id: null, subjectId: null, deptId: null, amount: undefined, remark: '' }] as SubjectRow[],
  payeeName: '',
  payeeAccountNo: '',
  payeeBank: '',
  remark: ''
});

const totalAmount = computed(() =>
  form.items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
);

const canSubmit = computed(() => {
  if (form.payeeType === 'SELF') {
    return !!myCard.value && !!myCard.value.bankCardNo;
  }
  return true;
});

const onL2Change = (index: number) => {
  const row = form.items[index];
  // 二级科目本身是末级时，直接以二级科目作为最终科目，无需再选三级
  row.subjectId = isLeafSubject(row.subjectL2Id) ? row.subjectL2Id : null;
};

const addSubjectRow = () => {
  form.items.push({ subjectL2Id: null, subjectId: null, deptId: null, amount: undefined, remark: '' });
};

const loadMyCard = async () => {
  try {
    myCard.value = await reimburseApi.myCard();
  } catch {
    myCard.value = null;
  }
};

const openCreate = async () => {
  createVisible.value = true;
  const tasks: Promise<unknown>[] = [loadMyCard()];
  if (!subjectOptions.value.length) {
    tasks.push(loadSubjectOptions());
  }
  await Promise.all(tasks);
};

const resetCreate = () => {
  form.payeeType = 'SELF';
  form.items = [{ subjectL2Id: null, subjectId: null, deptId: null, amount: undefined, remark: '' }];
  form.payeeName = '';
  form.payeeAccountNo = '';
  form.payeeBank = '';
  form.remark = '';
  createFormRef.value?.clearValidate();
};

const submitCreate = async () => {
  for (let i = 0; i < form.items.length; i++) {
    const it = form.items[i];
    const rowNo = i + 1;
    if (!it.subjectL2Id) {
      ElMessage.warning(`请为第 ${rowNo} 行选择二级科目`);
      return;
    }
    if (!it.subjectId) {
      ElMessage.warning(`请为第 ${rowNo} 行选择三级科目`);
      return;
    }
    if (!it.deptId) {
      ElMessage.warning(`请为第 ${rowNo} 行选择承担店组`);
      return;
    }
    if (!it.amount || Number(it.amount) <= 0) {
      ElMessage.warning(`请为第 ${rowNo} 行填写大于 0 的金额`);
      return;
    }
  }
  if (form.payeeType === 'SELF') {
    if (!myCard.value || !myCard.value.bankCardNo) {
      ElMessage.warning('未在花名册维护银行卡信息，请先完善或选择手动添加');
      return;
    }
  } else {
    if (!form.payeeName.trim()) {
      ElMessage.warning('请填写收款方户名');
      return;
    }
    if (!form.payeeAccountNo.trim()) {
      ElMessage.warning('请填写收款方账号');
      return;
    }
  }
  submitting.value = true;
  try {
    await reimburseApi.create({
      payeeType: form.payeeType,
      items: form.items.map((it) => ({
        subjectId: it.subjectId!,
        deptId: it.deptId!,
        amount: Number(it.amount),
        remark: it.remark || undefined
      })),
      payeeName: form.payeeType === 'MANUAL' ? form.payeeName.trim() : undefined,
      payeeAccountNo: form.payeeType === 'MANUAL' ? form.payeeAccountNo.trim() : undefined,
      payeeBank: form.payeeType === 'MANUAL' ? form.payeeBank.trim() || undefined : undefined,
      remark: form.remark || undefined
    });
    ElMessage.success('报销已提交，等待总监审核');
    createVisible.value = false;
    getList();
  } catch (e: any) {
    ElMessage.error(e?.message || '报销提交失败');
  } finally {
    submitting.value = false;
  }
};

// ---------------- 撤回 / 作废 ----------------
const handleWithdraw = async (row: any) => {
  try {
    await ElMessageBox.confirm(`确认撤回报销单 ${row.applyNo}？`, '撤回报销', {
      type: 'warning',
      confirmButtonText: '确认撤回',
      cancelButtonText: '取消'
    });
  } catch {
    return;
  }
  try {
    await reimburseApi.withdraw(row.id);
    ElMessage.success('已撤回');
    getList();
  } catch (e: any) {
    ElMessage.error(e?.message || '撤回失败');
  }
};

const handleVoid = async (row: any) => {
  let reason = '';
  try {
    const result = await ElMessageBox.prompt('请填写作废原因（需总监审核通过后生效）', '申请作废报销', {
      confirmButtonText: '提交作废',
      cancelButtonText: '取消',
      inputValidator: (value) => (value && value.trim() ? true : '作废原因不能为空')
    });
    reason = result.value;
  } catch {
    return;
  }
  try {
    await reimburseApi.requestVoid(row.id, reason.trim());
    ElMessage.success('作废申请已提交，等待总监审核');
    getList();
  } catch (e: any) {
    ElMessage.error(e?.message || '作废申请提交失败');
  }
};

// ---------------- 总监审核 ----------------
const auditVisible = ref(false);
const auditTarget = ref<ReimburseApply | null>(null);
const payAccounts = ref<ReimbursePayAccount[]>([]);
const auditForm = reactive({
  action: 'PASS' as 'PASS' | 'REJECT',
  payAccountId: '' as string | number,
  comment: ''
});

const openAudit = async (row: any) => {
  auditTarget.value = row;
  auditForm.action = 'PASS';
  auditForm.payAccountId = '';
  auditForm.comment = '';
  auditVisible.value = true;
  payAccounts.value = [];
  try {
    payAccounts.value = (await reimburseApi.payAccounts(row.id)) ?? [];
    const defaultAccount = payAccounts.value.find((acc) => acc.defaultAccount);
    auditForm.payAccountId = defaultAccount?.id ?? payAccounts.value[0]?.id ?? '';
  } catch (e: any) {
    ElMessage.error(e?.message || '付款账户加载失败');
  }
};

const submitAudit = async () => {
  if (!auditTarget.value) return;
  if (auditForm.action === 'PASS' && !auditForm.payAccountId) {
    ElMessage.warning('审核通过请选择付款账户');
    return;
  }
  submitting.value = true;
  try {
    await reimburseApi.audit(auditTarget.value.id, {
      action: auditForm.action,
      payAccountId: auditForm.action === 'PASS' ? auditForm.payAccountId : undefined,
      comment: auditForm.comment || undefined
    });
    ElMessage.success(auditForm.action === 'PASS' ? '审核已通过，已指定付款账户' : '已驳回');
    auditVisible.value = false;
    getList();
  } catch (e: any) {
    ElMessage.error(e?.message || '审核失败');
  } finally {
    submitting.value = false;
  }
};

// ---------------- 出纳确认转账 ----------------
const paidVisible = ref(false);
const paidTarget = ref<ReimburseApply | null>(null);
const paidForm = reactive({
  paymentAccountType: 'CORP' as 'CORP' | 'CCB',
  paymentTime: '',
  transactionSerialNo: '',
  voucherOssIds: '',
  remark: ''
});

const openPaid = (row: any) => {
  paidTarget.value = row;
  paidForm.paymentAccountType = row.paymentAccountType === 'CCB' ? 'CCB' : 'CORP';
  paidForm.paymentTime = '';
  paidForm.transactionSerialNo = '';
  paidForm.voucherOssIds = '';
  paidForm.remark = '';
  paidVisible.value = true;
};

const submitPaid = async () => {
  if (!paidTarget.value) return;
  if (!paidForm.paymentTime) {
    ElMessage.warning('请选择转账时间');
    return;
  }
  if (paidForm.paymentAccountType === 'CORP' && !paidForm.transactionSerialNo) {
    ElMessage.warning('对公转账请填写交易流水号');
    return;
  }
  submitting.value = true;
  try {
    await reimburseApi.confirmPaid(paidTarget.value.id, {
      paymentAccountType: paidForm.paymentAccountType,
      paymentTime: paidForm.paymentTime,
      transactionSerialNo: paidForm.transactionSerialNo || undefined,
      voucherOssIds: paidForm.voucherOssIds || undefined,
      remark: paidForm.remark || undefined
    });
    ElMessage.success('已确认转账并同步部门收支');
    paidVisible.value = false;
    getList();
  } catch (e: any) {
    ElMessage.error(e?.message || '确认转账失败');
  } finally {
    submitting.value = false;
  }
};

// ---------------- 详情 ----------------
const detailVisible = ref(false);
const detail = ref<ReimburseApply | null>(null);

const openDetail = async (row: any) => {
  detailVisible.value = true;
  detail.value = null;
  try {
    detail.value = await reimburseApi.detail(row.id);
  } catch (e: any) {
    ElMessage.error(e?.message || '详情加载失败');
  }
};

onMounted(() => {
  void loadDeptTree();
  void loadSubjectOptions();
  getList();
});
</script>

<style scoped lang="scss">
.reimburse-page {
  .page-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 14px;
  }

  .page-title {
    font-size: 18px;
    font-weight: 600;
  }

  .page-subtitle {
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .filter-form {
    margin-bottom: 4px;
  }

  .pagination {
    margin-top: 14px;
    justify-content: flex-end;
  }

  .subject-list {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .subject-row {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .subject-leaf-hint {
    width: 170px;
    height: 32px;
    line-height: 32px;
    text-align: center;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-light);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 4px;
    box-sizing: border-box;
  }

  .my-card-box {
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    padding: 10px 14px;
    background: var(--el-fill-color-light);
    line-height: 1.9;
    font-size: 13px;
    min-width: 320px;
  }

  .card-label {
    color: var(--el-text-color-secondary);
    margin-right: 4px;
  }

  .total-amount {
    font-size: 18px;
    font-weight: 600;
    color: var(--el-color-danger);
    margin-right: 12px;
  }

  .total-tip {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .paid-amount {
    margin-left: 16px;
    font-weight: 600;
    color: var(--el-color-danger);
  }

  .detail-section-title {
    margin: 18px 0 10px;
    font-weight: 600;
  }

  .pay-account-group {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
  }

  .pay-account-radio {
    margin-right: 0;
    height: auto;
  }

  .form-tip {
    width: 100%;
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .paid-account-name {
    font-weight: 600;
  }

  .account-hint {
    margin-left: 6px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .ml8 {
    margin-left: 8px;
  }
}
</style>
