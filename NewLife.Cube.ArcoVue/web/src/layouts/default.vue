<template>
  <a-layout class="layout" style="min-height: 100vh">
    <a-layout-sider
      v-if="!isNarrow"
      :collapsed="appStore.collapsed"
      collapsible
      :trigger="null"
      :width="228"
      :collapsed-width="48"
    >
      <div class="logo">
        <img v-if="!appStore.collapsed && siteLogo" :src="siteLogo" class="logo-image" alt="" />
        <span v-else class="logo-title">{{ appStore.collapsed ? '魔' : siteName }}</span>
      </div>
      <div v-if="menuSearchEnabled && !appStore.collapsed" class="menu-search">
        <a-input v-model="menuKeyword" size="small" placeholder="搜索菜单" allow-clear>
          <template #prefix><icon-search /></template>
        </a-input>
      </div>
      <a-menu
        v-model:open-keys="openKeys"
        :selected-keys="selectedKeys"
        :auto-open-selected="true"
        @menu-item-click="onMenuClick"
      >
        <MenuTree :menus="filteredMenus" />
      </a-menu>
    </a-layout-sider>

    <!-- 窄屏抽屉菜单 -->
    <a-drawer v-model:visible="mobileMenu" placement="left" :width="228" :footer="false">
      <template #title>{{ siteName }}</template>
      <div v-if="menuSearchEnabled" class="menu-search">
        <a-input v-model="menuKeyword" size="small" placeholder="搜索菜单" allow-clear>
          <template #prefix><icon-search /></template>
        </a-input>
      </div>
      <a-menu
        v-model:open-keys="openKeys"
        :selected-keys="selectedKeys"
        :auto-open-selected="true"
        @menu-item-click="onMenuClick"
      >
        <MenuTree :menus="filteredMenus" />
      </a-menu>
    </a-drawer>

    <a-layout class="layout-body">
      <a-layout-header class="layout-header">
        <div class="header-left">
          <a-button type="text" @click="isNarrow ? (mobileMenu = true) : appStore.toggleCollapsed()">
            <template #icon>
              <icon-menu-fold v-if="!isNarrow && !appStore.collapsed" />
              <icon-menu-unfold v-else />
            </template>
          </a-button>
          <a-breadcrumb>
            <a-breadcrumb-item>
              <router-link to="/home">首页</router-link>
            </a-breadcrumb-item>
            <a-breadcrumb-item v-for="item in breadcrumb" :key="item">{{ item }}</a-breadcrumb-item>
          </a-breadcrumb>
        </div>

        <div class="header-right">
          <a-tooltip content="刷新当前页">
            <a-button type="text" @click="refreshPage">
              <template #icon><icon-refresh /></template>
            </a-button>
          </a-tooltip>
          <LanguageSwitch />
          <a-switch :model-value="appStore.darkMode" @change="appStore.toggleDarkMode">
            <template #checked>🌙</template>
            <template #unchecked>☀️</template>
          </a-switch>
          <a-dropdown trigger="click" @select="onUserMenuSelect">
            <a-button type="text">
              <a-avatar :size="28" :image-url="userStore.avatar || undefined">
                {{ (userStore.displayName || 'U').charAt(0) }}
              </a-avatar>
              <span class="header-user">{{ userStore.displayName }}</span>
            </a-button>
            <template #content>
              <a-doption value="profile">个人资料</a-doption>
              <a-doption value="security">安全设置</a-doption>
              <template v-if="tenantOptions.length">
                <a-divider style="margin: 4px 0" />
                <a-dgroup title="切换租户">
                  <a-doption v-for="tenant in tenantOptions" :key="tenant.id" :value="`tenant:${tenant.id}`">
                    {{ tenant.name || tenant.code }}（{{ tenant.id === 0 ? '管理后台' : '租户' }}）
                  </a-doption>
                </a-dgroup>
              </template>
              <a-divider style="margin: 4px 0" />
              <a-doption value="logout">退出登录</a-doption>
            </template>
          </a-dropdown>
        </div>
      </a-layout-header>

      <a-layout-content class="layout-content">
        <div v-if="tabs.length > 1" class="tab-strip">
          <a-tag
            v-for="t in tabs"
            :key="t.id"
            :color="t.id === activeTabId ? 'arcoblue' : undefined"
            :closable="t.closable"
            @click="activateTab(t)"
            @close="closeTabAndNavigate(t.id)"
          >
            {{ t.title }}
          </a-tag>
          <a-dropdown trigger="click">
            <a-button type="text" size="mini">更多 <icon-down /></a-button>
            <template #content>
              <a-doption value="others" @click="closeOthers">关闭其它</a-doption>
              <a-doption value="all" @click="closeAll">关闭全部</a-doption>
            </template>
          </a-dropdown>
        </div>
        <router-view />
      </a-layout-content>
    </a-layout>

    <!-- AI 助手：登录后所有布局页面显示，AISwitch 由组件读取站点配置控制 -->
    <AiAssistant />
  </a-layout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Message } from '@arco-design/web-vue';
