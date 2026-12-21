<template>
  <!-- 列表分享接收页：匿名可打开，只渲染品牌条与只读列表，不加载菜单与用户上下文 -->
  <div v-if="shareMode" class="share-shell">
    <header class="share-header">
      <div class="share-brand">
        <img v-if="siteLogo" :src="siteLogo" class="logo-image" alt="" />
        <span class="logo-title">{{ siteName }}</span>
        <a-tag color="orangered" size="small">{{ t('只读分享') }}</a-tag>
      </div>
      <div class="share-header-right">
        <LanguageSwitch />
        <ThemeSwitch />
        <a-button size="small" type="primary" @click="router.push('/login')">{{ t('登录') }}</a-button>
      </div>
    </header>
    <main class="share-main">
      <router-view :key="tabRefreshVersion" />
    </main>
  </div>

  <a-layout v-else class="layout" :class="['layout-' + appStore.layoutMode]" style="min-height: 100vh">
    <!-- 侧边菜单（side / mix） -->
    <a-layout-sider
      v-if="showSider"
      :collapsed="appStore.collapsed"
      collapsible
      :trigger="null"
      :width="228"
      :collapsed-width="48"
    >
      <div class="logo">
        <img v-if="!appStore.collapsed && siteLogo" :src="siteLogo" class="logo-image" alt="" />
        <span v-else class="logo-title">{{ appStore.collapsed ? t('魔') : siteName }}</span>
      </div>
      <div v-if="menuSearchEnabled && !appStore.collapsed" class="menu-search">
        <MenuSearch :menus="visibleMenus" />
      </div>
      <a-menu
        v-model:open-keys="openKeys"
        :selected-keys="selectedKeys"
        :auto-open-selected="true"
        @menu-item-click="onMenuClick"
      >
        <MenuTree :menus="siderMenus" />
      </a-menu>
    </a-layout-sider>

    <!-- 窄屏抽屉菜单 -->
    <a-drawer v-model:visible="mobileMenu" placement="left" :width="260" :footer="false">
      <template #title>{{ siteName }}</template>
      <div v-if="menuSearchEnabled" class="menu-search">
        <MenuSearch :menus="visibleMenus" :width="228" />
      </div>
      <a-menu
        v-model:open-keys="openKeys"
        :selected-keys="selectedKeys"
        :auto-open-selected="true"
        @menu-item-click="onMenuClick"
      >
        <MenuTree :menus="visibleMenus" />
      </a-menu>
    </a-drawer>

    <a-layout class="layout-body">
      <a-layout-header class="layout-header">
        <div class="header-left">
          <a-button type="text" :title="appStore.collapsed ? t('layout.expand') : t('layout.collapse')" :aria-label="appStore.collapsed ? t('layout.expand') : t('layout.collapse')" @click="toggleNav">
            <template #icon>
              <icon-menu-unfold v-if="isNarrow || appStore.collapsed" />
              <icon-menu-fold v-else />
            </template>
          </a-button>
          <router-link to="/home" class="brand-name">{{ siteName }}</router-link>
          <a-breadcrumb v-if="!isNarrow">
            <a-breadcrumb-item>
              <router-link to="/home">{{ t('layout.home') }}</router-link>
            </a-breadcrumb-item>
            <a-breadcrumb-item v-for="item in breadcrumb" :key="item">{{ item }}</a-breadcrumb-item>
          </a-breadcrumb>
        </div>

        <div class="header-right">
          <div v-if="menuSearchEnabled && appStore.layoutMode === 'top' && !isNarrow" class="header-search">
            <MenuSearch :menus="visibleMenus" :width="360" />
          </div>
          <a-tooltip :content="t('layout.refresh')">
            <a-button type="text" :aria-label="t('layout.refresh')" @click="refreshPage">
              <template #icon><icon-refresh /></template>
            </a-button>
          </a-tooltip>
          <a-button
            v-if="currentTenantLabel"
            type="text"
            size="small"
            class="header-tenant"
            data-testid="current-tenant"
            :title="t('layout.tenant')"
            @click="tenantPickerVisible = true"
          >
            {{ currentTenantLabel }}
          </a-button>
          <NotifyBell v-if="userStore.userInfo" />
          <LanguageSwitch />
          <ThemeSwitch />
          <a-dropdown trigger="click" @select="onUserMenuSelect">
            <a-button type="text" class="user-entry">
              <a-badge :dot="true" :color="userStore.userInfo?.online ? 'green' : 'gray'" :offset="[2, 2]">
                <a-avatar :size="28" :image-url="userStore.avatar || undefined">
                  {{ (userStore.displayName || 'U').charAt(0) }}
                </a-avatar>
              </a-badge>
              <span class="header-user">{{ userStore.displayName }}</span>
              <a-tag v-if="roleName" size="small" class="header-role">{{ roleName }}</a-tag>
            </a-button>
            <template #content>
              <a-dgroup :title="userStore.displayName || ''">
                <a-doption value="home">{{ t('layout.workbench') }}</a-doption>
                <a-doption value="profile">{{ t('layout.profile') }}</a-doption>
                <a-doption value="security">{{ t('layout.security') }}</a-doption>
                <a-doption v-if="userStore.userInfo?.enableTenant" value="my-tenants">{{ t('layout.myTenants') }}</a-doption>
                <a-doption v-if="hasTenantSwitchTarget" value="tenant">{{ t('layout.tenant') }}</a-doption>
                <a-doption value="logout">{{ t('layout.logout') }}</a-doption>
              </a-dgroup>
            </template>
          </a-dropdown>
        </div>
      </a-layout-header>

      <!-- 顶部菜单条（top / mix） -->
      <div v-if="showTopMenu" class="top-menu-bar">
        <a-menu mode="horizontal" :selected-keys="topSelectedKeys" @menu-item-click="onTopMenuClick">
          <a-sub-menu v-for="root in visibleMenus" :key="'root-' + root.id" :title="root.displayName || root.name">
            <template #icon>
              <component :is="iconOf(root)" v-if="iconOf(root)" />
            </template>
            <a-menu-item v-for="child in childMenus(root)" :key="menuKey(child)">
              {{ child.displayName || child.name }}
            </a-menu-item>
          </a-sub-menu>
        </a-menu>
      </div>

      <a-layout-content class="layout-content">
        <div v-if="tabs.length > 1" class="tab-strip">
          <a-tag
            v-for="tab in tabs"
            :key="tab.id"
            :color="tab.id === activeTabId ? 'arcoblue' : undefined"
            :closable="tab.closable"
            class="tab-item"
            role="tab"
            :aria-selected="tab.id === activeTabId"
            aria-haspopup="menu"
            tabindex="0"
            @click="activateTab(tab)"
            @contextmenu="tabMenu?.open($event, tab)"
            @keydown="onTabKeydown($event, tab)"
            @close="closeTabAndNavigate(tab.id)"
          >
            {{ tab.title }}
          </a-tag>
          <a-dropdown trigger="click">
            <a-button type="text" size="mini">{{ t('common.more') }} <icon-down /></a-button>
            <template #content>
              <a-doption value="refresh" @click="refreshPage">
                <template #icon>
                  <span class="tab-more-icon" aria-hidden="true"><icon-refresh /></span>
                </template>
                {{ t('layout.tabs.refreshCurrent') }}
              </a-doption>
              <a-doption value="others" @click="closeOthers">
                <template #icon>
                  <span class="tab-more-icon" aria-hidden="true"><icon-minus-circle /></span>
                </template>
                {{ t('layout.tabs.closeOthers') }}
              </a-doption>
              <a-doption value="all" @click="closeAll">
                <template #icon>
                  <span class="tab-more-icon" aria-hidden="true"><icon-close-circle /></span>
                </template>
                {{ t('layout.tabs.closeAll') }}
              </a-doption>
            </template>
          </a-dropdown>
          <TabContextMenu
            ref="tabMenu"
            :tabs="tabs"
            :active-id="activeTabId"
            @select="onTabMenuSelect"
          />
        </div>
        <div class="user-nav-slot"><UserNav /></div>
        <router-view :key="tabRefreshVersion" />
      </a-layout-content>
    </a-layout>

    <!-- 租户切换（B-04） -->
    <a-modal v-model:visible="tenantPickerVisible" :title="t('layout.tenant')" :footer="false" :width="420">
      <a-list v-if="tenantOptions.length" :bordered="false">
        <a-list-item v-for="tenant in tenantOptions" :key="tenant.id">
          <div class="tenant-row">
            <span>{{ tenant.name || tenant.code || `#${tenant.id}` }}</span>
            <a-button
              size="small"
              :type="tenant.id === currentTenantId ? 'primary' : 'secondary'"
              :loading="tenantSwitching === tenant.id"
              :disabled="tenant.id === currentTenantId || tenantSwitching !== null"
              :data-testid="'header-tenant-switch-' + tenant.id"
              @click="switchTenant(tenant.id)"
            >
              {{ tenant.id === currentTenantId ? t('当前') : t('切换') }}
            </a-button>
          </div>
        </a-list-item>
      </a-list>
      <a-empty v-else :description="t('tenant.noSwitchable')" />
    </a-modal>

    <!-- AI 助手：登录后所有布局页面显示，AISwitch 由组件读取站点配置控制 -->
    <AiAssistant />
  </a-layout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Message } from '@arco-design/web-vue';
