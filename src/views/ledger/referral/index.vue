<template>
  <div class="app-container referral-page">
    <div class="page-header">
      <div>
        <div class="page-title">老客户推荐奖</div>
        <div class="page-subtitle">发起 → 总监审核 → 支付节点推送 → 出纳转账 → 同步部门收支（不计入成本）</div>
      </div>
      <div class="page-actions">
        <el-button type="primary" icon="Plus" v-hasPermi="['ledger:referral:add']" @click="openCreate">
          发起推荐奖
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
          <el-select v-model="query.status" placeholder="全部状态" clearable style="width: 150px" @change="handleSearch">
            <el-option v-for="opt in statusOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model.trim="query.keyword"
            placeholder="单号 / 合同号 / 收款方 / 流水号"
            clearable
            style="width: 240px"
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
        <el-table-column prop="applyNo" label="推荐奖单号" width="185" show-overflow-tooltip />
        <el-table-column prop="deptName" label="申请门店" width="120" show-overflow-tooltip />
        <el-table-column prop="applicantName" label="申请人" width="90" align="center" />
        <el-table-column prop="contractNo" label="合同号" min-width="140" show-overflow-tooltip />
        <el-table-column label="支出金额" width="120" align="right">
          <template #default="{ row }">{{ formatMoney(row.totalAmount) }}</template>
        </el-table-column>
        <el-table-column prop="payeeName" label="收款方" min-width="120" show-overflow-tooltip />
        <el-table-column label="支付节点" min-width="170">
          <template #default="{ row }">
            <div>{{ nodeLabel(row.paymentNodeType) }}</div>
            <div class="node-time">{{ nodeTimeText(row) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="statusTagType(row.status)" size="small">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="付款账户" width="100" align="center">
          <template #default="{ row }">{{ payAccountLabel(row.paymentAccountType) }}</template>
        </el-table-column>
        <el-table-column prop="transactionSerialNo" label="交易流水号" width="160" show-overflow-tooltip />
        <el-table-column prop="createTime" label="申请时间" width="155" align="center">
          <template #default="{ row }">{{ formatTime(row.createTime) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="280" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDetail(row)">查看</el-button>
            <el-button
              v-if="row.status === 'SUBMITTED' && String(row.applicantId) === currentUserId"
              link
              type="warning"
              @click="handleWithdraw(row)"
            >
              撤回
            </el-button>
            <el-button
              v-if="row.status === 'SUBMITTED'"
              link
              type="primary"
              v-hasPermi="['ledger:referral:audit']"
              @click="openAudit(row)"
            >
              审核
            </el-button>
            <el-button
              v-if="row.status === 'APPROVED'"
              link
              type="success"
              v-hasPermi="['ledger:referral:pay']"
              @click="openPaid(row)"
            >
              确认已转账
            </el-button>
            <el-button
              v-if="row.status === 'PAID' && row.receiverType === 'STORE_MANAGER'"
              link
              type="primary"
              v-hasPermi="['ledger:referral:receipt']"
              @click="openReceipt(row)"
            >
              上传转账记录
            </el-button>
            <el-button
              v-if="['WAIT_PAY_NODE', 'APPROVED', 'PAID'].includes(row.status)"
              link
              type="danger"
              v-hasPermi="['ledger:referral:void']"
              @click="handleVoid(row)"
            >
              作废
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无推荐奖单" />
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

    <!-- 发起推荐奖 -->
    <el-dialog v-model="createVisible" title="发起老客户推荐奖" width="760px" destroy-on-close @closed="resetCreate">
      <el-form label-width="120px">
        <el-divider content-position="left">新签业绩</el-divider>
        <el-form-item label="合同号" required>
          <div class="contract-row">
            <el-input
              v-model.trim="form.contractNo"
              placeholder="请输入合同号"
              maxlength="80"
              style="width: 300px"
              @blur="handleContractCheck"
            />
            <el-tag v-if="contractChecked && contractCheck" :type="contractCheck.exists ? 'success' : 'warning'" size="small">
              {{ contractCheck.exists ? '已在新签业绩中' : '未查询到新签业绩' }}
            </el-tag>
          </div>
          <div v-if="contractCheck?.exists" class="contract-tip">
            业绩金额 {{ formatMoney(contractCheck.amount) }} 元
            <span v-if="contractCheck.deptName">｜{{ contractCheck.deptName }}</span>
            <span v-if="contractCheck.signDate">｜签约 {{ contractCheck.signDate }}</span>
          </div>
        </el-form-item>

        <template v-if="contractChecked && contractCheck && !contractCheck.exists">
          <el-alert
            type="warning"
            :closable="false"
            show-icon
            class="new-sign-alert"
            title="系统未查询到该合同的新签业绩，请先补录新签业绩信息后再提交总监。"
          />
          <el-form-item label="新签业绩金额" required>
            <el-input-number v-model="form.newSignAmount" :precision="2" :min="0.01" controls-position="right" style="width: 220px" />
          </el-form-item>
          <el-form-item label="新签签约日期" required>
            <el-date-picker v-model="form.newSignDate" type="date" value-format="YYYY-MM-DD" placeholder="选择日期" style="width: 220px" />
          </el-form-item>
          <el-form-item label="业绩归属门店" required>
            <PanjiaDeptSelect v-model="form.newSignDeptId" :scope="false" leaf-only placeholder="选择门店" width="220px" />
          </el-form-item>
        </template>

        <el-divider content-position="left">支出与收款</el-divider>
        <el-form-item label="支出总金额" required>
          <el-input-number v-model="form.totalAmount" :precision="2" :min="0.01" :step="100" controls-position="right" style="width: 220px" />
        </el-form-item>
        <el-form-item label="收款对象" required>
          <el-radio-group v-model="form.receiverType">
            <el-radio value="STORE_MANAGER">店长（需上传转账记录）</el-radio>
            <el-radio value="OTHER">其他</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="收款方户名" required>
          <el-input v-model.trim="form.payeeName" placeholder="请输入收款方户名" style="width: 320px" />
        </el-form-item>
        <el-form-item label="收款方账号" required>
          <el-input v-model.trim="form.payeeAccountNo" placeholder="请输入收款方账号" style="width: 320px" />
        </el-form-item>
        <el-form-item label="开户行">
          <el-input v-model.trim="form.payeeBank" placeholder="选填" style="width: 320px" />
        </el-form-item>

        <el-divider content-position="left">支付节点</el-divider>
        <el-form-item label="支付节点" required>
          <el-radio-group v-model="form.paymentNodeType">
            <el-radio value="TIME">指定时间</el-radio>
            <el-radio value="COMMISSION">结佣审批通过节点</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="form.paymentNodeType === 'TIME'" label="具体支付时间" required>
          <el-date-picker
            v-model="form.paymentNodeTime"
            type="datetime"
            value-format="YYYY-MM-DDTHH:mm:ss"
            placeholder="选择支付时间"
            style="width: 240px"
          />
        </el-form-item>
        <el-form-item v-else label="节点说明">
          <span class="node-hint">合同结佣审批通过后，系统自动推送出纳转账。</span>
        </el-form-item>

        <el-form-item label="备注">
          <el-input v-model.trim="form.remark" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitCreate">提交总监审核</el-button>
      </template>
    </el-dialog>

    <!-- 总监审核 -->
    <el-dialog v-model="auditVisible" title="总监审核" width="560px" destroy-on-close>
      <el-form :model="auditForm" label-width="110px">
        <el-form-item label="推荐奖单号">
          <span>{{ auditTarget?.applyNo }}</span>
        </el-form-item>
        <el-form-item label="合同号">{{ auditTarget?.contractNo }}</el-form-item>
        <el-form-item label="支出金额">
          <span class="amount-strong">￥{{ formatMoney(auditTarget?.totalAmount) }}</span>
        </el-form-item>
        <el-form-item label="审核结果" required>
          <el-radio-group v-model="auditForm.action">
            <el-radio value="PASS">审核通过</el-radio>
            <el-radio value="REJECT">驳回</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="auditForm.action === 'PASS'" label="付款账户" required>
          <el-radio-group v-model="auditForm.paymentAccountType">
            <el-radio value="CORP">对公账户（民生银行）</el-radio>
            <el-radio value="CCB">建行私卡</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="审核意见">
          <el-input v-model.trim="auditForm.comment" type="textarea" :rows="2" maxlength="500" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="auditVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitAudit">提交审核</el-button>
      </template>
    </el-dialog>

    <!-- 出纳确认转账 -->
    <el-dialog v-model="paidVisible" title="确认已转账" width="620px" destroy-on-close>
      <el-form :model="paidForm" label-width="110px">
        <el-form-item label="推荐奖单号">
          <span>{{ paidTarget?.applyNo }}</span>
          <span class="paid-amount">￥{{ formatMoney(paidTarget?.totalAmount) }}</span>
        </el-form-item>
        <el-form-item label="付款账户" required>
          <el-radio-group v-model="paidForm.paymentAccountType" :disabled="!!paidTarget?.paymentAccountType">
            <el-radio value="CORP">对公账户（民生银行）</el-radio>
            <el-radio value="CCB">建行私卡</el-radio>
          </el-radio-group>
          <div v-if="paidTarget?.paymentAccountType" class="node-hint">总监审核已指定付款账户，不可修改。</div>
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
          title="推荐奖不计入成本；确认后同步到部门收支（展示项），并自动匹配对公流水。转给店长的，需店长后续上传转账记录。"
        />
      </el-form>
      <template #footer>
        <el-button @click="paidVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitPaid">确认已转账</el-button>
      </template>
    </el-dialog>

    <!-- 店长上传转账记录 -->
    <el-dialog v-model="receiptVisible" title="上传转账记录" width="560px" destroy-on-close>
      <el-form label-width="110px">
        <el-form-item label="推荐奖单号">{{ receiptTarget?.applyNo }}</el-form-item>
        <el-form-item label="收款方">{{ receiptTarget?.payeeName }}</el-form-item>
        <el-form-item label="转账记录" required>
          <ImageUpload v-model="receiptOssIds" :limit="9" :file-size="10" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="receiptVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitReceipt">提交</el-button>
      </template>
    </el-dialog>

    <!-- 详情 -->
    <el-drawer v-model="detailVisible" title="推荐奖详情" size="640px">
      <template v-if="detail">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="推荐奖单号">{{ detail.applyNo }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="statusTagType(detail.status)" size="small">{{ statusLabel(detail.status) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="申请门店">{{ detail.deptName }}</el-descriptions-item>
          <el-descriptions-item label="申请人">{{ detail.applicantName }}</el-descriptions-item>
          <el-descriptions-item label="合同号">{{ detail.contractNo }}</el-descriptions-item>
          <el-descriptions-item label="支出金额">{{ formatMoney(detail.totalAmount) }}</el-descriptions-item>
          <el-descriptions-item label="合同业绩">
            <el-tag :type="detail.contractMatched ? 'success' : 'warning'" size="small">
              {{ detail.contractMatched ? '已在新签业绩中' : '未查询到' }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="合同业绩金额">{{ formatMoney(detail.contractAmount) }}</el-descriptions-item>
          <el-descriptions-item label="收款对象">
            {{ detail.receiverType === 'STORE_MANAGER' ? '店长' : '其他' }}
          </el-descriptions-item>
          <el-descriptions-item label="收款方">{{ detail.payeeName }}</el-descriptions-item>
          <el-descriptions-item label="收款账号">{{ detail.payeeAccountNo }}</el-descriptions-item>
          <el-descriptions-item label="开户行">{{ detail.payeeBank || '—' }}</el-descriptions-item>
          <el-descriptions-item label="支付节点">{{ nodeLabel(detail.paymentNodeType) }}</el-descriptions-item>
          <el-descriptions-item label="节点时间">{{ nodeTimeText(detail) }}</el-descriptions-item>
          <el-descriptions-item label="付款账户">{{ payAccountLabel(detail.paymentAccountType) }}</el-descriptions-item>
          <el-descriptions-item label="转账流水号">{{ detail.transactionSerialNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="转账时间">{{ formatTime(detail.paymentTime) }}</el-descriptions-item>
          <el-descriptions-item label="出纳凭证">
            {{ voucherCount(detail.voucherOssIds) ? `${voucherCount(detail.voucherOssIds)} 个附件` : '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="店长回执">
            {{ voucherCount(detail.receiptOssIds) ? `${voucherCount(detail.receiptOssIds)} 个附件` : '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="审批时间">{{ formatTime(detail.approveTime) }}</el-descriptions-item>
          <el-descriptions-item label="申请时间">{{ formatTime(detail.createTime) }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ detail.remark || '—' }}</el-descriptions-item>
          <el-descriptions-item v-if="detail.voidReason" label="作废原因" :span="2">
            {{ detail.voidReason }}
          </el-descriptions-item>
        </el-descriptions>

        <template v-if="detail.newSignAmount">
          <div class="detail-section-title">补录新签业绩</div>
          <el-descriptions :column="3" border size="small">
            <el-descriptions-item label="业绩金额">{{ formatMoney(detail.newSignAmount) }}</el-descriptions-item>
            <el-descriptions-item label="签约日期">{{ detail.newSignDate || '—' }}</el-descriptions-item>
            <el-descriptions-item label="归属门店">{{ detail.newSignDeptName || '—' }}</el-descriptions-item>
          </el-descriptions>
        </template>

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
import ImageUpload from '@/components/ImageUpload/index.vue';
import { useDeptScope } from '@/hooks/useDeptScope';
import { useUserStore } from '@/store/modules/user';
import { referralApi } from '@/api/panjia/referral';
import type {
  ReferralApply,
  ReferralContractCheck,
  ReferralNodeType,
  ReferralPayAccount,
  ReferralQuery,
  ReferralReceiverType
} from '@/api/panjia/referral';

defineOptions({ name: 'LedgerReferral' });

const userStore = useUserStore();
const currentUserId = computed(() => String(userStore.userId ?? ''));
const { loadDeptTree } = useDeptScope();

const loading = ref(false);
const submitting = ref(false);
const rows = ref<ReferralApply[]>([]);
const total = ref(0);

const query = reactive<ReferralQuery>({ month: '', deptId: undefined, status: '', keyword: '' });
const pageQuery = reactive({ pageNum: 1, pageSize: 20 });

const statusOptions = [
  { label: '审批中', value: 'SUBMITTED' },
  { label: '待支付节点', value: 'WAIT_PAY_NODE' },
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
    case 'WAIT_PAY_NODE':
      return 'info';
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

const nodeLabel = (type?: string) => {
  if (type === 'TIME') return '指定时间';
  if (type === 'COMMISSION') return '结佣审批通过';
  return '—';
};

const nodeTimeText = (row: any) => {
  if (row.paymentNodeType === 'TIME') return formatTime(row.paymentNodeTime);
  return row.nodeReachedTime ? `已到达 ${formatTime(row.nodeReachedTime)}` : '待结佣审批通过';
};

const formatMoney = (value?: number | string) => {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num.toFixed(2) : '0.00';
};

const formatTime = (value?: string) => (value ? String(value).replace('T', ' ').slice(0, 19) : '—');

const voucherCount = (ossIds?: string) => (ossIds ? ossIds.split(',').filter(Boolean).length : 0);

const getList = async () => {
  loading.value = true;
  try {
    const res = await referralApi.list({ ...query, ...pageQuery });
    rows.value = res?.rows ?? [];
    total.value = res?.total ?? 0;
  } catch (e: any) {
    ElMessage.error(e?.message || '推荐奖列表加载失败');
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

// ---------------- 发起推荐奖 ----------------
const createVisible = ref(false);
const contractChecked = ref(false);
const checkedContractNo = ref('');
const contractCheck = ref<ReferralContractCheck | null>(null);

const form = reactive({
  contractNo: '',
  totalAmount: undefined as number | undefined,
  payeeName: '',
  payeeAccountNo: '',
  payeeBank: '',
  receiverType: 'STORE_MANAGER' as ReferralReceiverType,
  paymentNodeType: 'TIME' as ReferralNodeType,
  paymentNodeTime: '',
  newSignAmount: undefined as number | undefined,
  newSignDate: '',
  newSignDeptId: undefined as string | number | undefined,
  remark: ''
});

const openCreate = () => {
  createVisible.value = true;
};

const resetCreate = () => {
  form.contractNo = '';
  form.totalAmount = undefined;
  form.payeeName = '';
  form.payeeAccountNo = '';
  form.payeeBank = '';
  form.receiverType = 'STORE_MANAGER';
  form.paymentNodeType = 'TIME';
  form.paymentNodeTime = '';
  form.newSignAmount = undefined;
  form.newSignDate = '';
  form.newSignDeptId = undefined;
  form.remark = '';
  contractChecked.value = false;
  checkedContractNo.value = '';
  contractCheck.value = null;
};

const handleContractCheck = async () => {
  const contractNo = form.contractNo.trim();
  if (!contractNo) {
    contractChecked.value = false;
    checkedContractNo.value = '';
    contractCheck.value = null;
    return;
  }
  try {
    contractCheck.value = await referralApi.contractCheck(contractNo);
    checkedContractNo.value = contractNo;
    contractChecked.value = true;
  } catch (e: any) {
    ElMessage.error(e?.message || '合同校验失败');
  }
};

const submitCreate = async () => {
  if (!form.contractNo.trim()) {
    ElMessage.warning('请填写合同号');
    return;
  }
  if (!contractChecked.value || checkedContractNo.value !== form.contractNo.trim()) {
    await handleContractCheck();
  }
  if (!contractCheck.value) {
    ElMessage.warning('请先完成合同校验');
    return;
  }
  if (!contractCheck.value.exists) {
    if (!form.newSignAmount || Number(form.newSignAmount) <= 0) {
      ElMessage.warning('请补录新签业绩金额');
      return;
    }
    if (!form.newSignDate) {
      ElMessage.warning('请补录新签签约日期');
      return;
    }
    if (!form.newSignDeptId) {
      ElMessage.warning('请选择新签业绩归属门店');
      return;
    }
  }
  if (!form.totalAmount || Number(form.totalAmount) <= 0) {
    ElMessage.warning('请填写支出总金额');
    return;
  }
  if (!form.payeeName.trim()) {
    ElMessage.warning('请填写收款方户名');
    return;
  }
  if (!form.payeeAccountNo.trim()) {
    ElMessage.warning('请填写收款方账号');
    return;
  }
  if (form.paymentNodeType === 'TIME' && !form.paymentNodeTime) {
    ElMessage.warning('请选择具体支付时间');
    return;
  }
  submitting.value = true;
  try {
    await referralApi.create({
      contractNo: form.contractNo.trim(),
      totalAmount: Number(form.totalAmount),
      payeeName: form.payeeName.trim(),
      payeeAccountNo: form.payeeAccountNo.trim(),
      payeeBank: form.payeeBank.trim() || undefined,
      receiverType: form.receiverType,
      paymentNodeType: form.paymentNodeType,
      paymentNodeTime: form.paymentNodeType === 'TIME' ? form.paymentNodeTime : undefined,
      newSignAmount: contractCheck.value.exists ? undefined : Number(form.newSignAmount),
      newSignDate: contractCheck.value.exists ? undefined : form.newSignDate || undefined,
      newSignDeptId: contractCheck.value.exists ? undefined : form.newSignDeptId,
      remark: form.remark || undefined
    });
    ElMessage.success('推荐奖已提交，等待总监审核');
    createVisible.value = false;
    getList();
  } catch (e: any) {
    ElMessage.error(e?.message || '推荐奖提交失败');
  } finally {
    submitting.value = false;
  }
};

// ---------------- 撤回 / 作废 ----------------
const handleWithdraw = async (row: any) => {
  try {
    await ElMessageBox.confirm(`确认撤回推荐奖单 ${row.applyNo}？`, '撤回推荐奖', {
      type: 'warning',
      confirmButtonText: '确认撤回',
      cancelButtonText: '取消'
    });
  } catch {
    return;
  }
  try {
    await referralApi.withdraw(row.id);
    ElMessage.success('已撤回');
    getList();
  } catch (e: any) {
    ElMessage.error(e?.message || '撤回失败');
  }
};

const handleVoid = async (row: any) => {
  let reason = '';
  try {
    const result = await ElMessageBox.prompt('请填写作废原因（需总监审核通过后生效）', '申请作废推荐奖', {
      confirmButtonText: '提交作废',
      cancelButtonText: '取消',
      inputValidator: (value) => (value && value.trim() ? true : '作废原因不能为空')
    });
    reason = result.value;
  } catch {
    return;
  }
  try {
    await referralApi.requestVoid(row.id, reason.trim());
    ElMessage.success('作废申请已提交，等待总监审核');
    getList();
  } catch (e: any) {
    ElMessage.error(e?.message || '作废申请提交失败');
  }
};

// ---------------- 总监审核 ----------------
const auditVisible = ref(false);
const auditTarget = ref<ReferralApply | null>(null);
const auditForm = reactive({
  action: 'PASS' as 'PASS' | 'REJECT',
  paymentAccountType: 'CORP' as ReferralPayAccount,
  comment: ''
});

const openAudit = (row: any) => {
  auditTarget.value = row;
  auditForm.action = 'PASS';
  auditForm.paymentAccountType = 'CORP';
  auditForm.comment = '';
  auditVisible.value = true;
};

const submitAudit = async () => {
  if (!auditTarget.value) return;
  submitting.value = true;
  try {
    await referralApi.audit(auditTarget.value.id, {
      action: auditForm.action,
      paymentAccountType: auditForm.action === 'PASS' ? auditForm.paymentAccountType : undefined,
      comment: auditForm.comment || undefined
    });
    ElMessage.success(auditForm.action === 'PASS' ? '审核通过' : '已驳回');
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
const paidTarget = ref<ReferralApply | null>(null);
const paidForm = reactive({
  paymentAccountType: 'CORP' as ReferralPayAccount,
  paymentTime: '',
  transactionSerialNo: '',
  voucherOssIds: '',
  remark: ''
});

const openPaid = (row: any) => {
  paidTarget.value = row;
  paidForm.paymentAccountType = (row.paymentAccountType as ReferralPayAccount) || 'CORP';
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
    await referralApi.confirmPaid(paidTarget.value.id, {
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

// ---------------- 店长上传转账记录 ----------------
const receiptVisible = ref(false);
const receiptTarget = ref<ReferralApply | null>(null);
const receiptOssIds = ref('');

const openReceipt = (row: any) => {
  receiptTarget.value = row;
  receiptOssIds.value = '';
  receiptVisible.value = true;
};

const submitReceipt = async () => {
  if (!receiptTarget.value) return;
  if (!receiptOssIds.value) {
    ElMessage.warning('请上传转账记录');
    return;
  }
  submitting.value = true;
  try {
    await referralApi.uploadReceipt(receiptTarget.value.id, receiptOssIds.value);
    ElMessage.success('转账记录已上传');
    receiptVisible.value = false;
    getList();
  } catch (e: any) {
    ElMessage.error(e?.message || '上传失败');
  } finally {
    submitting.value = false;
  }
};

// ---------------- 详情 ----------------
const detailVisible = ref(false);
const detail = ref<ReferralApply | null>(null);

const openDetail = async (row: any) => {
  detailVisible.value = true;
  detail.value = null;
  try {
    detail.value = await referralApi.detail(row.id);
  } catch (e: any) {
    ElMessage.error(e?.message || '详情加载失败');
  }
};

onMounted(() => {
  void loadDeptTree();
  getList();
});
</script>

<style scoped lang="scss">
.referral-page {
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

  .contract-row {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .contract-tip {
    margin-top: 4px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .new-sign-alert {
    margin-bottom: 12px;
  }

  .node-time {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .node-hint {
    margin-left: 8px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .amount-strong {
    font-weight: 600;
    color: var(--el-color-danger);
  }

  .paid-amount {
    margin-left: 12px;
    font-weight: 600;
    color: var(--el-color-danger);
  }

  .detail-section-title {
    margin: 16px 0 8px;
    font-size: 14px;
    font-weight: 600;
  }
}
</style>