import { IconDown, IconMenuFold, IconMenuUnfold, IconRefresh, IconSearch } from '@arco-design/web-vue/es/icon';
import {
  closeAllTabs,
  closeOtherTabs,
  closeTab,
  createTab,
  openTab,
  shouldAutoCollapseSidebar,
  type TabItem,
} from '@newlifex/cube';
import MenuTree from '@/components/MenuTree.vue';
import LanguageSwitch from '@/components/LanguageSwitch.vue';
import AiAssistant from '@/components/AiAssistant.vue';
import { useAppStore } from '@/stores/app';
import { useUserStore } from '@/stores/user';
import cubeApi from '@/api';
import { filterMenus, findMenuChain } from '@/utils/menu';
import { saveTenant } from '@/utils/tenant';

const route = useRoute();
const router = useRouter();
const appStore = useAppStore();
const userStore = useUserStore();

const siteName = computed(() => appStore.siteConfig?.name || '魔方管理平台');
const siteLogo = computed(() => appStore.siteConfig?.logo || '');
const menuSearchEnabled = computed(() => appStore.siteConfig?.features?.menuSearch !== false);
const menuKeyword = ref('');
const filteredMenus = computed(() => filterMenus(userStore.menus, menuKeyword.value));

/** 搜索命中的分组节点，用于搜索时自动展开，避免结果被折叠隐藏 */
const keywordGroups = computed(() => {
  const keys: string[] = [];
  const walk = (items: typeof filteredMenus.value) => {
    for (const item of items) {
      const children = (item.children ?? []) as typeof filteredMenus.value;
      if (children.length) {
        keys.push('sub-' + item.id);
        walk(children);
      }
    }
  };
  walk(filteredMenus.value);
  return keys;
});

// ── 多标签页 ──
const tabs = ref<TabItem[]>([]);
const activeTabId = ref('');
const TABS_KEY = 'cube.arco.tabs';