import {
  IconCloseCircle,
  IconDown,
  IconMenuFold,
  IconMenuUnfold,
  IconMinusCircle,
  IconRefresh,
} from '@arco-design/web-vue/es/icon';
import {
  closeAllTabs,
  closeOtherTabs,
  closeTab,
  createTab,
  openTab,
  shouldAutoCollapseSidebar,
  type MenuItem,
  type TabItem,
} from '@newlifex/cube';
import MenuTree from '@/components/MenuTree.vue';
import MenuSearch from '@/components/MenuSearch.vue';
import TabContextMenu from '@/components/TabContextMenu.vue';
import NotifyBell from '@/components/NotifyBell.vue';
import UserNav from '@/components/UserNav.vue';
import LanguageSwitch from '@/components/LanguageSwitch.vue';
import ThemeSwitch from '@/components/ThemeSwitch.vue';
import AiAssistant from '@/components/AiAssistant.vue';
import { useAppStore } from '@/stores/app';
import { useUserStore } from '@/stores/user';
import { resetTenantSelection, switchTenantAndReload, tenantSwitching } from '@/api/tenants';
import { resolveIconComponent } from '@/utils/icons';
import { t } from '@/utils/i18n';
import {
  breadcrumbOf,
  filterTenantPlatformMenus,
  filterVisibleMenus,
  findMenuChain,
  menuTarget,
  menuTitle,
  normalizeMenuUrl,
} from '@/utils/menu';
import { buildTenantOptions, hasSwitchTarget, isUnauthorizedError, TenantSwitchBusyError, tenantErrorMessage } from '@/utils/myTenants';
import { saveTenant } from '@/utils/tenant';
import { readShareToken } from '@/utils/share';
import type { TabMenuAction } from '@/utils/tabMenu';

