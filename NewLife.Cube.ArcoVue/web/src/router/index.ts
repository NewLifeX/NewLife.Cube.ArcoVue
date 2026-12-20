import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import DefaultLayout from '@/layouts/default.vue';
import cubeApi from '@/api';
import { buildLoginLocation, isAuthPath } from '@/utils/redirect';
import { readShareToken } from '@/utils/share';
import { t } from '@/utils/i18n';

/** 无需登录即可访问的页面 */
const PUBLIC_PATHS = ['/login', '/register', '/forgot-password', '/activate', '/403', '/429'];

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/login/index.vue'),
    meta: { title: t('登录') },
  },
  {
    path: '/register',
    name: 'Register',
    component: () => import('@/views/login/register.vue'),
    meta: { title: t('注册') },
  },
  {
    path: '/forgot-password',
    name: 'ForgotPassword',
    component: () => import('@/views/login/forgot-password.vue'),
    meta: { title: t('重置密码') },
  },
  {
    path: '/activate',
    name: 'Activate',
    component: () => import('@/views/activate/index.vue'),
    meta: { title: t('账号激活') },
  },
  {
    path: '/403',
    name: 'Forbidden',
    component: () => import('@/views/error/403.vue'),
    meta: { title: t('没有访问权限') },
  },
  {
    path: '/429',
    name: 'RateLimited',
    component: () => import('@/views/error/429.vue'),
    meta: { title: t('请求过于频繁') },
  },
  {
    path: '/',
    component: DefaultLayout,
    redirect: '/home',
    children: [
      {
        path: 'home',
        name: 'Home',
        component: () => import('@/views/home/index.vue'),
        meta: { title: t('首页') },
      },
      {
        // Cube 菜单「首页」指向 Admin/Index，SPA 的工作台在 /home
        path: 'Admin/Index',
        redirect: '/home',
      },
      {
        // SSO 未绑定账号时后端回跳 /Admin/User/Login?autologin=0&ReturnUrl=…，映射到 SPA 登录页
        path: 'Admin/User/Login',
        redirect: (to) => ({ path: '/login', query: to.query }),
      },
      {
        path: 'notify',
        name: 'NotifyCenter',
        component: () => import('@/views/notify/index.vue'),
        meta: { title: t('消息中心') },
      },
      {
        path: 'account/profile',
        name: 'Profile',
        component: () => import('@/views/account/profile.vue'),
        meta: { title: t('个人资料') },
      },
      {
        path: 'account/tenants',
        name: 'MyTenants',
        component: () => import('@/views/account/tenants.vue'),
        meta: { title: t('layout.myTenants') },
      },
      {
        path: 'account/security',
        name: 'Security',
        component: () => import('@/views/account/security.vue'),
        meta: { title: t('安全设置') },
      },
      {
        path: 'admin/permission',
        name: 'Permission',
        component: () => import('@/views/admin/permission.vue'),
        meta: { title: t('角色权限') },
      },
      {
        // 租户成员管理（SPA-63r）：从租户列表行进入，地址带 ?tenantId=
        path: 'admin/tenant-members',
        name: 'TenantMembers',
        component: () => import('@/views/admin/tenant-members.vue'),
        meta: { title: t('tenantMember.manage') },
      },
      {
        // 也接受后端菜单可能使用的 /Admin/TenantUser/Manage 路径
        path: 'Admin/TenantUser/Manage',
        name: 'TenantMembersLegacy',
        component: () => import('@/views/admin/tenant-members.vue'),
        meta: { title: t('tenantMember.manage') },
      },
      {
        path: 'admin/files',
        name: 'Files',
        component: () => import('@/views/admin/files.vue'),
        meta: { title: t('文件管理') },
      },
      {
        // 后端菜单沿用 MVC 专用页路径，映射到 SPA 的专用页实现（H-05 / H-06）
        path: 'Admin/File',
        redirect: '/admin/files',
      },
      {
        path: 'admin/db',
        name: 'Database',
        component: () => import('@/views/admin/database.vue'),
        meta: { title: t('数据库') },
      },
      {
        path: 'admin/lov',
        name: 'ValueSets',
        component: () => import('@/views/admin/lov.vue'),
        meta: { title: t('值集管理') },
      },
      {
        path: 'admin/widgets',
        name: 'Widgets',
        component: () => import('@/views/admin/widgets.vue'),
        meta: { title: t('工作台部件') },
      },
      {
        path: 'Cube/Widget',
        redirect: '/admin/widgets',
      },
      {
        path: 'Admin/NotificationSend',
        redirect: '/admin/notify-send',
      },
      {
        path: 'admin/notify-send',
        name: 'NotifySend',
        component: () => import('@/views/admin/notify-send.vue'),
        meta: { title: t('通知发送') },
      },
      {
        path: 'admin/settings',
        name: 'Settings',
        component: () => import('@/views/admin/settings.vue'),
        meta: { title: t('设置中心') },
      },
      {
        path: 'admin/tools',
        name: 'Tools',
        component: () => import('@/views/admin/tools.vue'),
        meta: { title: t('系统工具') },
      },
      {
        // 后端菜单/服务器信息页地址：系统概览、变量、会话、缓存与进程程序集
        path: 'Admin/Index/Main',
        name: 'ServerInfo',
        component: () => import('@/views/admin/tools.vue'),
        meta: { title: t('服务器信息') },
      },
      {
        // 系统管理员查看指定用户：地址 /Admin/User/Detail?Id={id}（兼容 /Detail/{id}）
        path: 'Admin/User/Detail/:id?',
        name: 'UserDetail',
        component: () => import('@/views/admin/user-detail.vue'),
        meta: { title: t('userDetail.title') },
      },
      {
        path: ':type+',
        name: 'DynamicPage',
        component: () => import('@/views/dynamic/DynamicPage.vue'),
        meta: { title: t('动态页面') },
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('@/views/error/404.vue'),
    meta: { title: t('页面不存在') },
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.beforeEach((to) => {
  // 兼容历史书签/快捷入口中的 /~/Admin/... 根路径前缀
  if (to.path.startsWith('/~/')) {
    return { path: to.path.slice(3), query: to.query, hash: to.hash, replace: true };
  }
  // 列表分享链接允许匿名打开；页面内请求只携带 X-Share，不读取登录态或用户菜单
  if (to.name === 'DynamicPage' && !!readShareToken(to.query as Record<string, unknown>)) return true;
  if (isAuthPath(to.path) || PUBLIC_PATHS.includes(to.path)) return true;
  if (!cubeApi.tokenManager.getToken()) return buildLoginLocation(to.fullPath);
  return true;
});

router.afterEach((to) => {
  const title = (to.meta.title as string) || '';
  document.title = title ? `${title} - ${t('魔方')}` : t('魔方');
});

export default router;
