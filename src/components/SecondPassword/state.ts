import { reactive } from 'vue';
import { secondPasswordApi } from '@/api/panjia/secondPassword';

/** 全局二次密码弹窗状态 */
export const secondPasswordState = reactive({
  visible: false,
  menuKey: '',
  title: '二次密码验证',
  hasPassword: true
});

/** 本次登录会话内已通过校验的菜单路由 */
const verifiedKeys = new Set<string>();
let pendingResolve: ((ok: boolean) => void) | null = null;

/**
 * 确保当前菜单已通过二次密码校验。
 * 未设置密码时弹窗会引导首次设置；取消则返回 false 阻断路由跳转。
 */
export async function ensureSecondPassword(key: string, title?: string): Promise<boolean> {
  if (verifiedKeys.has(key)) return true;
  try {
    const res = await secondPasswordApi.status();
    secondPasswordState.hasPassword = res.data?.hasPassword ?? false;
  } catch {
    return false;
  }
  secondPasswordState.menuKey = key;
  secondPasswordState.title = title ? `${title} - 二次密码` : '二次密码验证';
  secondPasswordState.visible = true;
  return new Promise<boolean>(resolve => {
    pendingResolve = resolve;
  });
}

/** 弹窗结束后回传校验结果 */
export function completeSecondPassword(ok: boolean): void {
  if (ok) verifiedKeys.add(secondPasswordState.menuKey);
  secondPasswordState.visible = false;
  const resolve = pendingResolve;
  pendingResolve = null;
  resolve?.(ok);
}

/** 离开菜单后清除校验状态，下次进入重新校验 */
export function clearSecondPasswordVerification(key: string): void {
  verifiedKeys.delete(key);
}

/** 重新登录时清空全部校验状态 */
export function resetSecondPasswordVerification(): void {
  verifiedKeys.clear();
}
