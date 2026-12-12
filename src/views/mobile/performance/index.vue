<template>
  <div class="m-page">
    <div class="m-filter">
      <select v-model="year" @change="refresh">
        <option v-for="y in years" :key="y" :value="y">{{ y }} 年</option>
      </select>
      <select v-model="quarter" @change="refresh">
        <option value="">全年</option>
        <option value="1">第一季度</option>
        <option value="2">第二季度</option>
        <option value="3">第三季度</option>
        <option value="4">第四季度</option>
      </select>
      <button type="button" @click="refresh">刷新</button>
    </div>

    <!-- 总监/超管：按门店筛选 -->
    <div v-if="canFilterDept" class="m-filter">
      <select v-model="deptId" @change="onDeptChange">
        <option value="">全部门店</option>
        <option v-for="item in deptOptions" :key="item.id" :value="item.id">{{ item.name }}</option>
      </select>
    </div>

    <!-- 店长/总监：按员工筛选个人每月业绩 -->
    <div v-if="canFilterEmployee" class="m-emp-filter">
      <div v-if="selectedEmployee" class="m-emp-selected">
        <span>员工：{{ employeeLabel(selectedEmployee) }}</span>
        <button type="button" class="m-filter-clear" @click="clearEmployee">清除</button>
      </div>
      <template v-else>
        <input
          v-model="employeeKeyword"
          type="search"
          placeholder="输入姓名/工号筛选员工"
          @input="onEmployeeKeywordInput"
        />
        <div v-if="employeeSearching" class="m-tip">搜索中…</div>
        <div v-else-if="employeeSearched && !employeeOptions.length" class="m-tip">无匹配员工</div>
        <div v-else-if="employeeOptions.length" class="m-emp-options">
          <button
            v-for="item in employeeOptions"
            :key="item.employeeId"
            type="button"
            class="m-emp-option"
            @click="selectEmployee(item)"
          >
            <span>{{ employeeLabel(item) }}</span>
            <span v-if="item.deptName" class="m-emp-dept">{{ item.deptName }}</span>
          </button>
        </div>
      </template>
    </div>

    <div class="m-card">
      <div class="m-card-head">
        <span>汇总业绩</span>
        <span>{{ year }} 年 · {{ quarter ? `第${quarter}季度` : '全年' }}</span>
      </div>
      <div class="m-hero">
        <span class="m-hero-num">{{ formatMoney(total?.totalAmount) }}</span>
        <span class="m-hero-unit">新签业绩合计（元）</span>
      </div>
      <div class="m-grid">
        <div>
          <label>合同数</label>
          <b>{{ total?.contractCount ?? 0 }}</b>
        </div>
        <div>
          <label>涉及员工</label>
          <b>{{ total?.employeeCount ?? 0 }}</b>
        </div>
      </div>
    </div>

    <div v-if="loading" class="m-tip">加载中…</div>
    <div v-else-if="!rows.length" class="m-empty">{{ year }} 年暂无业绩数据</div>

    <div v-for="row in rows" :key="`${row.period}-${row.employeeId ?? row.deptId}`" class="m-card">
      <div class="m-card-head">
        <span v-if="row.employeeId">{{ row.employeeName || '—' }} · {{ row.deptName || '—' }}</span>
        <span v-else>门店 · {{ row.deptName || '—' }}</span>
        <span>{{ row.period }}</span>
      </div>

      <div class="m-hero">
        <span class="m-hero-num">{{ formatMoney(row.totalAmount) }}</span>
        <span class="m-hero-unit">新签业绩（元）</span>
      </div>

      <div class="m-foot">合同数 {{ row.contractCount ?? 0 }} 份</div>
    </div>

    <div v-if="rows.length" class="m-more">
      {{ loadingMore ? '加载中…' : finished ? '没有更多了' : '上滑加载更多' }}
    </div>
  </div>
</template>

<script setup lang="ts" name="MobilePerformance">
import { computed, onMounted, ref } from 'vue';
import {
  performanceApi,
  type PerformanceEmployeeOption,
  type PerformanceSummaryRow
} from '@/api/panjia/performance';
import type { DeptNode } from '@/api/panjia/types';
import { useDeptScope } from '@/hooks/useDeptScope';
import { useScrollPagedList } from '@/hooks/useScrollPagedList';
import { useUserStore } from '@/store/modules/user';
import { formatMoney } from '../utils';

const userStore = useUserStore();
/** 经纪人由后端强制本人数据，不展示筛选条件 */
const isAgent = computed(() => userStore.roles.includes('agent'));
/** 店长/总监等非经纪人：可按员工筛选个人每月业绩 */
const canFilterEmployee = computed(() => !isAgent.value);

const now = new Date();
const year = ref(String(now.getFullYear()));
const years = [0, 1, 2, 3].map((offset) => String(now.getFullYear() - offset));
const quarter = ref('');
const deptId = ref('');
const total = ref<{ totalAmount?: number; contractCount?: number; employeeCount?: number } | null>(null);

// ==================== 门店筛选（数据权限内部门树） ====================
const { deptTreeData, deptLocked, selfOnly, loadDeptTree } = useDeptScope();

