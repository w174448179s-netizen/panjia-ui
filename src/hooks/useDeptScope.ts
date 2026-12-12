/**
 * 门店/组别筛选的部门数据权限（按「当前菜单归属角色」的 sys_role.data_scope 驱动）。
 *
 * 范围由后端 /people/employee/dataScope 解析（请求头 X-Menu-Id 标识当前菜单）：
 * - 店长 A/B/C 菜单：按本店范围；
 * - 店东 D/F 菜单：按名下两个门店范围；
 * - 同一账号双角色时各菜单独立取数，不合并、不取大。
 *
 * 首屏默认选中本人部门（若在其数据权限内），否则选中数据权限第一个根节点；
 * 受限范围下不可清空，避免误查成全量。
 *
 * 部门树全量数据在模块级共享缓存：多个页面/组件（含 PanjiaDeptSelect）在同一会话内
 * 只请求一次 deptTree，各自再按数据权限派生裁剪视图。
 */
import { computed, effectScope, ref, watch } from 'vue';
import type { DeptNode, PanjiaDataScope } from '@/api/panjia/types';
import { employeeApi } from '@/api/panjia/employee';
import router from '@/router';
import { useUserStore } from '@/store/modules/user';
import { filterDeptTreeByAllowed, findDeptSubtree } from '@/utils/panjiaBiz';

/** 模块级共享：部门树全量数据 */
const deptTreeRaw = ref<DeptNode[]>([]);
/** 模块级共享：当前用户数据权限范围 */
const dataScope = ref<PanjiaDataScope | null>(null);
/** 模块级共享：进行中的加载 Promise（去重并发请求） */
let loadTreePromise: Promise<void> | null = null;
let loadScopePromise: Promise<void> | null = null;
/** 缓存归属的用户 ID：注销/切换账号后必须丢弃旧用户的部门树与数据权限，避免越权展示 */
let cachedUserId: string | number | '' = '';
/** 是否已安装「用户切换 → 失效缓存」监听器（模块级单例，只装一次） */
let cacheInvalidatorInstalled = false;
/** 当前数据权限对应的菜单 ID（店长/店东按菜单各自取数，切菜单必须重新解析） */
let cachedMenuId: string | number | undefined = undefined;
/** 独立作用域：监听器不随首个调用组件卸载而停止 */
const detachedScope = effectScope(true);

/**
 * 校验缓存是否属于当前登录用户。
 * 注销走 router.replace 不刷新页面，模块级单例缓存会跨账号残留，
 * 这里以 userId 为键失效：用户变化时清空 deptTreeRaw / dataScope，强制下次重新拉取。
 */
const ensureCacheForCurrentUser = (uid: string | number | '') => {
  if (uid !== cachedUserId) {
    deptTreeRaw.value = [];
    dataScope.value = null;
    cachedUserId = uid;
  }
};

const loadTree = async (force = false) => {
  if (!force && deptTreeRaw.value.length) return;
  if (!force && loadTreePromise) {
    await loadTreePromise;
    return;
  }
  loadTreePromise = (async () => {
    try {
      const res: any = await employeeApi.deptTree();
      deptTreeRaw.value = res.data ?? [];
    } catch (e) {
      console.error('[useDeptScope] 部门树加载失败', e);
    } finally {
      loadTreePromise = null;
    }
  })();
  await loadTreePromise;
};

const loadScope = async (force = false) => {
  if (!force && dataScope.value) return;
  if (!force && loadScopePromise) {
    await loadScopePromise;
    return;
  }
  loadScopePromise = (async () => {
    const requestMenuId = router.currentRoute.value.meta?.menuId;
    try {
      const res: any = await employeeApi.dataScope();
      // 菜单已切换：丢弃旧菜单返回的数据权限，避免 A/B/C 与 D/F 范围串用
      if (requestMenuId !== router.currentRoute.value.meta?.menuId) return;
      dataScope.value = res.data ?? null;
    } catch (e) {
      console.error('[useDeptScope] 数据权限加载失败，回退本部门口径', e);
      dataScope.value = null;
    } finally {
      loadScopePromise = null;
    }
  })();
  await loadScopePromise;
};

