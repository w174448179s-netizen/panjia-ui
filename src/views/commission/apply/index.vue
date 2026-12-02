<template>
  <div class="commission-apply-page">
    <el-card class="page-card" v-loading="loading">
      <!-- 筛选条件 -->
      <el-form class="filter-form" :inline="true" :model="queryParams" @submit.prevent>
        <el-form-item label="门店/组别">
          <PanjiaDeptSelect
            v-model="queryParams.deptId"
            :placeholder="deptLocked ? '本部门' : '全部门店/组别'"
            :clearable="!deptLocked"
            width="210px"
            @change="handleDeptChange"
          />
        </el-form-item>
        <el-form-item v-if="!isAgent" label="员工" prop="employeeId">
          <EmployeeSelect
            v-model="queryParams.employeeId"
            :dept-id="queryParams.deptId"
            width="230px"
            placeholder="姓名/工号搜索"
            @change="handleQuery"
          />
        </el-form-item>
        <el-form-item label="类型" prop="bizType">
          <el-select
            v-model="queryParams.bizType"
            placeholder="全部类型"
            clearable
            filterable
            style="width: 160px"
            @change="handleQuery"
          >
            <el-option v-for="t in bizTypeOptions" :key="t" :label="t" :value="t" />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="queryParams.keyword"
            placeholder="合同号/订单号/房源"
            clearable
            style="width: 200px"
            @keyup.enter="handleQuery"
            @clear="handleQuery"
          />
        </el-form-item>
        <el-form-item label="退单">
          <el-select v-model="queryParams.refundFilter" placeholder="全部" clearable style="width: 120px" @change="handleQuery">
            <el-option value="" label="全部" />
            <el-option value="REFUND" label="仅退单" />
            <el-option value="NORMAL" label="仅正常" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="Search" @click="handleQuery">搜索</el-button>
          <el-button icon="Refresh" @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>

      <!-- 汇总条 -->
      <div class="summary-bar">
        <div class="summary-left">
          <span class="summary-text">
            共 <b>{{ summary.contractCount }}</b> 个可发起合同 ·
            涉及 <b>{{ summary.employeeCount }}</b> 人 ·
            <b>{{ summary.detailCount }}</b> 条明细
          </span>
        </div>
        <div class="summary-right">
          <span class="summary-amount">
            结佣合计：<b>{{ formatAmount(summary.totalAmount) }}</b>
            <span class="summary-sub">（计薪业绩 {{ formatAmount(summary.totalConvertedAmount) }}）</span>
            <template v-if="canViewReceived">
              <span class="summary-sep">｜</span>
              实收合计：<b>{{ formatAmount(summary.totalReceivedAmount) }}</b>
              <template v-if="num(summary.totalReceivedNetAmount) !== num(summary.totalReceivedAmount)">
                ｜实收净额：<b :class="{ 'received-net-negative': num(summary.totalReceivedNetAmount) < 0 }">{{ formatAmount(summary.totalReceivedNetAmount) }}</b>
              </template>
            </template>
            <span class="summary-sep">｜</span>
            新签合计：<b>{{ formatAmount(summary.totalExpectedAmount) }}</b>
            <span class="summary-sub">（计薪业绩 {{ formatAmount(summary.totalExpectedConvertedAmount) }}）</span>
          </span>
          <el-button v-if="checkPermi(['commission:apply:add'])" type="primary" icon="Plus" @click="openBatchApply">
            批量发起{{ selectedRows.length > 0 ? `(${selectedRows.length})` : '' }}
          </el-button>
        </div>
      </div>

      <!-- 合同维度表格 -->
      <el-table border class="data-table" :data="contractList" :empty-text="emptyText" @selection-change="onSelectionChange">
        <el-table-column type="selection" width="50" />
        <el-table-column label="期间" align="center" width="150" fixed="left">
          <template #default="{ row }">
            <div>{{ row.periods || row.period || '—' }}</div>
            <!-- 多期合并行：期间串仅为展示语义，发起时跨期正负合并成单并落账到当前月 -->
            <el-tooltip v-if="row.periods" content="多期未结佣业绩合并为一行：发起时按合同跨期合并（正负不抵消），单据落账发起当月" placement="top">
              <el-tag type="info" size="small" effect="plain">多期合并</el-tag>
            </el-tooltip>
          </template>
        </el-table-column>
        <el-table-column label="合同号/订单号" align="center" min-width="180" show-overflow-tooltip fixed="left">
          <template #default="{ row }">
            <el-button type="primary" link class="contract-link" @click="openDetail(row as CommissionContractVO)">
              {{ contractOrOrderNo(row as CommissionContractVO) }}
            </el-button>
          </template>
        </el-table-column>
        <!-- 实收金额：实收调整（含结佣联动）生效时展示「原值 → 调整后值」；
             无负向新签行时并列展示正/负/净额，负向实收不再丢失 -->
        <el-table-column v-if="canViewReceived" label="实收金额/净额" align="right" width="210">
          <template #default="{ row }">
            <div class="received-row">
              <template v-if="row.receivedAmountAdjusted && row.originalReceivedAmount != null">
                <span class="amount-strike">¥{{ formatAmount(row.originalReceivedAmount) }}</span>
                <span class="amount-arrow">→</span>
                <span class="amount amount-received">¥{{ formatAmount(row.receivedAmount) }}</span>
              </template>
              <span v-else class="amount amount-received">¥{{ formatAmount(row.receivedAmount) }}</span>
            </div>
            <el-tooltip
              v-if="row.receivedNetAmount != null && num(row.receivedNetAmount) !== num(row.receivedAmount)"
              placement="top"
            >
              <template #content>
                正向实收：¥{{ formatAmount(row.receivedPositiveAmount) }}<br />
                负向实收：¥{{ formatAmount(row.receivedNegativeAmount) }}
              </template>
              <div :class="['received-net-line', num(row.receivedNetAmount) < 0 ? 'received-net-negative' : 'amount-received']">
                净额 ¥{{ formatAmount(row.receivedNetAmount) }}
              </div>
            </el-tooltip>
          </template>
        </el-table-column>
        <el-table-column label="结佣业绩" align="right" width="180">
          <template #default="{ row }">
            <el-tooltip
              v-if="num(row.amount) === 0"
              content="新签业绩缺失，请先导入或补录该合同新签"
              placement="top"
            >
              <span class="amount amount-zero">¥0.00</span>
            </el-tooltip>
            <span v-else class="amount amount-red">¥{{ formatAmount(row.amount) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="计薪业绩" align="right" width="150">
          <template #default="{ row }">
            <span class="amount amount-ink">¥{{ formatAmount(row.convertedAmount) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="类型" align="center" width="100">
          <template #default="{ row }">{{ row.bizType || '—' }}</template>
        </el-table-column>
        <el-table-column label="房源地址" align="left" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">{{ row.propertyAddress || '—' }}</template>
        </el-table-column>
        <el-table-column label="签约/认购时间" align="center" width="170">
          <template #default="{ row }">{{ formatDateTime(row.businessDate) }}</template>
        </el-table-column>
        <el-table-column label="涉及人数" align="center" width="80">
          <template #default="{ row }">{{ row.employeeCount ?? 0 }}</template>
        </el-table-column>
        <el-table-column label="明细条数" align="center" width="80">
          <template #default="{ row }">{{ row.detailCount ?? 0 }}</template>
        </el-table-column>
        <el-table-column label="操作" align="center" width="150" fixed="right">
          <template #default="{ row }">
            <div class="table-actions">
              <el-button link type="primary" @click="openDetail(row as CommissionContractVO)">详情</el-button>
              <el-button
                link type="warning"
                :loading="submittingMap[contractOrOrderNo(row as CommissionContractVO)]"
                @click="onSubmit(row as CommissionContractVO)"
              >发起</el-button>
            </div>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="该条件下暂无可发起合同" />
        </template>
      </el-table>

      <!-- 分页 -->
      <div class="pager-bar">
        <el-pagination
          background
          layout="total, sizes, prev, pager, next, jumper"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          v-model:current-page="queryParams.pageNum"
          v-model:page-size="queryParams.pageSize"
          @size-change="handleQuery"
          @current-change="getList"
        />
      </div>
    </el-card>

    <!-- 批量发起弹窗：勾选确认 + 选择结佣期间 → 等待处理完成 → 展示结果 -->
    <el-dialog v-model="showBatchApply" title="批量发起结佣" width="600px" @close="resetBatchApply">
      <div v-if="batchApplyLoading" class="batch-waiting">
        <el-icon class="is-loading" :size="32"><Loading /></el-icon>
        <p class="waiting-text">正在批量发起，请耐心等待...</p>
        <p class="waiting-sub">共 {{ batchWaitingCount }} 张单据，逐张处理中</p>
      </div>

      <div v-else-if="batchApplyResult" class="batch-result">
        <el-result :icon="batchApplyResult.failed > 0 ? 'warning' : 'success'" :title="batchApplySummary">
        </el-result>
        <div class="result-detail">
          <div v-if="batchApplyResult.successContracts.length" class="result-section">
            <div class="result-label success">成功（{{ batchApplyResult.success }}）</div>
            <div class="contract-list">{{ batchApplyResult.successContracts.join('、') }}</div>
          </div>
          <div v-if="batchApplyResult.skippedContracts.length" class="result-section">
            <div class="result-label skip">跳过（{{ batchApplyResult.skipped }}）</div>
            <div class="contract-list">{{ batchApplyResult.skippedContracts.join('、') }}</div>
          </div>
          <div v-if="batchApplyResult.failedContracts.length" class="result-section">
            <div class="result-label fail">失败（{{ batchApplyResult.failed }}）</div>
            <div class="contract-list">{{ batchApplyResult.failedContracts.join('、') }}</div>
          </div>
        </div>
      </div>

      <!-- 确认视图：勾选单据 / 录入合同号 两种模式 -->
      <template v-else>
        <div class="batch-confirm">
          <el-radio-group v-model="batchMode" class="batch-mode-switch">
            <el-radio-button value="select">勾选单据{{ selectedRows.length > 0 ? `（${selectedRows.length}）` : '' }}</el-radio-button>
            <el-radio-button value="manual">录入合同号</el-radio-button>
          </el-radio-group>

          <!-- 勾选模式 -->
          <template v-if="batchMode === 'select'">
            <p class="confirm-text">将批量发起以下 <b>{{ selectedRows.length }}</b> 张单据：</p>
            <el-table :data="selectedRows" border max-height="240" size="small">
              <el-table-column label="合同号/订单号" align="center" min-width="160" show-overflow-tooltip>
                <template #default="{ row }">{{ contractOrOrderNo(row as CommissionContractVO) }}</template>
              </el-table-column>
              <el-table-column label="结佣业绩" align="right" width="120">
                <template #default="{ row }">{{ formatAmount(row.amount) }}</template>
              </el-table-column>
            </el-table>
            <el-empty v-if="selectedRows.length === 0" description="请先在列表勾选可发起合同，或切换到「录入合同号」" :image-size="60" />
          </template>

          <!-- 录入模式 -->
          <template v-else>
            <p class="confirm-text">录入合同号/订单号（<b>必填</b>）：</p>
            <el-input
              v-model="batchApplyForm.contractNosText"
              type="textarea"
              :rows="8"
              placeholder="每行一个合同号/订单号（以列表展示的编号为准），或用逗号/空格分隔"
            />
          </template>

          <el-form label-width="90px" style="margin-top: 16px">
            <el-form-item label="结佣期间">
              <el-date-picker
                v-model="batchApplyForm.period"
                type="month"
                value-format="YYYY-MM"
                placeholder="不选=全部未结佣业绩"
                style="width: 200px"
              />
            </el-form-item>
          </el-form>
          <div class="batch-hint">
            不选结佣期间 = 结佣该合同<b>全部未结佣业绩</b>（跨期正负合并），落账到当前月；选了期间则只结该月及之前。<b>已有未完结单的订单会跳过。</b>
          </div>
        </div>
      </template>

      <template #footer>
        <el-button v-if="!batchApplyResult && !batchApplyLoading" @click="showBatchApply = false">取消</el-button>
        <el-button v-if="!batchApplyResult && !batchApplyLoading" type="primary" @click="doBatchApply">开始发起</el-button>
        <el-button v-if="batchApplyResult" type="primary" @click="closeBatchApply">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 单个发起：选择结佣期间（月份选择框，YYYY-MM） -->
    <el-dialog v-model="singleApplyForm.visible" title="发起结佣" width="500px" append-to-body @close="resetSingleApply">
      <el-form label-width="110px" @submit.prevent>
        <el-form-item label="合同号">
          <span class="single-contract-no">{{ singleApplyForm.contractNo || '—' }}</span>
        </el-form-item>
        <el-form-item v-if="singleApplyForm.orderNo" label="订单号">
          <span class="single-contract-no">{{ singleApplyForm.orderNo }}</span>
        </el-form-item>
        <el-form-item label="结佣期间">
          <el-date-picker
            v-model="singleApplyForm.period"
            type="month"
            value-format="YYYY-MM"
            placeholder="不选=全部未结佣业绩"
            clearable
            style="width: 220px"
          />
        </el-form-item>
        <div class="single-hint">
          不选期间 = 结佣该合同全部未结佣业绩（跨期正负合并），落账到当前月；选了期间则只结该月及之前。发起后提交审批。
        </div>
      </el-form>
      <template #footer>
        <el-button @click="singleApplyForm.visible = false">取消</el-button>
        <el-button type="primary" :loading="singleApplyForm.submitting" @click="doSingleApply">确定发起</el-button>
      </template>
    </el-dialog>

    <!-- 合同详情：跨期新签业绩构成（结佣金额口径 = ACTIVE PERF_EXPECT） -->
    <el-dialog
      v-model="detailDialog.visible"
      title="合同详情"
      width="1100px"
      top="5vh"
      append-to-body
      class="contract-detail-dialog"
    >
      <el-descriptions :column="3" border size="small" class="detail-desc">
        <el-descriptions-item label="合同号">{{ detailDialog.contractNo || '—' }}</el-descriptions-item>
        <el-descriptions-item label="订单号">{{ detailDialog.orderNo || '—' }}</el-descriptions-item>
        <el-descriptions-item label="类型">{{ detailDialog.bizType || '—' }}</el-descriptions-item>
        <el-descriptions-item label="房源地址" :span="3">{{ detailDialog.propertyAddress || '—' }}</el-descriptions-item>
        <el-descriptions-item label="签约/认购时间">{{ formatDateTime(detailDialog.businessDate) }}</el-descriptions-item>
        <el-descriptions-item v-if="canViewReceived" label="实收状态">
          <el-tag v-if="detailDialog.receivedStatus === 'APPROVED'" type="success" size="small">审批通过</el-tag>
          <el-tag v-else-if="detailDialog.receivedStatus === 'SUBMITTED'" type="warning" size="small">审批中</el-tag>
          <el-tag v-else-if="detailDialog.receivedStatus === 'DRAFT'" type="info" size="small">草稿</el-tag>
          <span v-else>—</span>
        </el-descriptions-item>
        <el-descriptions-item label="结佣合计">
          <span class="amount amount-red">¥{{ formatAmount(detailDialog.amount) }}</span>
        </el-descriptions-item>
        <el-descriptions-item v-if="canViewReceived" label="实收合计">
          <div class="received-summary">
            <template
              v-if="num(detailDialog.receivedPositiveAmount) !== 0
                && num(detailDialog.receivedNegativeAmount) !== 0"
            >
              <div>
                正向：<span class="amount amount-received">¥{{ formatAmount(detailDialog.receivedPositiveAmount) }}</span>
              </div>
              <div>
                负向：<span class="amount detail-net-negative">¥{{ formatAmount(detailDialog.receivedNegativeAmount) }}</span>
              </div>
              <div>
                净额：<span :class="['amount', num(detailDialog.receivedNetAmount) < 0 ? 'detail-net-negative' : 'amount-received']">¥{{ formatAmount(detailDialog.receivedNetAmount) }}</span>
              </div>
            </template>
            <template v-else>
              <template v-if="detailDialog.receivedAmountAdjusted && detailDialog.originalReceivedAmount != null">
                <span class="amount-strike">¥{{ formatAmount(detailDialog.originalReceivedAmount) }}</span>
                <span class="amount-arrow">→</span>
              </template>
              <span :class="['amount', num(detailDialog.receivedNetAmount) < 0 ? 'detail-net-negative' : 'amount-received']">
                ¥{{ formatAmount(detailDialog.receivedNetAmount) }}
              </span>
            </template>
          </div>
        </el-descriptions-item>
      </el-descriptions>

      <div class="detail-summary-bar">
        <span>新签业绩构成：涉及 <b>{{ detailEmployees }}</b> 人 · <b>{{ detailList.length }}</b> 条明细（新签按本行方向跨全部期间；实收按本行到账归属窗口，正负分列）</span>
        <span class="detail-total">
          新签合计：<b :class="{ 'amount-negative': detailTotal < 0 }">{{ formatAmount(detailTotal) }}</b>
          <template v-if="canViewReceived">
            ｜实收净额：<b :class="{ 'detail-net-negative': detailReceivedNet < 0 }">{{ formatAmount(detailReceivedNet) }}</b>
            <span v-if="detailReceivedMismatch" class="detail-warning">（实收明细与行值不一致）</span>
          </template>
          <template v-if="detailConvertedTotal !== null">
            ｜计薪业绩：<b :class="{ 'amount-negative': detailConvertedTotal < 0 }">{{ formatAmount(detailConvertedTotal) }}</b>
          </template>
        </span>
      </div>

      <el-table border class="data-table" :data="detailList" v-loading="detailLoading" max-height="420">
        <el-table-column label="期间" align="center" width="90">
          <template #default="{ row }">{{ row.period }}</template>
        </el-table-column>
        <el-table-column label="门店/组别" align="left" prop="deptPath" min-width="160" show-overflow-tooltip>
          <template #default="{ row }">{{ row.deptPath || '—' }}</template>
        </el-table-column>
        <el-table-column label="工号" align="center" width="100">
          <template #default="{ row }">{{ row.employeeCode || '—' }}</template>
        </el-table-column>
        <el-table-column label="姓名" align="center" width="120">
          <template #default="{ row }">
            <div class="employee-cell">
              <span>{{ row.employeeName || '—' }}</span>
              <el-tag v-if="row.unmatchedReal" size="small" type="info">仅实收</el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="角色" align="center" width="100">
          <template #default="{ row }">{{ row.roleType || row.roleName || '—' }}</template>
        </el-table-column>
        <el-table-column label="占比" align="center" width="80">
          <template #default="{ row }">{{ row.shareRatio != null ? (Number(row.shareRatio) * 100).toFixed(1) + '%' : '—' }}</template>
        </el-table-column>
        <el-table-column v-if="canViewReceived" label="实收（正/负/净）" align="right" width="220">
          <template #default="{ row }">
            <div
              v-if="num(row.receivedPositiveAmount) !== 0 && num(row.receivedNegativeAmount) !== 0"
              class="received-stack"
            >
              <div class="received-line">
                <span class="received-label">正</span>
                <span class="amount amount-received">{{ formatAmount(row.receivedPositiveAmount) }}</span>
              </div>
              <div class="received-line">
                <span class="received-label">负</span>
                <span class="amount detail-net-negative">{{ formatAmount(row.receivedNegativeAmount) }}</span>
              </div>
              <div class="received-line received-net">
                <span class="received-label">净</span>
                <template v-if="row.originalReceivedNetAmount != null && num(row.originalReceivedNetAmount) !== num(row.receivedNetAmount)">
                  <span class="amount-strike">{{ formatAmount(row.originalReceivedNetAmount) }}</span>
                  <span class="amount-arrow">→</span>
                </template>
                <span :class="['amount', num(row.receivedNetAmount) < 0 ? 'detail-net-negative' : 'amount-received']">{{ formatAmount(row.receivedNetAmount) }}</span>
              </div>
            </div>
            <template v-else>
              <template v-if="row.originalReceivedNetAmount != null && num(row.originalReceivedNetAmount) !== num(row.receivedNetAmount)">
                <span class="amount-strike">{{ formatAmount(row.originalReceivedNetAmount) }}</span>
                <span class="amount-arrow">→</span>
              </template>
              <span :class="['amount', num(row.receivedNetAmount) < 0 ? 'detail-net-negative' : 'amount-received']">{{ formatAmount(row.receivedNetAmount) }}</span>
            </template>
          </template>
        </el-table-column>
        <el-table-column label="新签业绩" align="right" width="180">
          <template #default="{ row }">
            <template v-if="row.originalAmount != null && num(row.originalAmount) !== num(row.amount)">
              <span class="amount-strike">{{ formatAmount(row.originalAmount) }}</span>
              <span class="amount-arrow">→</span>
              <span :class="['amount', num(row.amount) < 0 ? 'amount-negative' : 'amount-ink']">{{ formatAmount(row.amount) }}</span>
            </template>
            <span v-else :class="['amount', num(row.amount) < 0 ? 'amount-negative' : 'amount-ink']">{{ formatAmount(row.amount) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="计薪业绩" align="right" width="120">
          <template #default="{ row }">
            <span :class="['amount', num(row.convertedAmount) < 0 ? 'amount-negative' : 'amount-ink']">{{ formatAmount(row.convertedAmount) }}</span>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { Loading } from '@element-plus/icons-vue';
import { commissionApi, type CommissionContractVO, type BatchResultDTO } from '@/api/panjia/commission';
import { performanceApi, type PerformanceManageRow } from '@/api/panjia/performance';
import EmployeeSelect from '@/components/EmployeeSelect/index.vue';
import PanjiaDeptSelect from '@/components/PanjiaDeptSelect/index.vue';
import { useDeptScope } from '@/hooks/useDeptScope';
import { checkPermi } from '@/utils/permission';
import { resolveBizNo } from '@/utils/panjiaBiz';
import { useUserStore } from '@/store/modules/user';

const userStore = useUserStore();
/** 经纪人：本人口径（后端强制按本人 employeeId 过滤），不展示员工筛选 */
const isAgent = computed(() => userStore.roles.includes('agent'));
/** 实收数据可见性：无实收调整按钮权限 perf:received:adjust:add 时隐藏实收金额，详情也不请求实收明细 */
const canViewReceived = computed(() => checkPermi(['perf:received:adjust:add']));

const loading = ref(false);
const contractList = ref<CommissionContractVO[]>([]);
const total = ref(0);

// 发起页无期间概念：查全部实收审批通过且未结佣的合同
const queryParams = reactive({
  pageNum: 1,
  pageSize: 20,
  deptId: undefined as string | undefined,
  employeeId: undefined as string | undefined,
  bizType: undefined as string | undefined,
  keyword: '' as string,
  refundFilter: '' as string,
});

// 汇总统计：后端按过滤后全集返回（跨页全局，不随分页变化）
const emptySummary = () => ({ contractCount: 0, employeeCount: 0, detailCount: 0, totalAmount: 0, totalConvertedAmount: 0, totalExpectedAmount: 0, totalExpectedConvertedAmount: 0, totalReceivedAmount: 0, totalReceivedNetAmount: 0 });
const summary = ref(emptySummary());

// 数字安全转换
const num = (v: number | string | null | undefined): number => {
  if (v === undefined || v === null || v === '') return 0;
  const n = Number(v);
  return Number.isNaN(n) ? 0 : n;
};

// 金额格式化
const formatAmount = (n: number | string | null | undefined) =>
  n == null ? '0.00' : num(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// 合同号/订单号合并展示：一手房、房产金融、家装荐客以订单号为准，其它以合同号为准（空则回退）
const contractOrOrderNo = (row: CommissionContractVO): string =>
  resolveBizNo(row.bizType, row.contractNo, row.orderNo) || '—';

// 部门口径（全系统统一：所有用户查本部门及以下；详情弹窗的归属门店翻译在 CommissionApplyDetail 内自处理）
const { deptLocked, defaultDeptId } = useDeptScope();

// 类型下拉选项：随部门数据范围实时变化（与列表同权限口径）
const bizTypeOptions = ref<string[]>([]);
const loadBizTypes = async () => {
  // 类型下拉依赖 perf:fact:list；无该权限（如仅 commission:apply）时不调用，避免 403 弹错
  if (!checkPermi(['perf:fact:list'])) { bizTypeOptions.value = []; return; }
  try {
    const res = await performanceApi.listSearchBizTypes({
      deptId: isAgent.value ? undefined : queryParams.deptId,
      employeeId: isAgent.value ? undefined : queryParams.employeeId,
    });
    bizTypeOptions.value = res.data ?? [];
  } catch { bizTypeOptions.value = []; }
};

/** 门店/组别变化：原选中员工可能不在新部门范围内，清空员工筛选后再按新范围查询 */
const handleDeptChange = () => {
  queryParams.employeeId = undefined;
  loadBizTypes().then(handleQuery);
};

// 列表
const getList = async () => {
  // 至少选择门店或录入关键字，避免全公司全表扫描
  if (!queryParams.deptId && !queryParams.keyword?.trim()) {
    contractList.value = [];
    total.value = 0;
    summary.value = emptySummary();
    return;
  }
  loading.value = true;
  try {
    const res: any = await commissionApi.listAvailableContracts({
      deptId: queryParams.deptId || undefined,
      employeeId: queryParams.employeeId || undefined,
      bizType: queryParams.bizType || undefined,
      keyword: queryParams.keyword || undefined,
      refundFilter: queryParams.refundFilter || undefined,
      pageNum: queryParams.pageNum,
      pageSize: queryParams.pageSize,
    });
    const data = res.data;
    contractList.value = data?.rows ?? [];
    total.value = data?.total ?? 0;
    summary.value = {
      contractCount: num(data?.summary?.contractCount) || total.value,
      employeeCount: num(data?.summary?.employeeCount),
      detailCount: num(data?.summary?.detailCount),
      totalAmount: num(data?.summary?.totalAmount),
      totalConvertedAmount: num(data?.summary?.totalConvertedAmount),
      totalExpectedAmount: num(data?.summary?.totalExpectedAmount),
      totalExpectedConvertedAmount: num(data?.summary?.totalExpectedConvertedAmount),
      totalReceivedAmount: num(data?.summary?.totalReceivedAmount),
      totalReceivedNetAmount: num(data?.summary?.totalReceivedNetAmount ?? data?.summary?.totalReceivedAmount),
    };
  } catch {
    contractList.value = [];
    total.value = 0;
    summary.value = emptySummary();
  } finally {
    loading.value = false;
  }
};

const handleQuery = () => {
  queryParams.pageNum = 1;
  getList();
};

/** 空态提示 */
const emptyText = computed(() => {
  if (!queryParams.deptId && !queryParams.keyword?.trim()) {
    return '请选择门店或录入关键字查询';
  }
  return '该条件下暂无可发起合同';
});

const resetQuery = () => {
  Object.assign(queryParams, {
    deptId: defaultDeptId(), employeeId: undefined, bizType: undefined, keyword: '', refundFilter: '', pageNum: 1,
  });
  loadBizTypes().then(getList);
};

// 按钮 loading 状态（以 contractNo 为 key）
const submittingMap = reactive<Record<string, boolean>>({});

// 批量发起：勾选/录入合同号 → 确认 → 等待 → 展示结果
const showBatchApply = ref(false);
const batchApplyLoading = ref(false);
const batchApplyResult = ref<BatchResultDTO | null>(null);
const selectedRows = ref<CommissionContractVO[]>([]);

const onSelectionChange = (rows: CommissionContractVO[]) => {
  selectedRows.value = rows;
};

/** 批量方式：select=勾选列表单据；manual=手工录入合同号/订单号 */
const batchMode = ref<'select' | 'manual'>('select');
/** 等待视图展示的单据数（勾选=勾选数，录入=解析后的号码数） */
const batchWaitingCount = ref(0);

const batchApplyForm = reactive({
  period: '',
  contractNosText: '',
});

const openBatchApply = () => {
  resetBatchApply();
  batchMode.value = selectedRows.value.length > 0 ? 'select' : 'manual';
  // 结佣期间默认不选中：留空 = 结佣全部未结佣业绩（落账当前月）
  showBatchApply.value = true;
};
const batchApplySummary = computed(() => {
  const r = batchApplyResult.value;
  if (!r) return '';
  const generated = r.generatedApplications ? `（共生成 ${r.generatedApplications} 张结佣单）` : '';
  return `成功 ${r.success} 个${generated}，跳过 ${r.skipped} 个，失败 ${r.failed} 个`;
});
const resetBatchApply = () => {
  batchApplyForm.period = '';
  batchApplyForm.contractNosText = '';
  batchApplyLoading.value = false;
  batchApplyResult.value = null;
  batchWaitingCount.value = 0;
};
const closeBatchApply = () => {
  showBatchApply.value = false;
  resetBatchApply();
  getList();
};
const doBatchApply = async () => {
  let contractNos: string[] = [];
  if (batchMode.value === 'select') {
    if (selectedRows.value.length === 0) {
      ElMessage.warning('请至少勾选一张单据');
      return;
    }
    // 提取合同号/订单号：优先订单号（精确），无订单号用合同号（展开全部订单）
    contractNos = selectedRows.value
      .map((row) => row.orderNo || row.contractNo)
      .filter(Boolean) as string[];
    if (contractNos.length === 0) {
      ElMessage.warning('所选单据无有效合同号/订单号');
      return;
    }
  } else {
    contractNos = batchApplyForm.contractNosText
      .split(/[\n,，\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (contractNos.length === 0) {
      ElMessage.warning('请输入至少一个合同号');
      return;
    }
  }
  batchWaitingCount.value = contractNos.length;
  batchApplyLoading.value = true;
  try {
    // 传发起人选择的结佣期间；实收事实跨期查找，不按实收月归属
    const res: any = await commissionApi.batchApplyByContract(batchApplyForm.period, contractNos);
    batchApplyResult.value = res.data;
  } catch { /* 拦截器处理 */ } finally {
    batchApplyLoading.value = false;
  }
};

// 单个发起：月份选择框选择结佣期间，确定后一次完成发起+提交
// 合同号、订单号同传后台：以订单号为准（同合同多订单各自独立发起，互不串单）
const singleApplyForm = reactive({
  visible: false,
  submitting: false,
  bizNo: '',
  contractNo: '',
  orderNo: '' as string | undefined,
  period: '',
});
const resetSingleApply = () => {
  singleApplyForm.submitting = false;
  singleApplyForm.bizNo = '';
  singleApplyForm.contractNo = '';
  singleApplyForm.orderNo = undefined;
  singleApplyForm.period = '';
};
const onSubmit = (row: CommissionContractVO) => {
  const no = contractOrOrderNo(row);
  if (!no || no === '—') {
    ElMessage.warning('该合同缺少合同号/订单号，无法发起');
    return;
  }
  if (submittingMap[no]) return;
  singleApplyForm.bizNo = no;
  // 合同号必填、订单号有则同传（老数据无订单号时后台退合同号口径并做多订单防串单校验）
  singleApplyForm.contractNo = row.contractNo || no;
  singleApplyForm.orderNo = row.orderNo || undefined;
  singleApplyForm.period = '';
  singleApplyForm.visible = true;
};
const doSingleApply = async () => {
  const no = singleApplyForm.bizNo;
  if (submittingMap[no]) return;
  submittingMap[no] = true;
  singleApplyForm.submitting = true;
  try {
    const res: any = await commissionApi.createApplication({
      period: singleApplyForm.period,
      contractNo: singleApplyForm.contractNo,
      orderNo: singleApplyForm.orderNo,
    });
    // 人工发起：该合同/订单未结佣新签合并成一张（全额退单净额为 0 时不建单）
    const created: { period?: string; totalAmount?: number }[] = res?.data ?? [];
    if (created.length === 0) {
      ElMessage.info('该合同/订单新签已全额退单（净额为 0），无需结佣');
    } else {
      ElMessage.success('发起成功');
    }
    singleApplyForm.visible = false;
    // 刷新不阻塞弹窗关闭（P0：列表查询数百 ms，用户感知「点了没反应」的主要来源）
    getList();
  } catch { /* 拦截器处理 */ } finally {
    submittingMap[no] = false;
    singleApplyForm.submitting = false;
  }
};

// 合同详情：跨期新签业绩构成（结佣金额口径 = ACTIVE PERF_EXPECT）
// 详情行：新签明细 + 实收正/负/净额（仅实收兜底行 unmatchedReal=true）
type CommissionDetailRow = PerformanceManageRow & {
  receivedPositiveAmount?: number;
  receivedNegativeAmount?: number;
  receivedNetAmount?: number;
  originalReceivedNetAmount?: number | null;
  unmatchedReal?: boolean;
};

const detailLoading = ref(false);
const detailList = ref<CommissionDetailRow[]>([]);
const detailDialog = reactive({
  visible: false,
  contractNo: '',
  orderNo: '',
  bizType: '',
  propertyAddress: '',
  businessDate: '',
  receivedStatus: null as string | null,
  amount: 0 as number | string,
  receivedAmount: 0 as number | string,
  receivedPositiveAmount: 0 as number | string,
  receivedNegativeAmount: 0 as number | string,
  receivedNetAmount: 0 as number | string,
  originalReceivedAmount: null as number | string | null,
  receivedAmountAdjusted: false,
});
const detailActiveRows = computed(() => detailList.value.filter((r) => r.factStatus !== 'VOIDED'));
const detailTotal = computed(() =>
  detailActiveRows.value.reduce((s, r) => s + num(r.amount), 0));
const detailConvertedTotal = computed(() => {
  const rows = detailActiveRows.value;
  if (rows.some((r) => r.convertedAmount == null)) return null;
  return rows.reduce((s, r) => s + num(r.convertedAmount), 0);
});
const detailEmployees = computed(() => new Set(
  detailActiveRows.value.map((r) => r.employeeId || r.employeeCode || '').filter(Boolean),
).size);
const detailReceivedNet = computed(() =>
  detailActiveRows.value.reduce((s, r) => s + num(r.receivedNetAmount), 0));
const detailReceivedMismatch = computed(() =>
  Math.abs(detailReceivedNet.value - num(detailDialog.receivedNetAmount)) > 0.005);

const openDetail = async (row: CommissionContractVO) => {
  const no = contractOrOrderNo(row);
  if (!no || no === '—') {
    ElMessage.warning('该合同缺少合同号/订单号');
    return;
  }
  detailDialog.contractNo = row.contractNo || '';
  detailDialog.orderNo = row.orderNo || '';
  detailDialog.bizType = row.bizType || '';
  detailDialog.propertyAddress = row.propertyAddress || '';
  detailDialog.businessDate = row.businessDate ? String(row.businessDate) : '';
  detailDialog.receivedStatus = row.receivedStatus ?? null;
  detailDialog.amount = row.amount ?? 0;
  detailDialog.receivedAmount = row.receivedAmount ?? 0;
  detailDialog.receivedPositiveAmount = row.receivedPositiveAmount
    ?? (num(row.receivedAmount) > 0 ? num(row.receivedAmount) : 0);
  detailDialog.receivedNegativeAmount = row.receivedNegativeAmount
    ?? (num(row.receivedAmount) < 0 ? num(row.receivedAmount) : 0);
  detailDialog.receivedNetAmount = row.receivedNetAmount ?? num(row.receivedAmount);
  detailDialog.originalReceivedAmount = row.originalReceivedAmount ?? null;
  detailDialog.receivedAmountAdjusted = !!row.receivedAmountAdjusted;
  detailList.value = [];
  detailDialog.visible = true;
  detailLoading.value = true;
  try {
    // period 不传：跨全部期间汇总新签构成，与发起时明细合并口径一致
    // 实收只取「有效」明细（未绑定审批单或审批单已通过），与行上实收口径一致
    const [expectRes, realRes]: [any, any] = await Promise.all([
      performanceApi.listManageContractDetails({
        period: '',
        factType: 'PERF_EXPECT',
        contractNos: no,
      }),
      canViewReceived
        ? performanceApi.listManageContractDetails({
            period: '',
            factType: 'PERF_REAL',
            contractNos: no,
            onlyEffective: true,
          })
        : Promise.resolve({ data: [] }),
    ]);
    // 与行上实收同口径：窗口/补收月过滤后，分别聚合正向、负向实收。
    // 无负向新签行（receivedNetAmount 有值）时正负都取；否则沿用同方向，避免和负向行重复。
    const windowStart = row.receivedWindowStart ?? null;
    const windowEnd = row.receivedWindowEnd ?? null;
    const direction = row.receivedDirection;
    const includeBoth = row.receivedNetAmount != null;
    const excludePeriods = new Set(row.receivedExcludePeriods ?? []);
    const realRows: PerformanceManageRow[] = realRes.data ?? [];
    // 实收金额按 员工ID+角色+期间 聚合；originalAmount 为实收事实链调整前原值。
    // 与新签明细用同一员工键（员工ID优先、工号兜底），避免工号变更/补行导致实收配不上
    const empKey = (r: PerformanceManageRow) =>
      r.employeeId ? `id:${r.employeeId}` : `code:${r.employeeCode ?? ''}`;
    const shareKey = (r: PerformanceManageRow) => `${empKey(r)}|${r.roleType ?? ''}`;
    // 期间+状态参与聚合键：同一员工+角色在多个期间/状态的实收与新签各归各桶，
    // 不再跨期重复挂到每一条明细上，也不会把作废行和有效行合并
    const periodKey = (r: PerformanceManageRow) =>
      `${shareKey(r)}|${r.period ?? ''}|${r.factStatus ?? ''}`;
    const positiveMap = new Map<string, number>();
    const negativeMap = new Map<string, number>();
    const positiveOriginalMap = new Map<string, number>();
    const negativeOriginalMap = new Map<string, number>();
    const realMeta = new Map<string, PerformanceManageRow>();
    for (const r of realRows) {
      if (r.factStatus === 'VOIDED') continue;
      const p = r.period ?? '';
      if (windowStart && p && p < windowStart) continue;
      if (windowEnd && p && p >= windowEnd) continue;
      if (p && excludePeriods.has(p)) continue;
      const amt = num(r.amount);
      if (!includeBoth) {
        if (direction === 'POS' && amt < 0) continue;
        if (direction === 'NEG' && amt > 0) continue;
      }
      const key = periodKey(r);
      if (!realMeta.has(key)) realMeta.set(key, r);
      const orig = num(r.originalAmount ?? r.amount);
      if (amt >= 0) {
        positiveMap.set(key, (positiveMap.get(key) ?? 0) + amt);
        positiveOriginalMap.set(key, (positiveOriginalMap.get(key) ?? 0) + orig);
      } else {
        negativeMap.set(key, (negativeMap.get(key) ?? 0) + amt);
        negativeOriginalMap.set(key, (negativeOriginalMap.get(key) ?? 0) + orig);
      }
    }
    // 正负向拆分行只展示本方向的新签，避免正向行里混入负向划转、负向行里混入正向业绩
    const expectRows = ((expectRes.data ?? []) as CommissionDetailRow[]).filter((r) => {
      if (includeBoth) return true;
      if (direction === 'POS') return num(r.amount) > 0;
      if (direction === 'NEG') return num(r.amount) < 0;
      return true;
    });
    // 同一员工+角色+期间可能有多条费用项事实（如贷款、居间），合并成一行，实收只挂一次，
    // 否则同一个人在 9 月的两行明细会各显示一遍 9 月实收，明细合计翻倍
    const expectAgg = new Map<string, CommissionDetailRow>();
    for (const r of expectRows) {
      const key = periodKey(r);
      const cur = expectAgg.get(key);
      if (!cur) {
        expectAgg.set(key, {
          ...r,
          amount: num(r.amount),
          convertedAmount: r.convertedAmount == null ? null : num(r.convertedAmount),
        });
      } else {
        cur.amount = num(cur.amount) + num(r.amount);
        cur.convertedAmount = cur.convertedAmount == null || r.convertedAmount == null
          ? null
          : num(cur.convertedAmount) + num(r.convertedAmount);
      }
    }
    const detailRows: CommissionDetailRow[] = [];
    for (const [key, r] of expectAgg) {
      const pos = positiveMap.get(key) ?? 0;
      const neg = negativeMap.get(key) ?? 0;
      detailRows.push({
        ...r,
        receivedPositiveAmount: pos,
        receivedNegativeAmount: neg,
        receivedNetAmount: pos + neg,
        originalReceivedNetAmount: (positiveOriginalMap.get(key) ?? 0) + (negativeOriginalMap.get(key) ?? 0),
      });
    }
    // 仅实收、同期间没有对应新签的桶（常见于跨期到账/退款/调减）补兜底行，
    // 保证明细合计与行上净额一致
    for (const [key, meta] of realMeta) {
      if (expectAgg.has(key)) continue;
      const pos = positiveMap.get(key) ?? 0;
      const neg = negativeMap.get(key) ?? 0;
      if (pos === 0 && neg === 0) continue;
      detailRows.push({
        ...meta,
        factType: 'PERF_REAL',
        period: meta.period ?? '',
        businessDate: '',
        amount: 0,
        originalAmount: null,
        convertedAmount: 0,
        settled: false,
        sourceKey: meta.sourceKey ?? '',
        unmatchedReal: true,
        receivedPositiveAmount: pos,
        receivedNegativeAmount: neg,
        receivedNetAmount: pos + neg,
        originalReceivedNetAmount: (positiveOriginalMap.get(key) ?? 0) + (negativeOriginalMap.get(key) ?? 0),
      });
    }
    detailList.value = detailRows;
  } catch { /* 拦截器处理 */ } finally {
    detailLoading.value = false;
  }
};

const formatDateTime = (val?: string | null): string => {
  if (!val) return '—';
  return val.replace('T', ' ').substring(0, 19);
};

onMounted(() => {
  queryParams.deptId = defaultDeptId();
  loadBizTypes();
  getList();
});
</script>

<style lang="scss" scoped>
.commission-apply-page {
  padding: 16px;
}

.page-card {
  border-radius: 12px;
}

.filter-form {
  margin-bottom: 4px;
}

.summary-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 8px 4px 12px;
  flex-wrap: wrap;

  .summary-left {
    display: flex;
    align-items: center;
    gap: 16px;
    flex: 1;
    flex-wrap: wrap;
  }

  .summary-right {
    display: flex;
    align-items: center;
    gap: 16px;
  }

  .summary-text {
    font-size: 13px;
    color: #606266;

    b {
      color: #303133;
      margin: 0 2px;
    }
  }

  .summary-amount {
    font-size: 13px;
    color: #606266;

    b {
      color: #f56c6c;
      font-size: 15px;
      margin-left: 4px;
    }

    .summary-sub {
      color: #909399;
      font-size: 12px;
    }

    .summary-sep {
      color: #dcdfe6;
      margin: 0 6px;
    }
  }
}

.data-table {
  width: 100%;

  .contract-link {
    font-weight: 600;
  }

  .amount {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }
  .amount-red {
    color: #f56c6c;
  }
  .amount-received {
    color: #e6a23c;
  }
  .amount-zero {
    color: #c0c4cc;
    cursor: help;
    border-bottom: 1px dashed #c0c4cc;
  }
  .amount-ink {
    color: #303133;
  }

  /* 实收正向金额下方并列展示净额（存在负向实收时） */
  .received-row {
    line-height: 1.4;
  }
  .received-net-line {
    margin-top: 2px;
    padding-top: 2px;
    border-top: 1px dashed #ebeef5;
    font-size: 12px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .received-net-negative {
    color: #f56c6c;
  }
}

.pager-bar {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

/* 调整「原值 → 调整后值」展示（与业绩查询/实收详情同款） */
.amount-strike {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: #c0c4cc;
  text-decoration: line-through;
}
.amount-arrow {
  margin: 0 4px;
  color: #c0c4cc;
}

.batch-hint {
  font-size: 12px;
  color: #909399;
  line-height: 1.5;
  margin-top: 8px;
}

.batch-mode-switch {
  margin-bottom: 12px;
}

.confirm-text {
  font-size: 13px;
  color: #606266;
  margin: 0 0 8px;

  b {
    color: #303133;
  }
}

.single-contract-no {
  font-weight: 600;
  color: #303133;
}

.single-hint {
  font-size: 12px;
  color: #909399;
  line-height: 1.6;
  padding-left: 92px;
}

.contract-detail-dialog {
  .detail-desc {
    margin-bottom: 12px;
  }

  .detail-summary-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 12px;
    color: #606266;
    margin-bottom: 8px;

    .detail-total b {
      color: #303133;
    }
  }

  .amount-negative {
    color: #13ce66;
  }

  /* 详情弹窗：实收正/负/净额明细 */
  .received-summary {
    line-height: 1.5;
    font-variant-numeric: tabular-nums;
  }
  .received-stack {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
    line-height: 1.4;
  }
  .received-line {
    display: inline-flex;
    align-items: baseline;
    gap: 4px;
  }
  .received-label {
    color: #909399;
    font-size: 12px;
  }
  .received-net {
    padding-top: 2px;
    border-top: 1px dashed #ebeef5;
  }
  .employee-cell {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
  }
  .detail-net-negative {
    color: #f56c6c;
  }
  .detail-warning {
    color: #f56c6c;
    margin-left: 4px;
  }
}

.batch-waiting {
  text-align: center;
  padding: 40px 0;

  .waiting-text {
    font-size: 15px;
    font-weight: 500;
    margin-top: 16px;
  }
  .waiting-sub {
    font-size: 13px;
    color: #909399;
    margin-top: 8px;
  }
}

.batch-result {
  .result-detail {
    margin-top: 8px;
  }

  .result-section {
    margin-bottom: 12px;
  }

  .result-label {
    font-size: 13px;
    font-weight: 600;
    margin-bottom: 4px;

    &.success { color: #67c23a; }
    &.skip { color: #909399; }
    &.fail { color: #f56c6c; }
  }

  .contract-list {
    font-size: 12px;
    color: #606266;
    line-height: 1.6;
    word-break: break-all;
    background: var(--el-fill-color-light);
    border-radius: 4px;
    padding: 8px 10px;
    max-height: 120px;
    overflow-y: auto;
  }
}
</style>