/** 部门树下拉（扁平化，按层级缩进） */
const deptOptions = computed(() => {
  const list: { id: string; name: string }[] = [];
  const walk = (nodes: DeptNode[], depth: number) => {
    for (const node of nodes) {
      list.push({
        id: String(node.deptId),
        name: `${depth ? `${'—'.repeat(depth)} ` : ''}${node.deptName}`
      });
      if (node.children?.length) walk(node.children, depth + 1);
    }
  };
  walk(deptTreeData.value, 0);
  return list;
});

/** 当前菜单数据权限覆盖多个门店时可按门店筛选（与 PC 门店下拉口径一致） */
const canFilterDept = computed(
  () => !selfOnly.value && !deptLocked.value && deptOptions.value.length > 1
);

// ==================== 员工筛选（远程搜索） ====================
const employeeKeyword = ref('');
const employeeOptions = ref<PerformanceEmployeeOption[]>([]);
const employeeSearching = ref(false);
const employeeSearched = ref(false);
const selectedEmployee = ref<PerformanceEmployeeOption | null>(null);
let searchTimer: ReturnType<typeof setTimeout> | undefined;

const employeeLabel = (emp: PerformanceEmployeeOption) =>
  `${emp.employeeName}${emp.employeeCode ? `（${emp.employeeCode}）` : ''}`;

const searchEmployees = async (keyword: string) => {
  employeeSearching.value = true;
  try {
    const res: any = await performanceApi.searchEmployeeOptions({
      keyword,
      deptId: deptId.value || undefined
    });
    if (keyword === employeeKeyword.value.trim()) {
      employeeOptions.value = res.data ?? [];
      employeeSearched.value = true;
    }
  } catch {
    if (keyword === employeeKeyword.value.trim()) {
      employeeOptions.value = [];
      employeeSearched.value = true;
    }
  } finally {
    employeeSearching.value = false;
  }
};

const onEmployeeKeywordInput = () => {
  const keyword = employeeKeyword.value.trim();
  if (searchTimer) clearTimeout(searchTimer);
  employeeSearched.value = false;
  if (!keyword) {
    employeeOptions.value = [];
    return;
  }
  searchTimer = setTimeout(() => void searchEmployees(keyword), 300);
};

const selectEmployee = async (emp: PerformanceEmployeeOption) => {
  selectedEmployee.value = emp;
  employeeKeyword.value = '';
  employeeOptions.value = [];
  employeeSearched.value = false;
  await refresh();
};

const clearEmployee = async () => {
  selectedEmployee.value = null;
  employeeKeyword.value = '';
  employeeOptions.value = [];
  employeeSearched.value = false;
  await refresh();
};

/** 切换门店：清空员工筛选（员工选项按门店过滤，避免跨店不一致） */
const onDeptChange = async () => {
  selectedEmployee.value = null;
  employeeKeyword.value = '';
  employeeOptions.value = [];
  employeeSearched.value = false;
  await refresh();
};

/** 列表与汇总合计共用的筛选条件 */
const filterParams = () => ({
  year: year.value,
  quarter: quarter.value ? Number(quarter.value) : undefined,
  deptId: deptId.value || undefined,
  employeeId: selectedEmployee.value ? String(selectedEmployee.value.employeeId) : undefined,
  // 总监/超管未筛选员工时按门店汇总（不展示个人）；筛选员工后切换为个人维度
  summaryDimension: canFilterDept.value && !selectedEmployee.value ? 'DEPT' : 'EMPLOYEE'
});

const { rows, loading, loadingMore, finished, reload: load } = useScrollPagedList<PerformanceSummaryRow>(
  async (pageNum, pageSize) => {
    // 明细卡片固定按月展示；选了季度则由 quarter 限定该季度的月份
    const res: any = await performanceApi.listSummary({
      periodType: 'MONTH',
      ...filterParams(),
      pageNum,
      pageSize
    });
    return { rows: res.data?.rows ?? [], total: res.data?.total ?? 0 };
  }
);

/** 汇总业绩：与列表同权限、同筛选条件的全量合计 */
const loadTotals = async () => {
  try {
    const res: any = await performanceApi.summaryTotals({
      periodType: quarter.value ? 'QUARTER' : 'YEAR',
      ...filterParams()
    });
    total.value = res.data ?? null;
  } catch {
    total.value = null;
  }
};

const refresh = async () => {
  await Promise.all([load(), loadTotals()]);
};

onMounted(async () => {
  if (!isAgent.value) {
    await loadDeptTree();
  }
  await refresh();
});
</script>

<style scoped>
.m-emp-filter {
  padding: 10px 12px;
  background: #fff;
  border-radius: 10px;

  input {
    width: 100%;
    height: 34px;
    padding: 0 8px;
    font-size: 14px;
    color: #303133;
    background: #f5f7fa;
    border: 1px solid #e4e7ed;
    border-radius: 8px;
    box-sizing: border-box;
    outline: none;
  }
}

.m-filter-clear {
  height: 28px;
  padding: 0 12px;
  font-size: 13px;
  color: #606266;
  background: #fff;
  border: 1px solid #dcdfe6;
  border-radius: 14px;
}

.m-emp-selected {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  font-size: 14px;
  color: #303133;
}

.m-emp-options {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}

.m-emp-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 9px 10px;
  font-size: 14px;
  color: #303133;
  text-align: left;
  background: #f5f7fa;
  border: 1px solid #e4e7ed;
  border-radius: 8px;
}

.m-emp-dept {
  font-size: 12px;
  color: #909399;
}
</style>