const route = useRoute();
const router = useRouter();
const appStore = useAppStore();
const userStore = useUserStore();
/** 动态实体页携带分享 token 时进入匿名只读壳层 */
const shareMode = computed(() => route.name === 'DynamicPage' && !!readShareToken(route.query as Record<string, unknown>));

const siteName = computed(() => appStore.siteConfig?.name || t('魔方管理平台'));
const siteLogo = computed(() => appStore.siteConfig?.logo || '');
const menuSearchEnabled = computed(() => appStore.siteConfig?.features?.menuSearch !== false);
const roleName = computed(() => userStore.userInfo?.roleName || '');
const visibleMenus = computed(() =>
  filterTenantPlatformMenus(filterVisibleMenus(userStore.menus ?? []), (userStore.userInfo?.tenantId ?? 0) > 0),
);

// ── 布局模式 ──
const isNarrow = ref(false);
const showSider = computed(() => !isNarrow.value && appStore.layoutMode !== 'top');
const showTopMenu = computed(() => !isNarrow.value && appStore.layoutMode !== 'side' && visibleMenus.value.length > 0);

/** mix 布局：默认选中当前路由所在根菜单 */
const activeRootId = computed(() => {
  const chain = findMenuChain(visibleMenus.value, route.path);
  return chain.length ? chain[0].id : visibleMenus.value[0]?.id;
});

