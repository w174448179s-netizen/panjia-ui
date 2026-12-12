/** 移动端公共小工具 */

/** 本次页面加载内是否已通过工资查询密码（刷新页面后需重新验证） */
let salaryVerified = false;

export function markSalaryVerified() {
  salaryVerified = true;
}

export function isSalaryVerified() {
  return salaryVerified;
}

/** 「我的待办」菜单授权角色：与电脑端菜单授权保持一致（总监/财务，超管全量） */
export const TODO_ROLE_KEYS = ['director', 'finance', 'superadmin'];

/** 当前角色是否可见「我的待办」 */
export function canViewTodo(roles: string[]): boolean {
  return roles.some((role) => TODO_ROLE_KEYS.includes(role));
}

/** 当前月份，格式 YYYY-MM */
export function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * 近 count 个月的可查询月份范围（含当前月），返回 [最早月份, 当前月份]，格式 YYYY-MM。
 * 例：count=2 时返回 [上月, 当前月]。
 */
export function recentMonthRange(count = 2): [string, string] {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - (Math.max(count, 1) - 1), 1);
  const format = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  return [format(start), format(now)];
}

/** 近 count 个月的可选月份（含当前月，倒序），用于原生下拉选择，兼容安卓 WebView */
export function recentMonthOptions(count = 2): { value: string; label: string }[] {
  const now = new Date();
  const options: { value: string; label: string }[] = [];
  for (let i = 0; i < Math.max(count, 1); i++) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    options.push({
      value: `${year}-${String(month).padStart(2, '0')}`,
      label: `${year}年${month}月`
    });
  }
  return options;
}

/** 天数展示：整数不显示小数点（0.00 → 0），小数最多两位，空值显示 0 */
export function formatDays(value?: number | string | null): string {
  if (value === null || value === undefined || value === '') return '0';
  const num = Number(value);
  if (Number.isNaN(num)) return String(value);
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
}

/** 角色占比展示：小数转百分比，空值显示 — */
export function formatRatio(value?: number | string | null): string {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (Number.isNaN(num)) return String(value);
  const pct = num * 100;
  return `${Number.isInteger(pct) ? pct : pct.toFixed(2)}%`;
}

/** 金额展示：千分位 + 两位小数，空值显示 — */
export function formatMoney(value?: number | string | null): string {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (Number.isNaN(num)) return String(value);
  return num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
