import { to as tos } from 'await-to-js';
import { ElMessage } from 'element-plus/es';
import * as NProgressModule from 'nprogress';
import 'nprogress/nprogress.css';
import { usePermissionStore } from '@/store/modules/permission';
import { useSettingsStore } from '@/store/modules/settings';
import { useUserStore } from '@/store/modules/user';
import { clearSecondPasswordVerification, ensureSecondPassword, resetSecondPasswordVerification } from '@/components/SecondPassword/state';
import { getToken, removeToken } from '@/utils/auth';
import { dingTalkAutoLogin, dingTalkLoginByCode, isDingTalkContainer, isDingTalkMobile, isMobileDevice } from '@/utils/dingtalk';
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

/** 钉钉手机端默认落地页 */
const MOBILE_HOME = '/m/score';

/** 本次应用启动是否已用当前钉钉身份完成校验（避免本地残留 token 让未绑定账号直接进入） */
let dingTalkVerified = false;

router.beforeEach(async (to, from) => {
  NProgress.start();
  // 钉钉小程序入口：小程序每次打开都会拼 authCode，存在 authCode 即视为需要重新校验身份
  const entryAuthCode = typeof to.query.authCode === 'string' ? to.query.authCode : '';
  const isMiniAppEntry = !!entryAuthCode && isMobilePath(to.path);

  // 钉钉手机端/钉钉小程序：每次启动都用当前钉钉身份重新免登，不信任本地已有 token；
  // 未绑定/免登失败直接清掉登录态并转到免登失败页，绝不进入首页或任何业务页面。
  if ((isDingTalkMobile() || isMiniAppEntry) && !dingTalkVerified && to.path !== '/dingtalk-sso') {
    dingTalkVerified = true;
    const authCode = entryAuthCode;
    try {
      if (authCode) {
        try {
          await dingTalkLoginByCode(authCode);
        } catch {
          // 小程序 authCode 失效时退回当前页面 JSAPI 免登
          await dingTalkAutoLogin();
        }
      } else {
        await dingTalkAutoLogin();
      }
      if (authCode) {
        NProgress.done();
        const restQuery = { ...to.query };
        delete restQuery.authCode;
        return { path: to.path, replace: true, query: restQuery, hash: to.hash };
      }
    } catch (e) {
      removeToken();
      NProgress.done();
      const raw = e instanceof Error ? e.message : String(e);
      // 钉钉授权/网络超时统一转成可操作提示，避免把 SDK 原始文案直接展示给用户
      const msg = /超时|timeout/i.test(raw) ? '连接超时，请点击重试' : raw;
      return { path: '/dingtalk-sso', query: { error: '1', msg, redirect: to.fullPath }, replace: true };
    }
  }
  if (getToken()) {
    to.meta.title && useSettingsStore().setTitle(to.meta.title as string);
    // 离开二次密码菜单后清除校验状态，下次进入重新校验
    if (from.meta?.secondPwd && from.path !== to.path) {
      clearSecondPasswordVerification(from.path);
    }
    /* has token*/
    if (to.path === '/login') {
      NProgress.done();
      // 手机端不展示登录页，直接进员工移动端
      return { path: isMobileDevice() ? MOBILE_HOME : '/' };
    } else if (isMobileDevice() && !isMobilePath(to.path) && to.path !== '/dingtalk-sso') {
      // 手机端只进员工移动端，避免暴露后台菜单/页面
      NProgress.done();
      return { path: MOBILE_HOME, replace: true };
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
        // 免登失败继续走下方兜底
      }
    }
    // 钉钉容器内原地免登：手机端无论从哪个地址进入都直接落员工移动端；PC 钉钉仅移动端页面免登。
    // 全程不跳转、不展示登录页，避免落进后台菜单界面。
    if (isDingTalkContainer() && (isDingTalkMobile() || isMobilePath(to.path)) && to.path !== '/dingtalk-sso') {
      try {
        await dingTalkAutoLogin();
        NProgress.done();
        // 已拿到 token，重新进入目标路由（由上面的已登录分支拉取用户信息）
        return {
          path: isMobilePath(to.path) ? to.path : MOBILE_HOME,
          replace: true,
          query: to.query,
          hash: to.hash
        };
      } catch (e) {
        // 未绑定/免登失败：钉钉手机端不回落登录页，统一去免登失败页
        if (isDingTalkMobile()) {
          NProgress.done();
          const msg = e instanceof Error ? e.message : String(e);
          return { path: '/dingtalk-sso', query: { error: '1', msg }, replace: true };
        }
      }
    }
    // 手机端未登录：统一走钉钉免登，不展示后台登录页或任何后台页面
    if (isMobileDevice() && to.path !== '/dingtalk-sso') {
      NProgress.done();
      return { path: '/dingtalk-sso', replace: true };
    }
    if (isWhiteList(to.path)) {
      // 在免登录白名单，直接进入
      return true;
    }
    const redirect = encodeURIComponent(to.fullPath || '/');
    NProgress.done();
    return `/login?redirect=${redirect}`; // 否则全部重定向到登录页
  }
});

router.afterEach(() => {
  NProgress.done();
});