/** 侧栏菜单：side 全部；mix 仅当前根分组的子菜单 */
const siderMenus = computed(() => {
  if (appStore.layoutMode !== 'mix') return visibleMenus.value;
  const root = visibleMenus.value.find((item) => item.id === activeRootId.value);
  if (!root) return visibleMenus.value;
  // 根节点自身可跳转且无子菜单时，展示全部根菜单作为兜底
  if (!root.children?.length) return visibleMenus.value;
  return (root.children ?? []) as MenuItem[];
});

function childMenus(root: MenuItem): MenuItem[] {
  const children = (root.children ?? []) as MenuItem[];
  return children.length ? children : [root];
}

function menuKey(item: MenuItem): string {
  if (item.children?.length) return 'root-' + item.id;
  return normalizeMenuUrl(item.url) || 'menu-' + item.id;
}

function iconOf(item: MenuItem) {
  return resolveIconComponent((item as { icon?: string }).icon);
}

// ── 菜单点击（站内路由 / 新窗口 / 外链） ──
function navigateMenu(item: MenuItem) {
  const url = normalizeMenuUrl(item.url);
  if (!url) return;
  if (menuTarget(item) === '_blank') {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  if (/^(https?:)?\/\//i.test(url) || /^(mailto|tel):/i.test(url)) {
    window.location.href = url;
    return;
  }
  void router.push(url);
}

function findMenuByKey(key: string): MenuItem | undefined {
  const walk = (items: MenuItem[]): MenuItem | undefined => {
    for (const item of items) {
      if (menuKey(item) === key || normalizeMenuUrl(item.url) === key) return item;
      const found = item.children?.length ? walk(item.children as MenuItem[]) : undefined;
      if (found) return found;
    }
    return undefined;
  };
  return walk(visibleMenus.value);
}

function onMenuClick(key: string) {
  if (!key || key.startsWith('sub-')) return;
  const item = findMenuByKey(key);
  if (item) navigateMenu(item);
  else if (!key.startsWith('menu-')) void router.push(key);
}

/** 顶部菜单：目录项本身可跳转时也支持直接打开 */
function onTopMenuClick(key: string) {
  const item = findMenuByKey(key);
  if (!item) return;
  if (key.startsWith('root-')) {
    if (normalizeMenuUrl(item.url)) navigateMenu(item);
    return;
  }
  navigateMenu(item);
}

const topSelectedKeys = computed(() => {
  const chain = findMenuChain(visibleMenus.value, route.path);
  if (!chain.length) return [];
  const leaf = chain[chain.length - 1];
  return [normalizeMenuUrl(leaf.url) || menuKey(leaf)];
});

// ── 多标签页（sessionStorage：同一标签页内恢复，不跨会话） ──
const tabs = ref<TabItem[]>([]);
const activeTabId = ref('');
/** 局部刷新计数：递增后由路由出口重建当前页面，保留页签与会话状态 */
const tabRefreshVersion = ref(0);
const tabMenu = ref<InstanceType<typeof TabContextMenu> | null>(null);
const TABS_KEY = 'cube.arco.tabs';

function tabStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function loadTabs() {
  try {
    const raw = tabStorage()?.getItem(TABS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as TabItem[];
    if (Array.isArray(parsed)) tabs.value = parsed.filter((item) => item?.id && item?.fullPath);
  } catch {
    /* ignore */
  }
}

function saveTabs() {
  try {
    tabStorage()?.setItem(TABS_KEY, JSON.stringify(tabs.value));
  } catch {
    /* ignore */
  }
}

function ensureHomeTab() {
  if (tabs.value.length) return;
  tabs.value = [createTab('/home', '/home', t('layout.home'))];
  activeTabId.value = tabs.value[0].id;
}

/** 页签标题优先取菜单显示名，其次路由元信息，最后保留原标题/路径；不暴露内部路由名 */
function resolveTabTitle(tab: TabItem): string {
  const chain = findMenuChain(userStore.menus ?? [], tab.path);
  if (chain.length) {
    const title = menuTitle(chain[chain.length - 1]);
    if (title) return title;
  }
  const resolved = router.resolve(tab.fullPath || tab.path);
  const metaTitle = typeof resolved.meta.title === 'string' ? resolved.meta.title.trim() : '';
  return metaTitle || tab.path;
}

/** 菜单加载完成后刷新全部已恢复页签的标题，避免旧会话与语言切换留下旧标题 */
function refreshTabTitles() {
  let changed = false;
  for (const tab of tabs.value) {
    const title = resolveTabTitle(tab);
    if (title && title !== tab.title) {
      tab.title = title;
      changed = true;
    }
  }
  if (changed) saveTabs();
}

function syncTab() {
  const chain = findMenuChain(userStore.menus, route.path);
  const title = chain.length
    ? menuTitle(chain[chain.length - 1]) || route.path
    : (route.meta.title as string) || route.path;
  const tab = createTab(route.path, route.fullPath, title);
  tabs.value = openTab(tabs.value, tab);
  activeTabId.value = tab.id;
  saveTabs();
}

function activateTab(tab: TabItem) {
  if (tab.id === activeTabId.value) return;
  void router.push(tab.fullPath);
}

function onTabKeydown(event: KeyboardEvent, tab: TabItem) {
  if (event.target !== event.currentTarget) return;
  if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
    event.preventDefault();
    void tabMenu.value?.open(event, tab);
    return;
  }
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    activateTab(tab);
  }
}

