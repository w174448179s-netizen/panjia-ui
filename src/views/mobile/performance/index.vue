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

    <div v-for="row in rows" :key="`${row.period}-${row.employeeId}`" class="m-card">
      <div class="m-card-head">
        <span>{{ row.employeeName || '—' }} · {{ row.deptName || '—' }}</span>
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
import { onMounted, ref } from 'vue';
import { performanceApi, type PerformanceSummaryRow } from '@/api/panjia/performance';
import { useScrollPagedList } from '@/hooks/useScrollPagedList';
import { formatMoney } from '../utils';

const now = new Date();
const year = ref(String(now.getFullYear()));
const years = [0, 1, 2, 3].map((offset) => String(now.getFullYear() - offset));
const quarter = ref('');
const total = ref<{ totalAmount?: number; contractCount?: number; employeeCount?: number } | null>(null);

const { rows, loading, loadingMore, finished, reload: load } = useScrollPagedList<PerformanceSummaryRow>(
  async (pageNum, pageSize) => {
    // 明细卡片固定按月展示；选了季度则由 quarter 限定该季度的月份
    const res: any = await performanceApi.listSummary({
      periodType: 'MONTH',
      year: year.value,
      quarter: quarter.value ? Number(quarter.value) : undefined,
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
      year: year.value,
      quarter: quarter.value ? Number(quarter.value) : undefined
    });
    total.value = res.data ?? null;
  } catch {
    total.value = null;
  }
};

const refresh = async () => {
  await Promise.all([load(), loadTotals()]);
};

onMounted(refresh);
</script>
