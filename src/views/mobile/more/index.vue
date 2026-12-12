<template>
  <div class="m-page">
    <router-link v-for="item in items" :key="item.path" :to="item.path" class="m-card m-entry">
      <span>{{ item.label }}</span>
      <span class="m-entry-arrow">›</span>
    </router-link>
  </div>
</template>

<script setup lang="ts" name="MobileMore">
import { computed } from 'vue';
import { checkPermi } from '@/utils/permission';
import { useUserStore } from '@/store/modules/user';
import { canViewTodo } from '../utils';

const userStore = useUserStore();

const canTodo = computed(() => canViewTodo(userStore.roles));
const canReimburse = computed(() => checkPermi(['ledger:reimburse:add']));
const canReferral = computed(() => checkPermi(['ledger:referral:add']));

const items = computed(() => [
  ...(canTodo.value ? [{ path: '/m/todo', label: '我的待办' }] : []),
  { path: '/m/performance', label: '业绩汇总' },
  { path: '/m/perf-manage', label: '新签业绩' },
  ...(canReimburse.value ? [{ path: '/m/reimburse-create', label: '报销申请' }] : []),
  ...(canReferral.value ? [{ path: '/m/referral-create', label: '老客户推荐申请' }] : [])
]);
</script>

<style scoped>
.m-entry {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 15px;
  color: #303133;
  text-decoration: none;
}

.m-entry-arrow {
  font-size: 20px;
  color: #c0c4cc;
}
</style>
