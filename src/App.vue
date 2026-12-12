<template>
  <el-config-provider :locale="appStore.locale" :size="appStore.size">
    <router-view />
    <SecondPassword />
  </el-config-provider>
</template>

<script setup lang="ts">
import { useAppStore } from '@/store/modules/app';
import { useSettingsStore } from '@/store/modules/settings';
import { handleThemeStyle } from '@/utils/theme';
import SecondPassword from '@/components/SecondPassword/index.vue';

const appStore = useAppStore();

onMounted(() => {
  nextTick(() => {
    // 初始化主题样式
    handleThemeStyle(useSettingsStore().theme);
  });
});
</script>