export function useDeptScope() {
  const userStore = useUserStore();

  // 只安装一次：登录用户变化（含注销清空）时丢弃旧缓存并强制重拉，
  // 防止 A 账号（如总监=不限）的 dataScope 残留到 B 账号（如店长）导致越权展示全量部门。
  if (!cacheInvalidatorInstalled) {
    cacheInvalidatorInstalled = true;
    const watchedUserStore = userStore;
    detachedScope.run(() => {
      watch(
        () => watchedUserStore.userId,
        (uid) => {
          ensureCacheForCurrentUser(uid);
          cachedMenuId = undefined;
          // 注销时 uid 为空，不再发请求（会触发 401 重登弹窗）；仅清空缓存即可。
          if (uid !== '') {
            void loadTree(true);
            void loadScope(true);
          }
        }
      );
      // 菜单切换时重新解析数据权限：同一账号店长 + 店东时，A/B/C 菜单按本店、D/F 菜单按名下两店。
      watch(
        () => router.currentRoute.value.meta?.menuId,
        (menuId) => {
          // 详情页等无菜单路由沿用最近一次菜单范围，避免回退成多角色并集
          if (!menuId) return;
          if (menuId === cachedMenuId) return;
          cachedMenuId = menuId;
          dataScope.value = null;
          if (watchedUserStore.userId !== '') {
            void loadScope(true);
          }
        }
      );
    });
  }

  /**
   * 数据权限是否受限：
   * - 全部数据权限：不受限，可清空查全量；
   * - 多门店范围（当前菜单角色勾选多个门店）：允许清空，清空=角色范围内全部门店合并；
   * - 单门店范围：锁定，不可清空；
   * - 加载完成前按「有归属部门」兜底，避免首屏放开全量。
   */
  const deptLocked = computed(() => {
    if (dataScope.value) {
      if (dataScope.value.unrestricted) return false;
      return (dataScope.value.roots?.length ?? 0) <= 1;
    }
    return userStore.deptId !== '';
  });

  /** 是否仅本人数据权限 */
  const selfOnly = computed(() => dataScope.value?.selfOnly === true);

  /** 部门筛选默认值：本人部门（在权限范围内时）/ 数据权限首个根节点；不限定时不预填 */
  const defaultDeptId = (): string | undefined => {
    const scope = dataScope.value;
    const own = userStore.deptId !== '' ? String(userStore.deptId) : undefined;
    if (!scope) return own;
    if (scope.unrestricted || scope.selfOnly) return undefined;
    const allowed = (scope.deptIds ?? []).map(String);
    if (own && allowed.includes(own)) return own;
    const roots = (scope.roots ?? []).map(String);
    return roots[0];
  };

  /** 查询筛选用部门树：按数据权限裁剪，不限定时为全量 */
  const deptTreeData = computed<DeptNode[]>(() => {
    const scope = dataScope.value;
    if (!scope) {
      return deptLocked.value ? findDeptSubtree(deptTreeRaw.value, userStore.deptId) : deptTreeRaw.value;
    }
    if (scope.unrestricted) return deptTreeRaw.value;
    const allowed = scope.deptIds?.length ? scope.deptIds : scope.roots;
    if (!allowed?.length) return [];
    return filterDeptTreeByAllowed(deptTreeRaw.value, allowed);
  });

  /** 加载部门树 + 数据权限（并发去重） */
  const loadDeptTree = async (force = false) => {
    // 首屏挂载时用户信息已就绪，先校验缓存归属，避免吃到上一账号的残留数据
    ensureCacheForCurrentUser(userStore.userId);
    // 移动端进入页面时才注入菜单 ID：与缓存菜单不一致时丢弃旧数据权限，按新菜单重新解析
    const currentMenuId = router.currentRoute.value.meta?.menuId;
    if (currentMenuId !== cachedMenuId) {
      cachedMenuId = currentMenuId;
      dataScope.value = null;
    }
    // 每次进入页面都重新解析数据权限：角色/菜单授权（如给店东勾上或取消某菜单）调整后，
    // 不需要重新登录或切换菜单，返回页面即按最新授权取数。
    await Promise.all([loadTree(force), loadScope(true)]);
  };

  return { deptLocked, selfOnly, defaultDeptId, deptTreeRaw, deptTreeData, dataScope, loadDeptTree };
}