async function navigateTab(fullPath: string): Promise<boolean> {
  try {
    await router.push(fullPath);
    return true;
  } catch {
    return false;
  }
}

async function refreshTab(tab: TabItem) {
  if (!tabs.value.some((item) => item.id === tab.id)) return;
  if (activeTabId.value !== tab.id && !(await navigateTab(tab.fullPath))) return;
  tabRefreshVersion.value += 1;
}

async function closeTargetTab(tab: TabItem) {
  const wasActive = activeTabId.value === tab.id;
  const result = closeTab(tabs.value, tab.id, activeTabId.value);
  tabs.value = result.tabs;
  saveTabs();

  if (result.nextActiveId) activeTabId.value = result.nextActiveId;
  if (!tabs.value.length) {
    ensureHomeTab();
    saveTabs();
  }
  if (!wasActive) return;

  const next = tabs.value.find((item) => item.id === activeTabId.value) ?? tabs.value[0];
  if (next) {
    activeTabId.value = next.id;
    await navigateTab(next.fullPath);
  }
}

async function closeOtherTargetTabs(tab: TabItem) {
  const wasActive = activeTabId.value === tab.id;
  tabs.value = closeOtherTabs(tabs.value, tab.id);
  saveTabs();
  if (!wasActive) await navigateTab(tab.fullPath);
}

async function closeAllTargetTabs() {
  tabs.value = closeAllTabs(tabs.value);
  const home = tabs.value[0];
  if (!home) {
    ensureHomeTab();
    saveTabs();
    await navigateTab(tabs.value[0].fullPath);
    return;
  }
  activeTabId.value = home.id;
  saveTabs();
  await navigateTab(home.fullPath);
}

async function onTabMenuSelect(action: TabMenuAction, tab: TabItem) {
  if (action === 'refresh') await refreshTab(tab);
  else if (action === 'close') await closeTargetTab(tab);
  else if (action === 'closeOthers') await closeOtherTargetTabs(tab);
  else await closeAllTargetTabs();
}

function closeTabAndNavigate(id: string) {
  const result = closeTab(tabs.value, id, activeTabId.value);
  tabs.value = result.tabs;
  saveTabs();
  if (result.nextActiveId) {
    activeTabId.value = result.nextActiveId;
    const next = tabs.value.find((item) => item.id === result.nextActiveId);
    if (next) void router.push(next.fullPath);
  }
}

function closeOthers() {
  tabs.value = closeOtherTabs(tabs.value, activeTabId.value);
  saveTabs();
}

async function closeAll() {
  await closeAllTargetTabs();
}

// ── 菜单高亮 / 面包屑 / 展开 ──
const selectedKeys = computed(() => {
  const chain = findMenuChain(visibleMenus.value, route.path);
  if (chain.length) {
    const leaf = chain[chain.length - 1];
    return [normalizeMenuUrl(leaf.url) || route.path];
  }
  return [route.path];
});

const openKeys = ref<string[]>([]);

