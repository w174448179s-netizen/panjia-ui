import { onMounted, onUnmounted, ref, type Ref } from 'vue';

export interface ScrollPageResult<T> {
  rows?: T[];
  total?: number;
  /** 跨页全局汇总（与筛选条件一致，不随分页变化），仅首页返回时记录 */
  summary?: Record<string, number | string> | null;
}

/**
 * 移动端列表滑动分页：首屏加载 + 滚动到接近底部自动加载下一页。
 * fetchPage 按传入的页码/页大小返回 { rows, total }。
 * 切换筛选条件时调用 reload()，会丢弃在途的旧请求结果。
 */
export function useScrollPagedList<T>(
  fetchPage: (pageNum: number, pageSize: number) => Promise<ScrollPageResult<T>>,
  pageSize = 30
) {
  const rows = ref([]) as Ref<T[]>;
  const loading = ref(false);
  const loadingMore = ref(false);
  const finished = ref(false);
  const total = ref(0);
  const summary = ref<Record<string, number | string> | null>(null);

  let pageNum = 0;
  let seq = 0;

  const reload = async () => {
    const current = ++seq;
    loading.value = true;
    loadingMore.value = false;
    finished.value = false;
    pageNum = 0;
    total.value = 0;
    summary.value = null;
    try {
      const res = await fetchPage(1, pageSize);
      if (current !== seq) return;
      const list = res.rows ?? [];
      rows.value = list;
      pageNum = 1;
      total.value = res.total ?? list.length;
      summary.value = res.summary ?? null;
      finished.value = list.length < pageSize || list.length >= total.value;
    } finally {
      if (current === seq) loading.value = false;
    }
  };

  const loadMore = async () => {
    if (loading.value || loadingMore.value || finished.value) return;
    const current = seq;
    loadingMore.value = true;
    try {
      const res = await fetchPage(pageNum + 1, pageSize);
      if (current !== seq) return;
      const list = res.rows ?? [];
      rows.value = rows.value.concat(list);
      pageNum += 1;
      total.value = res.total ?? rows.value.length;
      finished.value = list.length < pageSize || rows.value.length >= total.value;
    } finally {
      if (current === seq) loadingMore.value = false;
    }
  };

  const onScroll = () => {
    if (loading.value || loadingMore.value || finished.value) return;
    const el = document.documentElement;
    if (el.scrollTop + window.innerHeight >= el.scrollHeight - 120) loadMore();
  };

  onMounted(() => window.addEventListener('scroll', onScroll, { passive: true }));
  onUnmounted(() => window.removeEventListener('scroll', onScroll));

  return { rows, loading, loadingMore, finished, total, summary, reload, loadMore };
}
