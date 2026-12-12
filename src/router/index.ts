import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
/* Layout */
import Layout from '@/layout/index.vue';

/**
 * Note: 路由配置项
 *
 * hidden: true                     // 当设置 true 的时候该路由不会再侧边栏出现 如401，login等页面，或者如一些编辑页面/edit/1
 * alwaysShow: true                 // 当你一个路由下面的 children 声明的路由大于1个时，自动会变成嵌套的模式--如组件页面
 *                                  // 只有一个时，会将那个子路由当做根路由显示在侧边栏--如引导页面
 *                                  // 若你想不管路由下面的 children 声明的个数都显示你的根路由
 *                                  // 你可以设置 alwaysShow: true，这样它就会忽略之前定义的规则，一直显示根路由
 * redirect: noRedirect             // 当设置 noRedirect 的时候该路由在面包屑导航中不可被点击
 * name:'router-name'               // 设定路由的名字，一定要填写不然使用<keep-alive>时会出现各种问题
 * query: '{"id": 1, "name": "ry"}' // 访问路由的默认传递参数
 * roles: ['admin', 'common']       // 访问路由的角色权限
 * permissions: ['a:a:a', 'b:b:b']  // 访问路由的菜单权限
 * meta : {
    noCache: true                   // 如果设置为true，则不会被 <keep-alive> 缓存(默认 false)
    title: 'title'                  // 设置该路由在侧边栏和面包屑中展示的名字
    icon: 'svg-name'                // 设置该路由的图标，对应路径src/assets/icons/svg
    breadcrumb: false               // 如果设置为false，则不会在breadcrumb面包屑中显示
    activeMenu: '/system/user'      // 当路由设置了该属性，则会高亮相对应的侧边栏。
  }
 */

// 公共路由
export const constantRoutes: RouteRecordRaw[] = [
  {
    path: '/redirect',
    component: Layout,
    hidden: true,
    children: [
      {
        path: '/redirect/:path(.*)',
        component: () => import('@/views/redirect/index.vue')
      }
    ]
  },
  {
    path: '/social-callback',
    hidden: true,
    component: () => import('@/layout/components/SocialCallback/index.vue')
  },
  {
    path: '/login',
    component: () => import('@/views/panjia/login/index.vue'),
    hidden: true
  },
  {
    // 钉钉 H5 微应用免登入口（免登录白名单）
    path: '/dingtalk-sso',
    component: () => import('@/views/dingtalk-sso/index.vue'),
    hidden: true
  },
  {
    // 员工移动端（综合查询），钉钉 H5 内使用
    path: '/m',
    component: () => import('@/views/mobile/layout.vue'),
    hidden: true,
    redirect: '/m/score',
    children: [
      {
        path: 'score',
        name: 'MobileScore',
        component: () => import('@/views/mobile/score/index.vue'),
        meta: { title: '积分查询', mobileMenuPath: '/comprehensive/my-score' }
      },
      {
        path: 'attendance',
        name: 'MobileAttendance',
        component: () => import('@/views/mobile/attendance/index.vue'),
        meta: { title: '考勤查询', mobileMenuPath: '/comprehensive/my-attendance' }
      },
      {
        path: 'payroll',
        name: 'MobilePayroll',
        component: () => import('@/views/mobile/payroll/index.vue'),
        meta: { title: '工资查询', mobileMenuPath: '/comprehensive/my-salary' }
      },
      {
        path: 'payroll/commission',
        name: 'MobilePayrollCommission',
        component: () => import('@/views/mobile/commission/index.vue'),
        meta: { title: '结佣明细', mobileMenuPath: '/comprehensive/my-salary' }
      },
      {
        path: 'performance',
        name: 'MobilePerformance',
        component: () => import('@/views/mobile/performance/index.vue'),
        meta: { title: '业绩汇总', mobileMenuPath: '/comprehensive/summary' }
      },
      {
        path: 'perf-search',
        name: 'MobilePerfSearch',
        component: () => import('@/views/mobile/perf-search/index.vue'),
        meta: { title: '业绩查询', mobileMenuPath: '/comprehensive/search' }
      },
      {
        path: 'perf-manage',
        name: 'MobilePerfManage',
        component: () => import('@/views/mobile/perf-manage/index.vue'),
        meta: { title: '新签业绩', mobileMenuPath: '/performance/manage' }
      },
      {
        path: 'todo',
        name: 'MobileTodo',
        component: () => import('@/views/mobile/todo/index.vue'),
        meta: { title: '我的待办', mobileMenuPath: '/task/taskWaiting' }
      },
      {
        path: 'reimburse-create',
        name: 'MobileReimburseCreate',
        component: () => import('@/views/mobile/reimburse-create/index.vue'),
        meta: { title: '报销申请' }
      },
      {
        path: 'referral-create',
        name: 'MobileReferralCreate',
        component: () => import('@/views/mobile/referral-create/index.vue'),
        meta: { title: '老客户推荐申请' }
      },
      {
        path: 'more',
        name: 'MobileMore',
        component: () => import('@/views/mobile/more/index.vue'),
        meta: { title: '更多' }
      }
    ]
  },
  {
    path: '/register',
    component: () => import('@/views/register.vue'),
    hidden: true
  },
  {
    path: '/:pathMatch(.*)*',
    component: () => import('@/views/error/404.vue'),
    hidden: true
  },
  {
    path: '/401',
    component: () => import('@/views/error/401.vue'),
    hidden: true
  },
  {
    path: '',
    component: Layout,
    redirect: '/index',
    children: [
      {
        path: '/index',
        component: () => import('@/views/index.vue'),
        name: 'Index',
        meta: { title: '首页', icon: 'dashboard', affix: true }
      }
    ]
  },
  {
    path: '/user',
    component: Layout,
    hidden: true,
    redirect: 'noredirect',
    children: [
      {
        path: 'profile',
        component: () => import('@/views/system/user/profile/index.vue'),
        name: 'Profile',
        meta: { title: '个人中心', icon: 'user' }
      }
    ]
  },
];

// 动态路由，基于用户权限动态去加载
export const dynamicRoutes: RouteRecordRaw[] = [];

/**
 * 创建路由
 */
const router = createRouter({
  history: createWebHistory(import.meta.env.VITE_APP_CONTEXT_PATH),
  routes: constantRoutes,
  // 刷新时，滚动条位置还原
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition;
    }
    return { top: 0 };
  }
});

export default router;
