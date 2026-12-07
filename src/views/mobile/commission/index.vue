<template>
  <div class="m-page">
    <!-- 结佣明细同为工资敏感信息，沿用工资查询密码 -->
    <div v-if="stage !== 'ready'" class="m-gate">
      <h3>{{ stage === 'needSet' ? '设置工资查询密码' : '请输入工资查询密码' }}</h3>
      <p>{{ stage === 'needSet' ? '首次查询需先设置密码，用于保护工资隐私' : '结佣明细为敏感信息，请输入查询密码' }}</p>
      <input v-model="password" type="password" inputmode="numeric" maxlength="20" placeholder="请输入密码" @keyup.enter="submitPassword" />
      <p v-if="errorText" style="margin: 8px 0 0; color: #f56c6c">{{ errorText }}</p>
      <button type="button" :disabled="submitting" @click="submitPassword">
        {{ submitting ? '处理中…' : stage === 'needSet' ? '设置并查询' : '验证并查询' }}
      </button>
      <p v-if="stage === 'needVerify'" style="margin: 12px 0 0; font-size: 12px; color: #909399">
        忘记密码？请联系管理员在「员工管理」中重置查询密码
      </p>
    </div>

    <template v-else>
      <div v-if="periodOptions.length" class="m-chips">
        <button
          v-for="item in periodOptions"
          :key="item"
          type="button"
          class="m-chip"
          :class="{ active: item === period }"
          @click="selectPeriod(item)"
        >
          {{ item }}
        </button>
      </div>

      <div v-if="loading" class="m-tip">加载中…</div>
      <div v-else-if="!rows.length" class="m-empty">{{ period || '本期' }} 暂无结佣明细</div>

      <template v-else>
        <div class="m-card">
          <div class="m-card-head">
            <span>结佣明细</span>
            <span>{{ period }}</span>
          </div>
          <div class="m-hero">
            <span class="m-hero-num">{{ formatMoney(totalAmount) }}</span>
            <span class="m-hero-unit">结佣业绩合计（元）</span>
          </div>
          <div class="m-grid">
            <div>
              <label>计薪业绩合计</label>
              <b>{{ formatMoney(totalConverted) }}</b>
            </div>
            <div>
              <label>明细条数</label>
              <b>{{ rows.length }}</b>
            </div>
          </div>
        </div>

        <div v-for="(item, idx) in rows" :key="item.itemId ?? idx" class="m-card">
          <div class="m-card-head">
            <span>{{ bizNo(item) }}</span>
            <span>{{ item.approvedMonth || '—' }}</span>
          </div>

          <div class="m-grid">
            <div>
              <label>结佣业绩</label>
              <b :class="{ neg: Number(item.amount) < 0 }">¥{{ formatMoney(item.amount) }}</b>
            </div>
            <div>
              <label>计薪业绩</label>
              <b :class="{ neg: Number(item.convertedAmount) < 0 }">¥{{ formatMoney(item.convertedAmount) }}</b>
            </div>
            <div>
              <label>类型</label>
              <b>{{ item.bizType || '—' }}</b>
            </div>
            <div>
              <label>所属角色</label>
              <b>{{ item.roleType || '—' }}</b>
            </div>
            <div>
              <label>角色占比</label>
              <b>{{ formatRatio(item.shareRatio) }}</b>
            </div>
            <div>
              <label>签约/认购时间</label>
              <b>{{ formatDate(item.businessDate) || '—' }}</b>
            </div>
          </div>

          <div class="m-foot">{{ item.propertyAddress || '—' }}</div>
        </div>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts" name="MobilePayrollCommission">
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { mySalaryApi, type CommissionTraceItem, type PayrollBatch } from '@/api/panjia/payroll';
import { resolveBizNo } from '@/utils/panjiaBiz';
import { formatMoney, formatRatio, isSalaryVerified, markSalaryVerified } from '../utils';

const route = useRoute();

const stage = ref<'checking' | 'needSet' | 'needVerify' | 'ready'>('checking');
const password = ref('');
const errorText = ref('');
const submitting = ref(false);

const loading = ref(false);
const batches = ref<PayrollBatch[]>([]);
const period = ref('');
const rows = ref<CommissionTraceItem[]>([]);

/** 期间去重（同一期间可能有多个批次） */
const periodOptions = computed(() => [...new Set(batches.value.map((item) => item.period))]);

const totalAmount = computed(() => rows.value.reduce((sum, item) => sum + Number(item.amount || 0), 0));
const totalConverted = computed(() => rows.value.reduce((sum, item) => sum + Number(item.convertedAmount || 0), 0));

const formatDate = (value?: string | null) => (value ? value.replace('T', ' ').substring(0, 19) : '');
const bizNo = (item: CommissionTraceItem) => resolveBizNo(item.bizType, item.contractNo, item.orderNo) || '—';

const initGate = async () => {
  try {
    const res: any = await mySalaryApi.passwordStatus();
    stage.value = res.data?.hasPassword ? 'needVerify' : 'needSet';
  } catch {
    stage.value = 'needVerify';
    errorText.value = '密码状态检测失败，请重试';
  }
};

const submitPassword = async () => {
  if (!password.value) {
    errorText.value = '请输入密码';
    return;
  }
  submitting.value = true;
  errorText.value = '';
  try {
    if (stage.value === 'needSet') {
      await mySalaryApi.setPassword(password.value);
    }
    await mySalaryApi.verifyPassword(password.value);
    stage.value = 'ready';
    markSalaryVerified();
    await loadPeriods();
  } catch (e: any) {
    errorText.value = e?.message || '密码验证失败';
  } finally {
    submitting.value = false;
  }
};

const loadPeriods = async () => {
  try {
    const res: any = await mySalaryApi.listBatches();
    batches.value = res.data ?? [];
  } catch {
    batches.value = [];
  }
  const fromQuery = typeof route.query.period === 'string' ? route.query.period : '';
  period.value = fromQuery || periodOptions.value[0] || '';
  await loadTrace();
};

const loadTrace = async () => {
  if (!period.value) {
    rows.value = [];
    return;
  }
  loading.value = true;
  try {
    const res: any = await mySalaryApi.myCommissionTrace(period.value);
    rows.value = res.data ?? [];
  } catch {
    rows.value = [];
  } finally {
    loading.value = false;
  }
};

const selectPeriod = (value: string) => {
  if (value === period.value) return;
  period.value = value;
  loadTrace();
};

onMounted(async () => {
  // 从工资查询进入且已完成密码验证时不再重复输入
  if (isSalaryVerified()) {
    stage.value = 'ready';
    await loadPeriods();
  } else {
    await initGate();
  }
});
</script>

<style lang="scss" scoped>
.neg {
  color: #f56c6c;
}
</style>
