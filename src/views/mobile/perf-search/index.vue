<template>
  <div class="m-page">
    <div class="m-chips">
      <button
        type="button"
        class="m-chip"
        :class="{ active: dimension === 'SIGN' }"
        @click="changeDimension('SIGN')"
      >
        按新签时间
      </button>
      <button
        type="button"
        class="m-chip"
        :class="{ active: dimension === 'COMMISSION' }"
        @click="changeDimension('COMMISSION')"
      >
        按结佣时间
      </button>
    </div>

    <div class="m-filter">
      <input v-model="period" type="month" @change="onPeriodChange" />
      <button type="button" class="m-filter-clear" @click="clearPeriod">清空</button>
      <button type="button" @click="load">刷新</button>
    </div>

    <div class="m-filter m-filter-extra">
      <select v-model="settled" @change="load">
        <option value="">全部结佣状态</option>
        <option value="true">已结佣</option>
        <option value="false">未结佣</option>
      </select>
      <select v-model="bizType" @change="load">
        <option value="">全部结佣类型</option>
        <option v-for="item in bizTypes" :key="item" :value="item">{{ item }}</option>
      </select>
    </div>

    <div class="m-card">
      <div class="m-card-head">
        <span>汇总</span>
        <span>{{ period || '全部期间' }}</span>
      </div>
      <div class="m-hero">
        <span class="m-hero-num">
          {{ isCommission ? formatMoney(summary?.totalCommissionAmount) : formatMoney(summary?.totalExpectConvertedAmount) }}
        </span>
        <span class="m-hero-unit">{{ isCommission ? '结佣业绩合计（元）' : '计薪业绩合计（元）' }}</span>
      </div>
      <div class="m-grid">
        <div>
          <label>{{ isCommission ? '结佣记录数' : '合同数' }}</label>
          <b>{{ summary?.contractCount ?? 0 }}</b>
        </div>
        <div v-if="isCommission">
          <label>计薪业绩（结佣）</label>
          <b>{{ formatMoney(summary?.totalCommissionConvertedAmount) }}</b>
        </div>
      </div>
      <div class="m-foot">
        {{
          isCommission
            ? '按所选结佣月统计，结佣合计与列表一致；计薪业绩按类型系数折算'
            : '按新签月统计，卡片展示计薪业绩，按类型系数折算'
        }}
      </div>
    </div>

    <div v-if="loading" class="m-tip">加载中…</div>
    <div v-else-if="!rows.length" class="m-empty">{{ period || '全部期间' }} 暂无业绩数据</div>

    <div
      v-for="row in rows"
      :key="`${row.contractNo}-${row.period}`"
      class="m-card m-card-tap"
      @click="openDetail(row)"
    >
      <div class="m-card-head">
        <span>{{ row.contractNo }}</span>
        <span>{{ row.period }}</span>
      </div>

      <div class="m-hero">
        <span class="m-hero-num">{{ formatMoney(isCommission ? row.commissionAmount : row.expectConvertedAmount) }}</span>
        <span class="m-hero-unit">{{ isCommission ? '结佣业绩（元）' : '计薪业绩（元）' }}</span>
      </div>

      <div class="m-info">
        <label>业务类型</label>
        <b>{{ bizTypeText(row.bizType) }}</b>
      </div>

      <div v-if="isCommission" class="m-info">
        <label>结佣人数 / 明细</label>
        <b>{{ row.employeeCount ?? 0 }} 人 · {{ row.detailCount ?? 0 }} 条</b>
      </div>

      <div v-if="row.propertyAddress" class="m-foot">{{ row.propertyAddress }}</div>
      <div v-if="!isCommission" class="m-detail-link">查看经纪人业绩分配 ›</div>
    </div>

    <div v-if="rows.length" class="m-more">
      {{ loadingMore ? '加载中…' : finished ? '没有更多了' : '上滑加载更多' }}
    </div>

    <!-- 经纪人业绩分配明细 -->
    <div v-if="detailVisible" class="m-mask" @click.self="detailVisible = false">
      <div class="m-sheet">
        <div class="m-sheet-head">
          <div>
            <p class="m-sheet-title">经纪人业绩分配</p>
            <p class="m-sheet-sub">{{ detailBizNo }}</p>
          </div>
          <button type="button" class="m-sheet-close" @click="detailVisible = false">×</button>
        </div>

        <div class="m-sheet-body">
          <div v-if="detailLoading" class="m-tip">加载中…</div>
          <div v-else-if="!detailRows.length" class="m-empty">暂无分配明细</div>

          <div v-for="item in detailRows" :key="item.factId" class="m-alloc">
            <div class="m-alloc-head">
              <b>
                {{ item.employeeName || '—' }}
                <span v-if="item.employeeCode" class="m-alloc-code">（{{ item.employeeCode }}）</span>
              </b>
              <span class="m-tag">{{ item.roleType || item.roleName || '—' }}</span>
            </div>
            <div class="m-alloc-dept">{{ item.deptPath || '—' }}</div>
            <div class="m-alloc-grid">
              <div>
                <label>归属月份</label>
                <b>{{ item.period || '—' }}</b>
              </div>
              <div>
                <label>角色占比</label>
                <b>{{ formatRatio(item.shareRatio) }}</b>
              </div>
              <div>
                <label>新签业绩（原始）</label>
                <b>{{ formatMoney(item.expectAmount) }}</b>
              </div>
              <div>
                <label>计薪业绩（折算）</label>
                <b>{{ formatMoney(item.expectConvertedAmount) }}</b>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts" name="MobilePerfSearch">