function loadTabs() {
  try {
    const raw = localStorage.getItem(TABS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as TabItem[];
    if (Array.isArray(parsed)) tabs.value = parsed.filter((item) => item?.id && item?.fullPath);
  } catch {
    /* ignore */
  }
}

function saveTabs() {
  try {
    localStorage.setItem(TABS_KEY, JSON.stringify(tabs.value));
  } catch {
    /* ignore */
  }
}

function ensureHomeTab() {
  if (tabs.value.length) return;
  tabs.value = [createTab('/home', '/home', '首页')];
  activeTabId.value = tabs.value[0].id;
}

function syncTab() {
  const chain = findMenuChain(userStore.menus, route.path);
  const title = chain.length ? chain[chain.length - 1].displayName || chain[chain.length - 1].name : (route.meta.title as string) || route.path;
  const tab = createTab(route.path, route.fullPath, title);
  tabs.value = openTab(tabs.value, tab);
  activeTabId.value = tab.id;
  saveTabs();
}

function activateTab(tab: TabItem) {
  if (tab.id === activeTabId.value) return;
  void router.push(tab.fullPath);
}

function closeTabAndNavigate(id: string) {
  const result = closeTab(tabs.value, id, activeTabId.value);
  tabs.value = result.tabs;
  saveTabs();
  if (result.nextActiveId) {
    activeTabId.value = result.nextActiveId;
    const next = tabs.value.find((t) => t.id === result.nextActiveId);
    if (next) void router.push(next.fullPath);
  }
}

function closeOthers() {
  tabs.value = closeOtherTabs(tabs.value, activeTabId.value);
  saveTabs();
}

function closeAll() {
  tabs.value = closeAllTabs(tabs.value);
  const home = tabs.value[0];
  if (home) {
    activeTabId.value = home.id;
    void router.push(home.fullPath);
  }
  saveTabs();
}

// ── 菜单与面包屑 ──
const selectedKeys = computed(() => [route.path]);

const openKeys = ref<string[]>([]);

const breadcrumb = computed(() => {
  const special: Record<string, string> = {
    '/home': '首页',
    '/account/profile': '个人资料',
    '/account/security': '安全设置',
  };
  if (special[route.path]) return [];
  const chain = findMenuChain(userStore.menus, route.path);
  const names = chain.slice(1).map((item) => item.displayName || item.name);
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

// 搜索时展开命中的分组，清空后回到当前路由所在链路
watch(menuKeyword, (value) => {
  if (!value.trim()) {
    syncOpenKeys();
    return;
  }
  const next = new Set([...openKeys.value, ...keywordGroups.value]);
  openKeys.value = Array.from(next);
});

watch(() => route.fullPath, () => {
  syncTab();
  syncOpenKeys();
  mobileMenu.value = false;
}, { immediate: false });

function onMenuClick(key: string) {
  if (key && !key.startsWith('sub-') && !key.startsWith('menu-')) {
    void router.push(key);
  }
}

// ── 用户菜单 / 租户 ──
const tenantOptions = computed(() => {
  const info = userStore.userInfo;
  if (!info?.enableTenant) return [];
  const list = [...(info.tenants ?? [])];
  if (info.isSystemAdmin) list.unshift({ id: 0, name: '管理后台' });
  return list;
});

async function onUserMenuSelect(value: unknown) {
  const key = String(value ?? '');
  if (key === 'profile') void router.push('/account/profile');
  else if (key === 'security') void router.push('/account/security');
  else if (key === 'logout') await handleLogout();
  else if (key.startsWith('tenant:')) {
    const tenantId = Number(key.slice('tenant:'.length));
    try {
      const res = await cubeApi.user.switchTenant(tenantId);
      if (res.code !== 0) {
        Message.error(res.message || '切换租户失败');
        return;
      }
      const tenant = tenantOptions.value.find((item) => item.id === tenantId);
      saveTenant(tenant?.code ?? '');
      Message.success('租户已切换');
      window.location.reload();
    } catch (ex) {
      Message.error(ex instanceof Error ? ex.message : '切换租户失败');
    }
  }
}

async function handleLogout() {
  await userStore.logout();
  try {
    localStorage.removeItem(TABS_KEY);
  } catch {
    /* ignore */
  }
  await router.push('/login');
}

function refreshPage() {
  window.location.reload();
}

// ── 响应式 ──
const isNarrow = ref(false);
const mobileMenu = ref(false);
let autoCollapsed = false;

function syncResponsive() {
  const narrow = shouldAutoCollapseSidebar(window.innerWidth);
  isNarrow.value = narrow;
  if (narrow) {
    if (!appStore.collapsed) {
      appStore.collapsed = true;
      autoCollapsed = true;
    }
  } else {
    mobileMenu.value = false;
    if (autoCollapsed) {
      appStore.collapsed = false;
      autoCollapsed = false;
    }
  }
}

// ── 初始化 ──
async function init() {
  loadTabs();
  ensureHomeTab();
  syncResponsive();
  try {
    await appStore.fetchSiteConfig();
  } catch {
    /* 站点配置失败不阻塞 */
  }
  try {
    await userStore.fetchUserInfo();
    await userStore.fetchMenus();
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
}
.header-left,
.header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}
.header-user {
  margin-left: 8px;
}
.layout-content {
  padding: 16px;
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
@media (max-width: 767px) {
  .layout-content {
    padding: 8px;
  }
  .header-user {
    display: none;
  }
}
</style>