const breadcrumb = computed(() => {
  const special: Record<string, string> = {
    '/home': t('layout.workbench'),
    '/notify': t('layout.notify'),
    '/account/profile': t('layout.profile'),
    '/account/security': t('layout.security'),
    '/account/tenants': t('layout.myTenants'),
    '/admin/permission': t('admin.permission.title'),
    '/admin/files': t('admin.files.title'),
    '/admin/settings': t('admin.settings.title'),
    '/admin/tools': t('admin.tools.title'),
  };
  if (special[route.path]) return [];
  const chain = findMenuChain(userStore.menus, route.path);
  const names = breadcrumbOf(chain);
  if (names.length) return names;
  return (route.meta.title as string) && route.path !== '/home' ? [route.meta.title as string] : [];
});

function syncOpenKeys() {
  const chain = findMenuChain(userStore.menus, route.path);
  for (const item of chain) {
    if (item.children?.length) {
      const key = 'sub-' + item.id;
      if (!openKeys.value.includes(key)) openKeys.value = [...openKeys.value, key];
    }
  }
}

watch(
  () => route.fullPath,
  () => {
    if (shareMode.value) return;
    syncTab();
    syncOpenKeys();
    mobileMenu.value = false;
  },
);

// ── 用户菜单 / 租户切换（B-03、B-04） ──
const tenantPickerVisible = ref(false);
const tenantOptions = computed(() => buildTenantOptions(userStore.userInfo, t('layout.tenant.admin')));
const currentTenantId = computed(() => userStore.userInfo?.tenantId ?? 0);
/** 壳层常驻显示当前租户（管理后台 / 当前租户名），点击可打开切换器 */
const currentTenantLabel = computed(() => {
  const info = userStore.userInfo;
  if (!info?.enableTenant) return '';
  if ((info.tenantId ?? 0) <= 0) return t('layout.tenant.admin');
  return info.tenantName || tenantOptions.value.find((item) => item.id === info.tenantId)?.name || `${t('layout.tenant')} #${info.tenantId}`;
});
/** 只有存在当前租户以外的目标时才显示切换器：普通用户只有当前租户时没有可用操作 */
const hasTenantSwitchTarget = computed(() => hasSwitchTarget(tenantOptions.value, currentTenantId.value));

async function onUserMenuSelect(value: unknown) {
  const key = String(value ?? '');
  if (key === 'home') void router.push('/home');
  else if (key === 'profile') void router.push('/account/profile');
  else if (key === 'security') void router.push('/account/security');
  else if (key === 'my-tenants') void router.push('/account/tenants');
  else if (key === 'tenant') tenantPickerVisible.value = true;
  else if (key === 'logout') await handleLogout();
}

async function switchTenant(tenantId: number) {
  try {
    // 与「我的租户」页共用切换锁；tenantId 走查询参数、不带旧租户头，成功后清理本地租户编码并整页刷新
    await switchTenantAndReload(tenantId);
    tenantPickerVisible.value = false;
  } catch (ex) {
    // 另一个切换（页内或顶栏）正在进行：静默忽略
    if (ex instanceof TenantSwitchBusyError) return;
    if (isUnauthorizedError(ex)) return;
    Message.error(tenantErrorMessage(ex, t('切换租户失败')));
  }
}

async function handleLogout() {
  // 可切换多个租户的用户退出时清掉租户提示，下次登录需重新选择，避免沿用上一个用户的租户
  if (userStore.userInfo?.enableTenant === true) {
    try {
      await resetTenantSelection();
    } catch {
      /* 清租户是附加保护，失败不阻止退出登录 */
    }
  }
  await userStore.logout();
  saveTenant('');
  try {
    tabStorage()?.removeItem(TABS_KEY);
  } catch {
    /* ignore */
  }
  await router.push('/login');
}

function refreshPage() {
  window.location.reload();
}

// ── 响应式（B-09 / B-10） ──
const mobileMenu = ref(false);
let autoCollapsed = false;

function syncResponsive() {
  const narrow = shouldAutoCollapseSidebar(window.innerWidth);
  isNarrow.value = narrow;
  if (narrow) {
    if (!appStore.collapsed) {
      appStore.setCollapsed(true);
      autoCollapsed = true;
    }
  } else {
    mobileMenu.value = false;
    if (autoCollapsed) {
      appStore.setCollapsed(false);
      autoCollapsed = false;
    }
  }
}

function toggleNav() {
  if (isNarrow.value) mobileMenu.value = true;
  else appStore.toggleCollapsed();
}

