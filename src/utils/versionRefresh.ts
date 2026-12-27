import { isMobileDevice } from '@/utils/dingtalk';

/** 版本轮询间隔：页面持续在前台时定期比对，避免长时间停留拿到旧界面 */
const CHECK_INTERVAL = 5 * 60 * 1000;

/** 从 index.html 中取出入口脚本地址（构建后形如 /assets/index-abcdef.js） */
const pickEntryScript = (html: string): string => {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return doc.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src') || '';
};

/** 只比较文件名，忽略域名、路径前缀与查询串 */
const scriptFileName = (src: string) => src.split('?')[0].split('/').pop() || '';

/** 当前正在运行的入口脚本（由 Vite 注入到文档中） */
const currentScriptFileName = () => scriptFileName(document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src || '');

/** 拉取线上 index.html，判断入口脚本是否已变化 */
const hasNewVersion = async (): Promise<boolean> => {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}index.html?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return false;
    const latest = scriptFileName(pickEntryScript(await res.text()));
    const current = currentScriptFileName();
    return !!latest && !!current && latest !== current;
  } catch {
    return false;
  }
};

let checking = false;

const refreshIfStale = async () => {
  if (checking || document.visibilityState !== 'visible') return;
  // 正在输入时不打断，避免工资密码等已填内容丢失
  const active = document.activeElement as HTMLElement | null;
  if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;
  checking = true;
  try {
    if (!(await hasNewVersion())) return;
    const url = new URL(window.location.href);
    url.searchParams.set('_v', Date.now().toString(36));
    window.location.replace(url.toString());
  } finally {
    checking = false;
  }
};

/**
 * 移动端自动刷新：钉钉 WebView 会把页面保活，切走再回来不会重新加载 index.html，
 * 导致发版后仍停留在旧界面。这里在回到前台与定时轮询时比对线上入口脚本，
 * 发现新版本就带时间戳参数重载，强制拿到最新资源。
 */
export const setupVersionAutoRefresh = () => {
  if (!import.meta.env.PROD || !isMobileDevice()) return;
  window.addEventListener('focus', () => void refreshIfStale());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void refreshIfStale();
  });
  window.setInterval(() => void refreshIfStale(), CHECK_INTERVAL);
};
