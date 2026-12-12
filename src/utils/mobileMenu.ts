import type { RouteLocationNormalizedLoaded, RouteRecordRaw } from 'vue-router';
import { usePermissionStore } from '@/store/modules/permission';

/**
 * 移动端页面与 PC 菜单的对应关系。
 *
 * 钉钉移动端路由是静态路由、没有菜单上下文，若不处理，后端会退化为「多角色并集」。
 * 移动端页面通过 meta.mobileMenuPath 声明对应的 PC 菜单路径，进入页面时解析出该用户
 * 实际被授权的菜单 ID 并写入 meta.menuId，后续请求（含 X-Menu-Id）与数据权限即与 PC 一致。
 */

const normalizePath = (path?: string): string => {
  if (!path) return '';
  const normalized = path.replace(/\/+/g, '/').replace(/\/$/, '');
  return normalized.startsWith('/') ? normalized : `/${normalized}`;
};

const joinPath = (parentPath: string, path: string): string => {
  if (path.startsWith('/')) return path;
  return `${parentPath}/${path}`;
};

const findMenuId = (
  routes: RouteRecordRaw[],
  target: string,
  parentPath = ''
): string | undefined => {
  for (const route of routes) {
    const fullPath = joinPath(parentPath, route.path ?? '');
    const meta = route.meta as { menuId?: number | string } | undefined;
    if (normalizePath(fullPath) === target && meta?.menuId) {
      // 菜单 ID 是 19 位雪花号，超过 JS 安全整数范围，不能转 Number（会丢精度导致取到别的菜单）
      return String(meta.menuId);
    }
    if (route.children?.length) {
      const found = findMenuId(route.children, target, fullPath);
      if (found) return found;
    }
  }
  return undefined;
};

/**
 * 在当前用户已授权的菜单路由中查找菜单 ID。
 * 找不到说明该菜单未授权给当前用户（或菜单路径配置不同），返回 undefined。
 */
export function resolveMenuIdByPath(menuPath: string): string | undefined {
  const target = normalizePath(menuPath);
  const permissionStore = usePermissionStore();
  return (
    findMenuId(permissionStore.sidebarRouters as RouteRecordRaw[], target) ??
    findMenuId(permissionStore.defaultRoutes as RouteRecordRaw[], target)
  );
}

/** 为当前移动端页注入对应 PC 菜单 ID，使数据权限按该菜单的角色解析 */
export function applyMobileMenuContext(route: RouteLocationNormalizedLoaded): void {
  const menuPath = route.meta?.mobileMenuPath;
  if (!menuPath) return;
  const menuId = resolveMenuIdByPath(menuPath);
  if (menuId) {
    route.meta.menuId = menuId;
  }
}
