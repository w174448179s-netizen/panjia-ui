<template>
  <div class="app-container bank-page">
    <div class="page-header">
      <div>
        <div class="page-title">{{ isCorp ? '对公账户流水' : '建行私卡流水' }}</div>
        <div class="page-subtitle">
          {{ isCorp
            ? '交易流水号唯一识别；导入后按流水号自动匹配已转账报销单'
            : '无交易流水号，导入时生成建行记账流水号；按金额 + 日期 + 对方户名人工匹配' }}
        </div>
      </div>
      <div class="page-actions">
        <el-button
          type="primary"
          icon="Upload"
          v-hasPermi="['ledger:bank:import']"
          @click="openImport"
        >
          导入流水
        </el-button>
        <el-button
          icon="Document"
          plain
          v-hasPermi="['ledger:bank:import']"
          @click="handleDownloadTemplate"
        >
          下载模板
        </el-button>
        <el-button
          icon="Connection"
          plain
          :disabled="!selectedRows.length"
          v-hasPermi="['ledger:bank:match']"
          @click="openMatchForSelection"
        >
          批量匹配
        </el-button>
        <el-button icon="Refresh" @click="getList">刷新</el-button>
      </div>
    </div>

    <el-card shadow="never">
      <el-form :inline="true" class="filter-form" @submit.prevent>
        <el-form-item label="归属月">
          <el-date-picker
            v-model="query.period"
            type="month"
            value-format="YYYY-MM"
            placeholder="选择月份"
            clearable
            style="width: 140px"
            @change="handleSearch"
          />
        </el-form-item>
        <el-form-item v-if="isCorp" label="门店">
          <el-select
            v-model="query.storeDeptId"
            placeholder="全部门店"
            clearable
            filterable
            style="width: 320px"
            @change="handleSearch"
          >
            <el-option
              v-for="s in storeOptions"
              :key="s.value"
              :label="s.label"
              :value="s.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="匹配状态">
          <el-select v-model="query.matchStatus" placeholder="全部" clearable style="width: 130px" @change="handleSearch">
            <el-option label="未匹配" value="UNMATCHED" />
            <el-option label="已匹配" value="MATCHED" />
            <el-option label="已忽略" value="IGNORED" />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model.trim="query.keyword"
            :placeholder="isCorp ? '流水号 / 摘要' : '流水号 / 摘要 / 对方户名'"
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

      <el-table
        v-loading="loading"
        :data="rows"
        border
        size="small"
        row-key="id"
        @selection-change="handleSelectionChange"
      >
        <el-table-column type="selection" width="42" />
        <template v-if="isCorp">
          <el-table-column label="交易时间" width="155" align="center">
            <template #default="{ row }">{{ formatTime(row.transactionTime) }}</template>
          </el-table-column>
          <el-table-column prop="statementNo" label="主机交易流水号" width="180" show-overflow-tooltip />
          <el-table-column prop="storeName" label="门店" width="110" show-overflow-tooltip />
          <el-table-column prop="voucherNo" label="凭证号" width="100" show-overflow-tooltip />
          <el-table-column prop="summary" label="摘要" min-width="180" show-overflow-tooltip />
          <el-table-column label="收入（贷方）" width="120" align="right">
            <template #default="{ row }">{{ formatMoney(row.incomeAmount) }}</template>
          </el-table-column>
          <el-table-column label="支出（借方）" width="120" align="right">
            <template #default="{ row }">{{ formatMoney(row.expenseAmount) }}</template>
          </el-table-column>
          <el-table-column label="账户余额" width="120" align="right">
            <template #default="{ row }">{{ formatMoney(row.balanceAmount) }}</template>
          </el-table-column>
          <el-table-column prop="counterpartyName" label="对方账号名称" min-width="150" show-overflow-tooltip />
          <el-table-column prop="counterpartyAccount" label="对方账号" width="160" show-overflow-tooltip />
          <el-table-column prop="counterpartyBank" label="对方开户行" min-width="160" show-overflow-tooltip />
        </template>
        <template v-else>
          <el-table-column label="记账日" width="110" align="center">
            <template #default="{ row }">{{ row.bookDate || '—' }}</template>
          </el-table-column>
          <el-table-column label="交易时间" width="155" align="center">
            <template #default="{ row }">{{ formatTime(row.transactionTime) }}</template>
          </el-table-column>
          <el-table-column prop="serialNo" label="建行流水号" width="150" show-overflow-tooltip />
          <el-table-column prop="summary" label="摘要" min-width="170" show-overflow-tooltip />
          <el-table-column label="支出" width="100" align="right">
            <template #default="{ row }">{{ formatMoney(row.expenseAmount) }}</template>
          </el-table-column>
          <el-table-column label="收入" width="100" align="right">
            <template #default="{ row }">{{ formatMoney(row.incomeAmount) }}</template>
          </el-table-column>
          <el-table-column prop="counterpartyName" label="对方户名" min-width="130" show-overflow-tooltip />
          <el-table-column prop="counterpartyAccount" label="对方账号" width="150" show-overflow-tooltip />
          <el-table-column label="手续费" width="80" align="center">
            <template #default="{ row }">
              <el-tag v-if="row.feeFlag" type="warning" size="small">收费</el-tag>
              <span v-else>—</span>
            </template>
          </el-table-column>
        </template>
        <el-table-column label="匹配状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="row.matchStatus === 'MATCHED' ? 'success' : 'info'" size="small">
              {{ matchStatusLabel(row.matchStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="关联业务" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">{{ row.matchBizName || '—' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="170" fixed="right" align="center">
          <template #default="{ row }">
            <el-button
              v-if="row.matchStatus !== 'MATCHED'"
              link
              type="primary"
              v-hasPermi="['ledger:bank:match']"
              @click="openMatch([row])"
            >
              匹配
            </el-button>
            <el-button v-else link type="warning" v-hasPermi="['ledger:bank:match']" @click="handleUnmatch(row)">
              取消匹配
            </el-button>
            <el-button
              v-if="!isCorp && row.feeFlag"
              link
              type="success"
              v-hasPermi="['ledger:bank:fee']"
              @click="openFee(row)"
            >
              关联手续费
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :description="isCorp ? '暂无对公流水，请先导入' : '暂无建行流水，请先导入'" />
        </template>
      </el-table>

      <el-pagination
        v-if="total > 0"
        v-model:current-page="pageQuery.pageNum"
        v-model:page-size="pageQuery.pageSize"
        :page-sizes="[20, 50, 100, 200]"
        :total="total"
        layout="total, sizes, prev, pager, next"
        class="pagination"
        @current-change="getList"
        @size-change="handleSizeChange"
      />
    </el-card>

    <!-- 导入 -->
    <el-dialog v-model="importVisible" :title="isCorp ? '导入对公账户流水' : '导入建行私卡流水'" width="780px" destroy-on-close @closed="resetImport">
      <el-form label-width="100px">
        <el-form-item v-if="isCorp" label="门店" required>
          <div class="import-account-field">
            <el-select
              v-model="importAccountId"
              placeholder="请选择门店对公账户"
              filterable
              :disabled="importing"
              style="width: 100%"
            >
              <el-option
                v-for="a in importAccounts"
                :key="a.id"
                :label="`${a.storeName}（${a.accountName}）`"
                :value="a.id"
              />
            </el-select>
            <div v-if="!importAccounts.length" class="import-account-tip">
              <span class="import-account-tip-warning">
                尚未配置门店对公账户，请先到「理房通账户配置」补充后再导入。
              </span>
            </div>
          </div>
        </el-form-item>
        <el-form-item label="流水文件" required>
          <el-upload
            drag
            :auto-upload="false"
            :limit="1"
            :disabled="importing"
            accept=".xlsx,.xls"
            :on-change="handleFileChange"
            :on-remove="handleFileRemove"
          >
            <div class="el-upload__text">将银行流水 Excel 拖到此处，或<em>点击选择</em></div>
          </el-upload>
        </el-form-item>
      </el-form>
      <el-alert
        type="info"
        :closable="false"
        show-icon
        :title="isCorp
          ? '按所选门店账户归属导入；模板列：交易时间 / 主机交易流水号 / 借方发生额 / 贷方发生额 / 账户余额 / 凭证号 / 摘要 / 对方账号 / 对方账号名称 / 对方开户行（借方=支出，贷方=收入）；按主机交易流水号去重。'
          : '模板列：记账日 / 交易日期 / 交易时间 / 支出 / 收入 / 账户余额 / 币种 / 摘要 / 对方账号 / 对方户名 / 交易地点；系统自动生成建行记账流水号。'"
      />
      <div v-if="importResult" class="import-result">
        <div class="result-line">
          <span>解析：{{ importResult.total }}</span>
          <span>新增：{{ importResult.inserted }}</span>
          <span>更新：{{ importResult.updated }}</span>
          <span>跳过：{{ importResult.skipped }}</span>
          <span :class="{ error: importResult.failCount > 0 }">失败：{{ importResult.failCount }}</span>
        </div>
        <div v-if="importResult.errors?.length" class="error-list">
          <div v-for="(item, index) in importResult.errors" :key="index" class="error-line">{{ item }}</div>
        </div>
        <div v-if="importResult.skippedDetails?.length" class="skip-list">
          <div class="skip-title">跳过明细（{{ importResult.skippedDetails.length }}）</div>
          <div v-for="(item, index) in importResult.skippedDetails" :key="'s'+index" class="skip-line">{{ item }}</div>
        </div>
      </div>
      <template #footer>
        <el-button @click="importVisible = false">关闭</el-button>
        <el-button type="primary" :loading="importing" @click="submitImport">开始导入</el-button>
      </template>
    </el-dialog>

    <!-- 匹配 -->
    <el-dialog v-model="matchVisible" title="流水匹配" width="900px" destroy-on-close>
      <el-form label-width="100px">
        <el-form-item label="流水金额">
          <span class="match-amount">{{ formatMoney(matchAmount) }}</span>
          <span class="match-tip">共 {{ matchRows.length }} 条流水</span>
        </el-form-item>
        <el-form-item label="匹配方式">
          <el-radio-group v-model="matchMode">
            <el-radio value="REIMBURSE">关联报销单</el-radio>
            <el-radio value="OTHER">标记其他业务</el-radio>
          </el-radio-group>
        </el-form-item>
        <template v-if="matchMode === 'REIMBURSE'">
          <el-form-item label="筛选">
            <el-input
              v-model.trim="candidateKeyword"
              placeholder="报销单号 / 收款方 / 交易流水号"
              clearable
              style="width: 260px"
              @keyup.enter="loadCandidates"
            />
            <el-button icon="Search" class="ml-8" @click="loadCandidates">查询候选</el-button>
          </el-form-item>
          <el-table
            v-loading="candidateLoading"
            :data="candidates"
            border
            size="small"
            highlight-current-row
            max-height="320"
            @current-change="handleCandidateChange"
          >
            <el-table-column width="46" align="center">
              <template #default="{ row }">
                <el-radio :model-value="String(selectedCandidateId ?? '')" :value="String(row.id)" @change="selectedCandidateId = row.id">
                  <span />
                </el-radio>
              </template>
            </el-table-column>
            <el-table-column prop="applyNo" label="报销单号" width="180" show-overflow-tooltip />
            <el-table-column prop="deptName" label="门店" width="110" show-overflow-tooltip />
            <el-table-column prop="payeeName" label="收款方" min-width="130" show-overflow-tooltip />
            <el-table-column label="金额" width="110" align="right">
              <template #default="{ row }">{{ formatMoney(row.totalAmount) }}</template>
            </el-table-column>
            <el-table-column label="差额" width="100" align="right">
              <template #default="{ row }">{{ formatMoney(row.amountDiff) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="90" align="center">
              <template #default="{ row }">{{ row.status === 'PAID' ? '已转账' : '待转账' }}</template>
            </el-table-column>
            <el-table-column prop="transactionSerialNo" label="交易流水号" width="150" show-overflow-tooltip />
            <template #empty>
              <el-empty description="未找到候选报销单" />
            </template>
          </el-table>
        </template>
        <el-form-item v-else label="业务类型">
          <el-select v-model="otherBizType" style="width: 220px">
            <el-option label="老客户推荐奖" value="REFERRAL" />
            <el-option label="工资" value="SALARY" />
            <el-option label="社保" value="SOCIAL" />
            <el-option label="国家税费" value="TAX" />
            <el-option label="其他收支" value="OTHER" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="matchVisible = false">取消</el-button>
        <el-button type="primary" :loading="matching" @click="submitMatch">确认匹配</el-button>
      </template>
    </el-dialog>

    <!-- 手续费关联 -->
    <el-dialog v-model="feeVisible" title="关联手续费" width="560px" destroy-on-close>
      <el-form label-width="120px">
        <el-form-item label="手续费流水">
          <span>{{ feeRows.map((row) => row.serialNo).join('、') }}</span>
        </el-form-item>
        <el-form-item label="目标转账流水号" required>
          <el-input
            v-model.trim="feeForm.transferSerialNo"
            placeholder="填写该笔转账的建行流水号或对公交易流水号"
          />
        </el-form-item>
        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="手续费将并入该笔转账成本；若目标流水已关联报销单，手续费金额自动计入对应报销成本。"
        />
      </el-form>
      <template #footer>
        <el-button @click="feeVisible = false">取消</el-button>
        <el-button type="primary" :loading="submittingFee" @click="submitFee">确认关联</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { bankApi } from '@/api/panjia/bank';
import { lfApi, type LfAccount } from '@/api/panjia/lf';
import { checkPermi } from '@/utils/permission';
import type {
  BankCcbStatement,
  BankCorpStatement,
  BankImportResult,
  BankMatchCandidate,
  BankStatementQuery
} from '@/api/panjia/bank';

type BankRow = BankCorpStatement | BankCcbStatement;
type BankId = string | number;

const props = withDefaults(defineProps<{ bankType?: 'CORP' | 'CCB' }>(), { bankType: 'CORP' });

const isCorp = computed(() => props.bankType === 'CORP');

const loading = ref(false);
const rows = ref<BankRow[]>([]);
const total = ref(0);
const selectedRows = ref<BankRow[]>([]);
const query = reactive<BankStatementQuery>({
  period: '',
  storeDeptId: undefined,
  matchStatus: '',
  keyword: ''
});
const pageQuery = reactive({ pageNum: 1, pageSize: 20 });

const matchStatusLabel = (status?: string) => {
  if (status === 'MATCHED') return '已匹配';
  if (status === 'IGNORED') return '已忽略';
  return '未匹配';
};

const formatMoney = (value?: number | string) => {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num.toFixed(2) : '0.00';
};

const formatTime = (value?: string) => (value ? String(value).replace('T', ' ').slice(0, 19) : '—');

const getList = async () => {
  loading.value = true;
  try {
    const params = { ...query, ...pageQuery };
    const res = isCorp.value ? await bankApi.listCorp(params) : await bankApi.listCcb(params);
    rows.value = (res?.rows ?? []) as BankRow[];
    total.value = res?.total ?? 0;
  } catch (e: any) {
    ElMessage.error(e?.message || '流水列表加载失败');
  } finally {
    loading.value = false;
  }
};

const handleSearch = () => {
  pageQuery.pageNum = 1;
  getList();
};

const resetQuery = () => {
  query.period = '';
  query.storeDeptId = undefined;
  query.matchStatus = '';
  query.keyword = '';
  handleSearch();
};

const handleSizeChange = () => {
  pageQuery.pageNum = 1;
  getList();
};

const handleSelectionChange = (selection: BankRow[]) => {
  selectedRows.value = selection;
};

// ---------------- 导入 ----------------
const importVisible = ref(false);
const importing = ref(false);
const importFile = ref<File | null>(null);
const importAccountId = ref<BankId | undefined>();
const corpAccounts = ref<LfAccount[]>([]);
const importResult = ref<BankImportResult | null>(null);

/** 门店下拉：与理房通流水一致，取自已配置对公账户的门店 */
const storeOptions = computed(() => {
  const map = new Map<string, string>();
  corpAccounts.value.forEach((a) => {
    if (a.storeDeptId && a.storeName) {
      map.set(String(a.storeDeptId), a.storeName);
    }
  });
  return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
});

const importAccounts = computed(() => corpAccounts.value.filter((a) => a.status === '0'));

const loadCorpAccounts = async () => {
  if (!isCorp.value || !checkPermi(['ledger:lf:account:list'])) {
    corpAccounts.value = [];
    return;
  }
  try {
    const page = await lfApi.listAccounts({ pageNum: 1, pageSize: 500 });
    corpAccounts.value = page.rows || [];
  } catch {
    corpAccounts.value = [];
  }
};

const openImport = () => {
  importVisible.value = true;
  if (isCorp.value) {
    void loadCorpAccounts();
  }
};

const handleDownloadTemplate = () => {
  if (isCorp.value) {
    void bankApi.corpTemplate();
  } else {
    void bankApi.ccbTemplate();
  }
};

const handleFileChange = (file: any) => {
  importFile.value = file.raw ?? null;
  importResult.value = null;
};

const handleFileRemove = () => {
  importFile.value = null;
};

const resetImport = () => {
  importFile.value = null;
  importResult.value = null;
  importAccountId.value = undefined;
};

const submitImport = async () => {
  let storeDeptId: BankId | undefined;
  if (isCorp.value) {
    const account = corpAccounts.value.find((a) => String(a.id) === String(importAccountId.value));
    if (!account) {
      ElMessage.warning('请选择门店');
      return;
    }
    if (!account.storeDeptId) {
      ElMessage.warning('所选账户未关联门店，请先在「理房通账户配置」中维护');
      return;
    }
    storeDeptId = account.storeDeptId as BankId;
  }
  if (!importFile.value) {
    ElMessage.warning('请选择流水文件');
    return;
  }
  importing.value = true;
  try {
    importResult.value = isCorp.value
      ? await bankApi.importCorp(importFile.value, storeDeptId!)
      : await bankApi.importCcb(importFile.value);
    if ((importResult.value?.failCount ?? 0) > 0) {
      ElMessage.warning('导入完成，部分行失败，请查看失败原因');
    } else {
      ElMessage.success('流水导入完成');
    }
    getList();
  } catch (e: any) {
    ElMessage.error(e?.message || '流水导入失败');
  } finally {
    importing.value = false;
  }
};

// ---------------- 匹配 ----------------
const matchVisible = ref(false);
const matching = ref(false);
const matchRows = ref<BankRow[]>([]);
const matchMode = ref<'REIMBURSE' | 'OTHER'>('REIMBURSE');
const otherBizType = ref('OTHER');
const candidates = ref<BankMatchCandidate[]>([]);
const candidateLoading = ref(false);
const candidateKeyword = ref('');
const selectedCandidateId = ref<BankId | null>(null);

const matchAmount = computed(() =>
  matchRows.value.reduce((sum, row) => {
    const expense = Number((row as any).expenseAmount) || 0;
    const income = Number((row as any).incomeAmount) || 0;
    return sum + (expense || income);
  }, 0)
);

const openMatchForSelection = () => {
  if (!selectedRows.value.length) {
    ElMessage.warning('请先勾选流水');
    return;
  }
  openMatch(selectedRows.value);
};

const openMatch = (targetRows: any[]) => {
  if (!targetRows.length) return;
  matchRows.value = targetRows;
  matchMode.value = 'REIMBURSE';
  otherBizType.value = 'OTHER';
  selectedCandidateId.value = null;
  candidateKeyword.value = '';
  candidates.value = [];
  matchVisible.value = true;
  loadCandidates();
};

const loadCandidates = async () => {
  candidateLoading.value = true;
  try {
    const first = matchRows.value[0];
    candidates.value = await bankApi.matchCandidates({
      amount: Number(matchAmount.value.toFixed(2)),
      date: first?.transactionTime,
      keyword: candidateKeyword.value || undefined
    });
  } catch (e: any) {
    ElMessage.error(e?.message || '候选报销单加载失败');
  } finally {
    candidateLoading.value = false;
  }
};

const handleCandidateChange = (row?: BankMatchCandidate) => {
  if (row) selectedCandidateId.value = row.id;
};

const submitMatch = async () => {
  if (!matchRows.value.length) return;
  const ids = matchRows.value.map((row) => row.id);
  matching.value = true;
  try {
    if (matchMode.value === 'REIMBURSE') {
      if (!selectedCandidateId.value) {
        ElMessage.warning('请选择要关联的报销单');
        return;
      }
      await bankApi.match({
        bankType: props.bankType,
        ids,
        bizType: 'REIMBURSE',
        bizId: selectedCandidateId.value
      });
    } else {
      await bankApi.match({ bankType: props.bankType, ids, bizType: otherBizType.value });
    }
    ElMessage.success('匹配成功');
    matchVisible.value = false;
    getList();
  } catch (e: any) {
    ElMessage.error(e?.message || '匹配失败');
  } finally {
    matching.value = false;
  }
};

const handleUnmatch = async (row: any) => {
  try {
    await ElMessageBox.confirm('确认取消该笔流水的业务关联？', '取消匹配', {
      type: 'warning',
      confirmButtonText: '确认取消',
      cancelButtonText: '返回'
    });
  } catch {
    return;
  }
  try {
    await bankApi.unmatch({ bankType: props.bankType, ids: [row.id] });
    ElMessage.success('已取消匹配');
    getList();
  } catch (e: any) {
    ElMessage.error(e?.message || '取消匹配失败');
  }
};

// ---------------- 手续费 ----------------
const feeVisible = ref(false);
const submittingFee = ref(false);
const feeRows = ref<BankCcbStatement[]>([]);
const feeForm = reactive({ transferSerialNo: '' });

const openFee = (row: any) => {
  feeRows.value = [row as BankCcbStatement];
  feeForm.transferSerialNo = '';
  feeVisible.value = true;
};

const submitFee = async () => {
  if (!feeForm.transferSerialNo) {
    ElMessage.warning('请填写目标转账流水号');
    return;
  }
  submittingFee.value = true;
  try {
    await bankApi.feeLink({
      ids: feeRows.value.map((row) => row.id),
      transferSerialNo: feeForm.transferSerialNo
    });
    ElMessage.success('手续费关联成功');
    feeVisible.value = false;
    getList();
  } catch (e: any) {
    ElMessage.error(e?.message || '手续费关联失败');
  } finally {
    submittingFee.value = false;
  }
};

onMounted(() => {
  loadCorpAccounts();
  getList();
});
</script>

<style scoped lang="scss">
.import-account-field {
  width: 100%;
}

.bank-page {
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

  .import-result {
    margin-top: 12px;
    padding: 10px 12px;
    background: var(--el-fill-color-light);
    border-radius: 4px;
  }

  .import-account-tip {
    margin-top: 6px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .import-account-tip-warning {
    color: var(--el-color-warning);
  }

  .result-line {
    display: flex;
    gap: 18px;
    font-size: 13px;
  }

  .error-list {
    max-height: 160px;
    overflow: auto;
    margin-top: 8px;
    color: var(--el-color-danger);
    font-size: 12px;
  }

  .error-line {
    line-height: 20px;
  }

  .skip-list {
    max-height: 160px;
    overflow: auto;
    margin-top: 8px;
    color: var(--el-color-warning);
    font-size: 12px;
  }

  .skip-title {
    font-weight: 600;
    margin-bottom: 2px;
  }

  .skip-line {
    line-height: 20px;
  }

  .match-amount {
    font-size: 18px;
    font-weight: 600;
    color: var(--el-color-danger);
    margin-right: 12px;
  }

  .match-tip {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .ml-8 {
    margin-left: 8px;
  }
}
</style>