// ── 初始化 ──
async function init() {
  syncResponsive();
  if (shareMode.value) {
    try {
      await appStore.fetchSiteConfig();
    } catch {
      /* 站点品牌是可选增强，失败不阻塞只读分享 */
    }
    return;
  }
  loadTabs();
  ensureHomeTab();
  try {
    await appStore.fetchSiteConfig();
  } catch {
    /* 站点配置失败不阻塞 */
  }
  try {
    await appStore.fetchSkinSetting();
  } catch {
    /* 皮肤设置失败不阻塞 */
  }
  try {
    await userStore.fetchUserInfo();
    await userStore.fetchMenus();
    refreshTabTitles();
    syncOpenKeys();
  } catch {
    await router.push('/login');
  }
  syncTab();
}

onMounted(() => {
  void init();
  window.addEventListener('resize', syncResponsive);
});

onBeforeUnmount(() => window.removeEventListener('resize', syncResponsive));
</script>

<style scoped>
.share-shell {
  min-height: 100vh;
  background: var(--color-fill-1);
}
.share-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 20px;
  border-bottom: 1px solid var(--color-border-2);
  background: var(--color-bg-2);
}
.share-brand,
.share-header-right {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.share-main {
  padding: 16px;
}
@media (max-width: 767px) {
  .share-header {
    flex-wrap: wrap;
    padding: 10px 12px;
  }
  .share-main {
    padding: 8px;
  }
}
.logo {
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 6px;
  color: var(--color-text-1);
  font-weight: 600;
  font-size: 14px;
  overflow: hidden;
  white-space: nowrap;
}
/* 站点名超出侧栏宽度时省略，避免被两侧裁切成半截字 */
.logo-title {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}
.logo-image {
  max-height: 32px;
  max-width: 180px;
}
.menu-search {
  padding: 4px 12px 8px;
}
.layout-header {
  background: var(--color-bg-2);
  padding: 0 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 60px;
}
.header-left,
.header-right {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.header-left {
  flex: 1;
}
.brand-name {
  font-weight: 600;
  color: var(--color-text-1);
  text-decoration: none;
  white-space: nowrap;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.layout-top .brand-name {
  max-width: 220px;
}
.header-search {
  width: 260px;
}
.header-user {
  margin: 0 6px 0 8px;
}
.header-role {
  margin-right: 4px;
}
.header-tenant {
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--color-text-2);
}
.top-menu-bar {
  background: var(--color-bg-2);
  border-bottom: 1px solid var(--color-border-2);
  padding: 0 16px;
}
.top-menu-bar :deep(.arco-menu) {
  height: 42px;
  line-height: 42px;
}
.layout-content {
  padding: 16px;
}
.user-nav-slot {
  margin: 0 16px;
}
.user-nav-slot:empty {
  display: none;
}
.layout-content > .tab-strip:has(+ .user-nav-slot:not(:empty)) {
  margin-bottom: 8px;
}
/* Arco 布局默认使用浅色菜单底色，深色主题下会露出白底，这里统一跟随主题 */
.layout,
.layout-body {
  background: var(--color-bg-2);
}
.tab-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
.tab-item {
  cursor: pointer;
}
.tab-more-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 16px;
  height: 16px;
  color: currentColor;
  font-size: 16px;
}
.tab-more-icon :deep(svg) {
  width: 16px;
  height: 16px;
}
.tenant-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
}
@media (max-width: 767px) {
  .layout-content {
    padding: 8px;
  }
  .header-user,
  .header-role,
  .brand-name {
    display: none;
  }
}

/* 手机深度适配（B-10）：顶栏紧凑、标签条横滚、触屏目标 ≥ 36px */
@media (max-width: 480px) {
  .layout-header {
    padding: 0 6px;
    gap: 4px;
  }
  .header-right,
  .header-left {
    gap: 4px;
  }
  .header-right :deep(.arco-btn) {
    min-width: 36px;
    height: 36px;
  }
  .tab-strip {
    flex-wrap: nowrap;
    overflow-x: auto;
    padding-bottom: 4px;
  }
}

/* 折叠屏 / 平板：内容区略收窄，避免栅格挤压 */
@media (min-width: 768px) and (max-width: 1100px) {
  .layout-content {
    padding: 12px;
  }
  .brand-name {
    max-width: 120px;
  }
}
</style>
