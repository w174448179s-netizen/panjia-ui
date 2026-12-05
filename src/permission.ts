import { to as tos } from 'await-to-js';
import { ElMessage } from 'element-plus/es';
import * as NProgressModule from 'nprogress';
import 'nprogress/nprogress.css';
import { usePermissionStore } from '@/store/modules/permission';
import { useSettingsStore } from '@/store/modules/settings';
import { useUserStore } from '@/store/modules/user';
import { clearSecondPasswordVerification, ensureSecondPassword, resetSecondPasswordVerification } from '@/components/SecondPassword/state';
import { getToken } from '@/utils/auth';
import { dingTalkAutoLogin, dingTalkLoginByCode, isDingTalkContainer } from '@/utils/dingtalk';
import { isHandledRequestError, isRelogin } from '@/utils/request';
import { isHttp, isPathMatch } from '@/utils/validate';
import router from './router';

const NProgress = ('default' in NProgressModule ? NProgressModule.default : NProgressModule) as typeof NProgressModule;

NProgress.configure({ showSpinner: false });
const whiteList = ['/login', '/register', '/social-callback', '/dingtalk-sso', '/register*', '/register/*'];

const isWhiteList = (path: string) => {
  return whiteList.some(pattern => isPathMatch(pattern, path));
};

/** 员工移动端路由（钉钉 H5 内使用） */
const isMobilePath = (path: string) => path === '/m' || path.startsWith('/m/');

router.beforeEach(async (to, from) => {
  NProgress.start();
  if (getToken()) {
    to.meta.title && useSettingsStore().setTitle(to.meta.title as string);
    // 离开二次密码菜单后清除校验状态，下次进入重新校验
    if (from.meta?.secondPwd && from.path !== to.path) {
      clearSecondPasswordVerification(from.path);
    }
    /* has token*/
    if (to.path === '/login') {
      NProgress.done();
      return { path: '/' };
    } else if (isWhiteList(to.path)) {
      return true;
    } else {
      if (useUserStore().roles.length === 0) {
        isRelogin.show = true;
        // 判断当前用户是否已拉取完user_info信息
        const [err] = await tos(useUserStore().getInfo());
        if (err) {
          await useUserStore().logout();
          if (!isHandledRequestError(err)) {
            ElMessage.error(err instanceof Error ? err.message : String(err));
          }
          return { path: '/' };
        } else {
          isRelogin.show = false;
          resetSecondPasswordVerification();
          const accessRoutes = await usePermissionStore().generateRoutes();
          // 根据roles权限生成可访问的路由表
          accessRoutes.forEach(route => {
            if (!isHttp(route.path)) {
              router.addRoute(route); // 动态添加可访问路由表
            }
          });
          // hack方法 确保addRoutes已完成
          return {
            path: to.path,
            replace: true,
            params: to.params,
            query: to.query,
            hash: to.hash,
            name: to.name as string
          };
        }
      } else {
        // 菜单二次密码：由 sys_menu.second_pwd 配置，进入前统一校验
        if (to.meta?.secondPwd) {
          const passed = await ensureSecondPassword(to.path, to.meta.title as string);
          if (!passed) {
            NProgress.done();
            return from.name ? false : { path: '/index' };
          }
        }
        return true;
      }
    }
  } else {
    // 没有token
    if (isWhiteList(to.path)) {
      // 在免登录白名单，直接进入
      return true;
    }
    // 钉钉小程序 web-view 入口：用小程序侧传来的 authCode 免登，成功后去掉参数再进入
    const authCode = to.query.authCode;
    if (isMobilePath(to.path) && typeof authCode === 'string' && authCode) {
      try {
        await dingTalkLoginByCode(authCode);
        NProgress.done();
        const restQuery = { ...to.query };
        delete restQuery.authCode;
        return { path: to.path, replace: true, query: restQuery, hash: to.hash };
      } catch {
        // 免登失败继续走登录页兜底
      }
    }
    // 钉钉容器内直接打开移动端：在当前页面原地免登，不跳转中转页，避免钉钉提示「后续页面非钉钉提供」
    if (isMobilePath(to.path) && isDingTalkContainer()) {
      try {
        await dingTalkAutoLogin();
        NProgress.done();
        // 已拿到 token，重新进入当前路由（由上面的已登录分支拉取用户信息与菜单）
        return { path: to.path, replace: true, query: to.query, hash: to.hash };
      } catch {
        // 免登失败（未绑定/JSAPI 不可用）继续走登录页兜底
      }
    }
    const redirect = encodeURIComponent(to.fullPath || '/');
    NProgress.done();
    return `/login?redirect=${redirect}`; // 否则全部重定向到登录页
  }
});

router.afterEach(() => {
  NProgress.done();
});
