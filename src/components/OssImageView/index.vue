<template>
  <div v-if="urls.length" class="oss-image-view">
    <el-image
      v-for="(url, index) in urls"
      :key="`${url}-${index}`"
      :src="url"
      :preview-src-list="urls"
      :initial-index="index"
      preview-teleported
      fit="cover"
      class="oss-image-thumb"
      :style="{ width: `${size}px`, height: `${size}px` }"
    >
      <template #error>
        <div class="image-slot">
          <el-icon><picture-filled /></el-icon>
        </div>
      </template>
    </el-image>
  </div>
  <span v-else class="oss-image-empty">—</span>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { listByIds } from '@/api/system/oss';

/** 只读展示 OSS 图片：入参为逗号分隔的 ossId（兼容直接存 URL 的历史数据） */
const props = withDefaults(
  defineProps<{
    ossIds?: string;
    size?: number;
  }>(),
  { ossIds: '', size: 64 }
);

const urls = ref<string[]>([]);

const rawList = computed(() =>
  String(props.ossIds || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
);

const load = async () => {
  if (!rawList.value.length) {
    urls.value = [];
    return;
  }
  // 历史数据可能存的就是完整 URL，直接展示
  const ossIds = rawList.value.filter((item) => !/^https?:\/\//i.test(item));
  if (!ossIds.length) {
    urls.value = rawList.value;
    return;
  }
  try {
    const res = await listByIds(ossIds.join(','));
    const urlMap = new Map<string, string>();
    (res.data || []).forEach((oss: any) => urlMap.set(String(oss.ossId), oss.url));
    urls.value = rawList.value
      .map((item) => (/^https?:\/\//i.test(item) ? item : urlMap.get(item) || ''))
      .filter(Boolean);
  } catch {
    urls.value = [];
  }
};

watch(() => props.ossIds, load, { immediate: true });
</script>

<style scoped lang="scss">
.oss-image-view {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.oss-image-thumb {
  border-radius: 4px;
  background-color: var(--el-fill-color-light);
  cursor: pointer;
}

.image-slot {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: var(--el-text-color-placeholder);
  font-size: 20px;
}

.oss-image-empty {
  color: var(--el-text-color-placeholder);
}
</style>
