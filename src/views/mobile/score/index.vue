<template>
  <div class="m-page">
    <div v-if="canFilterDept" class="m-filter">
      <select v-model="deptId" @change="onDeptChange">
        <option value="">全部门店</option>
        <option v-for="item in deptOptions" :key="item.id" :value="item.id">{{ item.name }}</option>
      </select>
    </div>

    <!-- 店长/总监/超管：按员工筛选 -->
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

    <div class="m-filter">
      <select v-model="month" @change="load">
        <option v-for="opt in monthOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
      </select>
      <button type="button" @click="load">刷新</button>
    </div>

    <div v-if="loading" class="m-tip">加载中…</div>
    <div v-else-if="!rows.length" class="m-empty">{{ month }} 暂无积分数据</div>

    <div v-for="row in rows" :key="row.id" class="m-card m-card-tap" @click="openDetail(row)">
      <div class="m-card-head">
        <span>{{ row.employeeName || '—' }} · {{ row.deptName || '—' }}</span>
        <span>{{ row.scoreMonth }}</span>
      </div>
      <div class="m-hero">
        <span class="m-hero-num">{{ row.totalPoints ?? '—' }}</span>
        <span class="m-hero-unit">总积分</span>
      </div>
      <div class="m-grid">
        <div>
          <label>平均积分</label>
          <b>{{ row.avgPoints ?? '—' }}</b>
        </div>
        <div>
          <label>绩效等级</label>
          <b>{{ row.grade || '—' }}</b>
        </div>
        <div>
          <label>出勤天数</label>
          <b>{{ row.attendDays ?? '—' }}</b>
        </div>
        <div>
          <label>晚提交</label>
          <b>{{ row.lateSubmitCount ?? 0 }} 次</b>
        </div>
      </div>
      <div class="m-foot">
        积分扣款 ¥{{ formatMoney(row.pointsFee) }}
        <span v-if="row.locked" class="m-tag" style="margin-left: 8px">期间已锁定</span>
      </div>
      <div class="m-detail-link">查看每日积分明细 ›</div>
    </div>

    <div v-if="rows.length" class="m-more">
      {{ loadingMore ? '加载中…' : finished ? '没有更多了' : '上滑加载更多' }}
    </div>

    <!-- 每日积分明细 -->
    <div v-if="detailVisible" class="m-mask" @click.self="detailVisible = false">
      <div class="m-sheet">
        <div class="m-sheet-head">
          <div>
            <p class="m-sheet-title">每日积分明细</p>
            <p class="m-sheet-sub">{{ detailMonth }}</p>
          </div>
          <button type="button" class="m-sheet-close" @click="detailVisible = false">×</button>
        </div>
        <div class="m-sheet-body">
          <div v-if="detailLoading" class="m-tip">加载中…</div>
          <div v-else-if="!details.length" class="m-empty">暂无每日明细</div>
          <div v-for="item in details" :key="item.id" class="m-list-row">
            <div class="m-list-main">
              <b>{{ item.pointDate }}</b>
              <span v-if="item.isLateSubmit" class="m-tag" style="margin-left: 6px">晚提交</span>
              <span v-if="item.isValid === false" class="m-tag m-tag-red" style="margin-left: 6px">无效</span>
            </div>
            <div class="m-list-value">{{ item.score ?? 0 }} 分</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts" name="MobileScore">
import { computed, onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { scoreApi } from '@/api/panjia/score';
import { performanceApi, type PerformanceEmployeeOption } from '@/api/panjia/performance';
import type { DeptNode, ScoreDetail, ScoreRecord } from '@/api/panjia/types';
import { useScrollPagedList } from '@/hooks/useScrollPagedList';
import { useDeptScope } from '@/hooks/useDeptScope';
import { useUserStore } from '@/store/modules/user';
import { checkPermi } from '@/utils/permission';
import { currentMonth, formatMoney, recentMonthOptions, recentMonthRange } from '../utils';

const userStore = useUserStore();
/** 经纪人由后端强制本人数据，不展示筛选条件 */
const isAgent = computed(() => userStore.roles.includes('agent'));
/** 店长/总监/超管：可按员工筛选（员工搜索依赖业绩查询权限） */
const canFilterEmployee = computed(() => !isAgent.value && checkPermi(['perf:fact:list']));

const deptId = ref('');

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
  walk(deptTreeData.value ?? [], 0);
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
  await load();
};

const clearEmployee = async () => {
  selectedEmployee.value = null;
  employeeKeyword.value = '';
  employeeOptions.value = [];
  employeeSearched.value = false;
  await load();
};

/** 切换门店：清空员工筛选，避免跨店组合 */
const onDeptChange = async () => {
  selectedEmployee.value = null;
  employeeKeyword.value = '';
  employeeOptions.value = [];
  employeeSearched.value = false;
  await load();
};

const month = ref(currentMonth());
/** 钉钉移动端仅允许查看近 2 个月的数据 */
const [minMonth, maxMonth] = recentMonthRange(2);
const monthOptions = recentMonthOptions(2);

const detailVisible = ref(false);
const detailLoading = ref(false);
const detailMonth = ref('');
const details = ref<ScoreDetail[]>([]);

const { rows, loading, loadingMore, finished, reload } = useScrollPagedList<ScoreRecord>(
  async (pageNum, pageSize) => {
    // 后端按日期解析（yyyy-MM-dd），月份统一转成当月 1 号
    const monthDate = `${month.value}-01`;
    const res: any = await scoreApi.myList({
      monthStart: monthDate,
      monthEnd: monthDate,
      deptId: deptId.value || undefined,
      employeeId: selectedEmployee.value ? String(selectedEmployee.value.employeeId) : undefined,
      pageNum,
      pageSize
    });
    return { rows: res.data?.rows ?? [], total: res.data?.total ?? 0 };
  }
);

const load = async () => {
  if (!month.value) return;
  if (month.value < minMonth || month.value > maxMonth) {
    month.value = month.value < minMonth ? minMonth : maxMonth;
    ElMessage.warning('仅可查看近 2 个月的积分数据');
  }
  await reload();
};

/** 点击卡片加载该月每日积分明细（接口按 yyyy-MM） */
const openDetail = async (row: ScoreRecord) => {
  const targetMonth = row.scoreMonth ? String(row.scoreMonth).slice(0, 7) : month.value;
  if (!targetMonth) return;
  detailMonth.value = targetMonth;
  details.value = [];
  detailVisible.value = true;
  detailLoading.value = true;
  try {
    const res: any = await scoreApi.myDetails(
      targetMonth,
      deptId.value || undefined,
      row.employeeId ? String(row.employeeId) : undefined
    );
    details.value = res.data ?? [];
  } finally {
    detailLoading.value = false;
  }
};

onMounted(async () => {
  if (!isAgent.value) {
    await loadDeptTree();
  }
  await load();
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

.m-emp-selected {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  font-size: 14px;
  color: #303133;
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