import { computed, onMounted, ref } from 'vue';
import { performanceApi, type PerformanceFactSearch, type PerformanceSearchDetailRow } from '@/api/panjia/performance';
import { resolveBizNo } from '@/utils/panjiaBiz';
import { useScrollPagedList } from '@/hooks/useScrollPagedList';
import { currentMonth, formatMoney, formatRatio } from '../utils';

const period = ref(currentMonth());
const dimension = ref<'SIGN' | 'COMMISSION'>('SIGN');
const isCommission = computed(() => dimension.value === 'COMMISSION');
const settled = ref('');
const bizType = ref('');
const bizTypes = ref<string[]>([]);

const { rows, loading, loadingMore, finished, summary, reload: load } = useScrollPagedList<PerformanceFactSearch>(
  async (pageNum, pageSize) => {
    const res: any = await performanceApi.searchByContract({
      period: period.value,
      dateType: dimension.value,
      settled: settled.value === '' ? undefined : settled.value === 'true',
      bizType: bizType.value || undefined,
      pageNum,
      pageSize
    });
    return {
      rows: res.data?.rows ?? [],
      total: res.data?.total ?? 0,
      summary: res.data?.summary ?? null
    };
  }
);

const detailVisible = ref(false);
const detailLoading = ref(false);
const detailBizNo = ref('');
const detailRows = ref<PerformanceSearchDetailRow[]>([]);

// 后端 biz_type 存的是中文名称（一手房/房产金融/二手买卖…），直接展示
const bizTypeText = (type?: string) => type || '—';

/** 结佣类型下拉选项（与查询同数据范围，随期间刷新） */
const loadBizTypes = async () => {
  try {
    const res: any = await performanceApi.listSearchBizTypes({ period: period.value });
    bizTypes.value = res.data ?? [];
    if (bizType.value && !bizTypes.value.includes(bizType.value)) {
      bizType.value = '';
    }
  } catch {
    bizTypes.value = [];
  }
};

const onPeriodChange = async () => {
  await loadBizTypes();
  await load();
};

/** 切换时间维度：新签月 / 结佣月 */
const changeDimension = async (type: 'SIGN' | 'COMMISSION') => {
  if (dimension.value === type) return;
  dimension.value = type;
  await loadBizTypes();
  await load();
};

/** 清空期间条件：查全部期间 */
const clearPeriod = async () => {
  period.value = '';
  await loadBizTypes();
  await load();
};

/** 点击合同卡片查看该单号下该月各经纪人的业绩分配（仅新签维度） */
const openDetail = async (row: PerformanceFactSearch) => {
  if (isCommission.value) return;
  const bizNo = resolveBizNo(row.bizType, row.contractNo, row.orderNo);
  if (!bizNo) return;
  detailBizNo.value = bizNo;
  detailRows.value = [];
  detailVisible.value = true;
  detailLoading.value = true;
  try {
    const res: any = await performanceApi.getSearchDetails({ bizNo, period: row.period || undefined });
    detailRows.value = res.data ?? [];
  } finally {
    detailLoading.value = false;
  }
};

onMounted(async () => {
  await loadBizTypes();
  await load();
});
</script>

<style scoped>
.m-filter-extra {
  margin-top: 8px;
}

.m-filter .m-filter-clear {
  color: #606266;
  background: #fff;
  border: 1px solid #dcdfe6;
}

.m-info {
  label {
    display: block;
    font-size: 12px;
    color: #909399;
  }

  b {
    font-size: 16px;
    font-weight: 600;
  }
}

.m-alloc {
  padding: 12px;
  margin-bottom: 10px;
  background: #fff;
  border-radius: 12px;
}

.m-alloc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 15px;
}

.m-alloc-code {
  font-size: 12px;
  font-weight: 400;
  color: #909399;
}

.m-alloc-dept {
  margin-top: 6px;
  font-size: 12px;
  color: #606266;
}

.m-alloc-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
  margin-top: 10px;

  label {
    display: block;
    font-size: 12px;
    color: #909399;
  }

  b {
    font-size: 14px;
    font-weight: 600;
  }
}
</style>
