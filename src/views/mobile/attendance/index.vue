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
    <div v-else-if="!rows.length" class="m-empty">{{ month }} 暂无考勤数据</div>

    <div v-for="row in rows" :key="row.id" class="m-card">
      <div class="m-card-head">
        <span>{{ row.employeeName || '—' }} · {{ row.deptName || '—' }}</span>
        <span>{{ row.attendMonth }}</span>
      </div>

      <div class="m-hero">
        <span class="m-hero-num">{{ formatDays(row.attendDays) }}</span>
        <span class="m-hero-unit">出勤天数</span>
      </div>

      <div class="m-grid">
        <div>
          <label>休息</label>
          <b>{{ formatDays(row.restDays) }}</b>
        </div>
        <div>
          <label>迟到</label>
          <b>{{ Number(row.lateCount ?? 0) }}</b>
        </div>
        <div>
          <label>缺卡</label>
          <b>{{ Number(row.missingCardCount ?? 0) }}</b>
        </div>
        <div>
          <label>请假</label>
          <b>{{ formatDays(leaveTotal(row)) }}</b>
        </div>
      </div>

      <!-- 考勤明细：按出勤 / 异常 / 请假分组，只显示有数据的项 -->
      <div class="m-detail-head" @click="toggleDetail(row)">
        <span>考勤明细</span>
        <span class="m-detail-toggle">{{ detailOpen(row) ? '收起' : '展开' }}</span>
      </div>

      <div v-if="detailOpen(row)" class="m-detail">
        <div v-for="group in detailGroups(row)" :key="group.title" class="m-detail-group">
          <div class="m-detail-title">{{ group.title }}</div>
          <div v-for="item in group.items" :key="item.label" class="m-detail-row">
            <span>{{ item.label }}</span>
            <b>{{ item.text }}</b>
          </div>
        </div>
        <div v-if="row.remark" class="m-foot">备注：{{ row.remark }}</div>
      </div>

      <div class="m-actions">
        <span class="m-detail-link" @click="openDetail(row)">查看每日考勤明细 ›</span>
        <button type="button" class="m-btn" @click.stop="openApply(row)">申请修改</button>
      </div>
    </div>

    <div v-if="rows.length" class="m-more">
      {{ loadingMore ? '加载中…' : finished ? '没有更多了' : '上滑加载更多' }}
    </div>

    <!-- 每日考勤明细 -->
    <div v-if="detailVisible" class="m-mask" @click.self="detailVisible = false">
      <div class="m-sheet">
        <div class="m-sheet-head">
          <div>
            <p class="m-sheet-title">每日考勤明细</p>
            <p class="m-sheet-sub">{{ detailMonth }}</p>
          </div>
          <button type="button" class="m-sheet-close" @click="detailVisible = false">×</button>
        </div>
        <div class="m-sheet-body">
          <div v-if="detailLoading" class="m-tip">加载中…</div>
          <div v-else-if="!details.length" class="m-empty">暂无每日明细</div>
          <div v-for="item in details" :key="item.id" class="m-list-row">
            <div class="m-list-main">
              <b>{{ item.attendDate }}</b>
            </div>
            <div class="m-list-value">{{ item.status || '—' }}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 申请考勤修改 -->
    <div v-if="applyVisible" class="m-mask" @click.self="applyVisible = false">
      <div class="m-sheet">
        <div class="m-sheet-head">
          <div>
            <p class="m-sheet-title">申请考勤修改</p>
            <p class="m-sheet-sub">{{ applyMonth }} · 只需填写要修改的项，不填表示不修改</p>
          </div>
          <button type="button" class="m-sheet-close" @click="applyVisible = false">×</button>
        </div>
        <div class="m-sheet-body">
          <div v-for="item in applyFields" :key="item.field" class="m-field">
            <label>
              {{ item.fieldName }}
              <span class="m-field-old">原值 {{ item.oldValue === '' ? '—' : item.oldValue }}</span>
            </label>
            <input
              v-if="item.kind === 'text'"
              v-model="item.newValue"
              type="text"
              maxlength="512"
              placeholder="不修改"
            />
            <input
              v-else
              v-model="item.newValue"
              type="number"
              inputmode="decimal"
              :step="item.kind === 'int' ? 1 : 0.01"
              min="0"
              placeholder="不修改"
            />
          </div>

          <div class="m-field">
            <label>修改说明</label>
            <textarea v-model="applyReason" rows="3" maxlength="500" placeholder="请说明修改原因" />
          </div>

          <div class="m-field">
            <label>截图凭证（至少 1 张）</label>
            <ImageUpload v-model="applyOssIds" :limit="5" :file-size="10" />
          </div>

          <div v-if="applyError" class="m-error">{{ applyError }}</div>

          <div class="m-sheet-actions">
            <button type="button" class="m-btn m-btn-plain" @click="applyVisible = false">取消</button>
            <button type="button" class="m-btn" :disabled="applySubmitting" @click="submitApply">
              {{ applySubmitting ? '提交中…' : '提交申请' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts" name="MobileAttendance">
import { computed, onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { attendanceApi } from '@/api/panjia/attendance';
import { performanceApi, type PerformanceEmployeeOption } from '@/api/panjia/performance';
import type { AttendanceDetail, AttendanceRecord, DeptNode } from '@/api/panjia/types';
import { useScrollPagedList } from '@/hooks/useScrollPagedList';
import { useDeptScope } from '@/hooks/useDeptScope';
import { useUserStore } from '@/store/modules/user';
import { checkPermi } from '@/utils/permission';
import { currentMonth, formatDays, recentMonthOptions, recentMonthRange } from '../utils';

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

/** 可修改字段（与 PC 考勤修改申请、后端白名单一致） */
const FIELD_DEFS = [
  { field: 'attendDays', fieldName: '出勤(天)', kind: 'decimal' },
  { field: 'restDays', fieldName: '休息(天)', kind: 'decimal' },
  { field: 'lateCount', fieldName: '迟到次数', kind: 'int' },
  { field: 'lateMinutes', fieldName: '迟到(分)', kind: 'int' },
  { field: 'missingCardCount', fieldName: '缺卡次数', kind: 'int' },
  { field: 'absentDays', fieldName: '旷工(天)', kind: 'decimal' },
  { field: 'personalLeaveDays', fieldName: '事假(天)', kind: 'decimal' },
  { field: 'sickClinicDays', fieldName: '病假诊所(天)', kind: 'decimal' },
  { field: 'sickHospitalDays', fieldName: '病假二甲(天)', kind: 'decimal' },
  { field: 'remark', fieldName: '备注', kind: 'text' }
] as const;

interface ApplyFieldRow {
  field: string;
  fieldName: string;
  kind: string;
  oldValue: string;
  newValue: string;
}

const month = ref(currentMonth());
/** 钉钉移动端仅允许查看近 2 个月的数据 */
const [minMonth, maxMonth] = recentMonthRange(2);
const monthOptions = recentMonthOptions(2);

const { rows, loading, loadingMore, finished, reload } = useScrollPagedList<AttendanceRecord>(
  async (pageNum, pageSize) => {
    // 后端按日期解析（yyyy-MM-dd），月份统一转成当月 1 号
    const monthDate = `${month.value}-01`;
    const res: any = await attendanceApi.myList({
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

/** 每张卡片的明细展开状态，默认展开 */
const expanded = ref<Record<string, boolean>>({});
const detailOpen = (row: AttendanceRecord) => expanded.value[row.id] !== false;
const toggleDetail = (row: AttendanceRecord) => {
  expanded.value = { ...expanded.value, [row.id]: !detailOpen(row) };
};

const num = (value?: number | null) => Number(value ?? 0);

/** 请假合计：事假 + 病假（诊所）+ 病假（二甲） */
const leaveTotal = (row: AttendanceRecord) =>
  num(row.personalLeaveDays) + num(row.sickClinicDays) + num(row.sickHospitalDays);

interface DetailItem {
  label: string;
  text: string;
}

/** 考勤明细分组：出勤固定展示，异常/请假仅展示有数据的项，避免满屏 0 */
const detailGroups = (row: AttendanceRecord) => {
  const groups: { title: string; items: DetailItem[] }[] = [
    {
      title: '出勤',
      items: [
        { label: '出勤天数', text: `${formatDays(row.attendDays)} 天` },
        { label: '休息天数', text: `${formatDays(row.restDays)} 天` }
      ]
    }
  ];

  const abnormal: DetailItem[] = [];
  if (num(row.lateCount) > 0) abnormal.push({ label: '迟到次数', text: `${num(row.lateCount)} 次` });
  if (num(row.lateMinutes) > 0) abnormal.push({ label: '迟到时长', text: `${num(row.lateMinutes)} 分钟` });
  if (num(row.missingCardCount) > 0) abnormal.push({ label: '缺卡次数', text: `${num(row.missingCardCount)} 次` });
  if (num(row.absentDays) > 0) abnormal.push({ label: '旷工', text: `${formatDays(row.absentDays)} 天` });
  if (abnormal.length) groups.push({ title: '异常', items: abnormal });

  const leave: DetailItem[] = [];
  if (num(row.personalLeaveDays) > 0) leave.push({ label: '事假', text: `${formatDays(row.personalLeaveDays)} 天` });
  if (num(row.sickClinicDays) > 0) leave.push({ label: '病假（诊所）', text: `${formatDays(row.sickClinicDays)} 天` });
  if (num(row.sickHospitalDays) > 0) leave.push({ label: '病假（二甲）', text: `${formatDays(row.sickHospitalDays)} 天` });
  if (leave.length) groups.push({ title: '请假', items: leave });

  return groups;
};

const detailVisible = ref(false);
const detailLoading = ref(false);
const detailMonth = ref('');
const details = ref<AttendanceDetail[]>([]);

const applyVisible = ref(false);
const applyMonth = ref('');
const applyFields = ref<ApplyFieldRow[]>([]);
const applyReason = ref('');
const applyOssIds = ref('');
const applyError = ref('');
const applySubmitting = ref(false);

const load = async () => {
  if (!month.value) return;
  if (month.value < minMonth || month.value > maxMonth) {
    month.value = month.value < minMonth ? minMonth : maxMonth;
    ElMessage.warning('仅可查看近 2 个月的考勤数据');
  }
  await reload();
};

/** 点击卡片加载该月每日考勤明细（接口按 yyyy-MM） */
const openDetail = async (row: AttendanceRecord) => {
  const targetMonth = row.attendMonth ? String(row.attendMonth).slice(0, 7) : month.value;
  if (!targetMonth) return;
  detailMonth.value = targetMonth;
  details.value = [];
  detailVisible.value = true;
  detailLoading.value = true;
  try {
    const res: any = await attendanceApi.myDetails(
      targetMonth,
      row.employeeId ? String(row.employeeId) : undefined
    );
    details.value = res.data ?? [];
  } finally {
    detailLoading.value = false;
  }
};

const openApply = (row: AttendanceRecord) => {
  applyMonth.value = row.attendMonth || `${month.value}-01`;
  applyError.value = '';
  applyReason.value = '';
  applyOssIds.value = '';
  applyFields.value = FIELD_DEFS.map((def) => {
    const raw = (row as unknown as Record<string, unknown>)[def.field];
    return {
      field: def.field,
      fieldName: def.fieldName,
      kind: def.kind,
      oldValue: raw === null || raw === undefined ? '' : String(raw),
      newValue: ''
    };
  });
  applyVisible.value = true;
};

const submitApply = async () => {
  const changes = applyFields.value
    .filter((item) => String(item.newValue ?? '').trim() !== '')
    .map((item) => ({ field: item.field, newValue: String(item.newValue).trim() }));
  if (!changes.length) {
    applyError.value = '请至少填写一项要修改的新值';
    return;
  }
  if (!applyReason.value.trim()) {
    applyError.value = '请填写修改说明';
    return;
  }
  if (!applyOssIds.value) {
    applyError.value = '请至少上传 1 张截图凭证';
    return;
  }
  applyError.value = '';
  applySubmitting.value = true;
  try {
    await attendanceApi.rectifySubmit({
      attendMonth: applyMonth.value,
      changes,
      reason: applyReason.value.trim(),
      ossIds: applyOssIds.value
    });
    applyVisible.value = false;
    ElMessage.success('提交成功，请等待人事审批');
  } catch (e: any) {
    applyError.value = e?.message || '提交失败，请稍后重试';
  } finally {
    applySubmitting.value = false;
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

<style scoped>
.m-detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 0 6px;
  margin-top: 12px;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
  border-top: 1px solid #f0f2f5;
}

.m-detail-toggle {
  font-size: 13px;
  font-weight: 400;
  color: #909399;
}

.m-detail-group {
  padding-top: 8px;
}

.m-detail-title {
  padding: 4px 0;
  font-size: 13px;
  color: #909399;
}

.m-detail-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 0;
  font-size: 14px;
  color: #606266;

  b {
    font-weight: 600;
    color: #303133;
  }
}

.m-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 10px;
}

.m-actions .m-detail-link {
  margin-top: 0;
}

.m-field {
  margin-bottom: 12px;

  label {
    display: flex;
    justify-content: space-between;
    margin-bottom: 6px;
    font-size: 13px;
    color: #606266;
  }

  input,
  textarea {
    width: 100%;
    padding: 10px 12px;
    font-size: 15px;
    background: #fff;
    border: 1px solid #dcdfe6;
    border-radius: 8px;
    box-sizing: border-box;
    outline: none;
  }
}

.m-field-old {
  font-size: 12px;
  color: #909399;
}

.m-error {
  margin-bottom: 10px;
  font-size: 13px;
  color: #f56c6c;
}

.m-sheet-actions {
  display: flex;
  gap: 10px;
  padding: 4px 0 calc(10px + env(safe-area-inset-bottom));
}

.m-sheet-actions .m-btn {
  flex: 1;
  height: 42px;
  font-size: 15px;
  color: #fff;
  background: #1f6feb;
  border: 0;
  border-radius: 8px;

  &:disabled {
    opacity: 0.6;
  }
}

.m-sheet-actions .m-btn-plain {
  color: #606266;
  background: #fff;
  border: 1px solid #dcdfe6;
}
</style>
