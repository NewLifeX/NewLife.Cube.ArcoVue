<template>
  <!-- 加载骨架：只在可能出现 UserNav 的路径、且用户信息尚未就绪时出现，固定 44px 防抖动 -->
  <nav
    v-if="skeleton"
    class="cube-user-nav is-loading"
    aria-busy="true"
    :aria-label="t('userNav.loading')"
    data-testid="user-nav-loading"
  >
    <div class="cube-user-nav__track">
      <span class="cube-user-nav__bone" style="width: 64px" aria-hidden="true"></span>
      <span class="cube-user-nav__bone" style="width: 84px" aria-hidden="true"></span>
      <span class="cube-user-nav__bone" style="width: 76px" aria-hidden="true"></span>
    </div>
  </nav>

  <!-- 两种互斥上下文：本人账户 / 系统管理员查看用户；其余页面整条不渲染 -->
  <nav
    v-else-if="state"
    class="cube-user-nav"
    :class="{ 'has-left': canLeft, 'has-right': canRight }"
    :aria-label="navLabel"
    :data-context="state.context"
    :data-active-key="state.activeKey"
    data-testid="user-nav"
  >
    <span v-if="state.context === 'admin'" class="cube-user-nav__target" :title="targetLabel">
      <IconUser aria-hidden="true" />
      <span class="cube-user-nav__target-label">{{ t('userNav.target') }}</span>
      <span class="cube-user-nav__target-name">{{ targetLabel }}</span>
    </span>
    <span v-if="state.context === 'admin'" class="cube-user-nav__divider" aria-hidden="true"></span>

    <div ref="trackRef" class="cube-user-nav__track" @scroll.passive="updateOverflow">
      <router-link
        v-for="item in state.items"
        :key="item.key"
        :to="item.to"
        class="cube-user-nav__item"
        :class="{ 'is-active': item.active }"
        :aria-current="item.active ? 'page' : undefined"
        :data-usernav-key="item.key"
      >
        <component :is="iconOf(item.icon)" aria-hidden="true" />
        <span>{{ t(item.labelKey) }}</span>
      </router-link>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Component } from 'vue';
import { useRoute } from 'vue-router';
import {
  IconApps,
  IconHistory,
  IconLink,
  IconLock,
  IconNotification,
  IconSafe,
  IconUser,
} from '@arco-design/web-vue/es/icon';
import { useUserStore } from '@/stores/user';
import { t } from '@/utils/i18n';
import {
  resolveUserNav,
  shouldShowUserNavSkeleton,
  type UserNavIcon,
  type UserNavInput,
} from '@/utils/userNav';

const route = useRoute();
const userStore = useUserStore();

const ICONS: Record<UserNavIcon, Component> = {
  user: IconUser,
  shield: IconSafe,
  apps: IconApps,
  link: IconLink,
  lock: IconLock,
  history: IconHistory,
  bell: IconNotification,
};

const navInput = computed<UserNavInput>(() => ({
  path: route.path,
  params: route.params as Record<string, unknown>,
  query: route.query as Record<string, unknown>,
  user: userStore.userInfo
    ? { isSystemAdmin: userStore.userInfo.isSystemAdmin, enableTenant: userStore.userInfo.enableTenant }
    : null,
}));

const state = computed(() => resolveUserNav(navInput.value));
const skeleton = computed(() => shouldShowUserNavSkeleton(navInput.value));
const targetLabel = computed(() => t('userNav.userId', state.value?.targetId ?? 0));
const navLabel = computed(() =>
  state.value?.context === 'admin'
    ? t('userNav.aria.admin', state.value.targetId ?? 0)
    : t('userNav.aria'),
);

function iconOf(icon: UserNavIcon): Component {
  return ICONS[icon] ?? IconUser;
}

const trackRef = ref<HTMLElement | null>(null);
const canLeft = ref(false);
const canRight = ref(false);
let observer: ResizeObserver | null = null;

/** 依据实际滚动位置切换左右渐隐提示；不改变布局宽度 */
function updateOverflow() {
  const el = trackRef.value;
  if (!el) return;
  canLeft.value = el.scrollLeft > 1;
  canRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
}

watch(
  () => state.value?.items.map((item) => item.key).join(',') ?? '',
  () => {
    void nextTick(updateOverflow);
  },
);

onMounted(() => {
  updateOverflow();
  window.addEventListener('resize', updateOverflow);
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(updateOverflow);
    if (trackRef.value) observer.observe(trackRef.value);
  }
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateOverflow);
  observer?.disconnect();
  observer = null;
});
</script>

<style scoped>
.cube-user-nav {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  margin: 0 0 12px;
  padding: 0;
  background: var(--color-bg-2);
  border: 1px solid var(--color-border-2);
  border-radius: var(--border-radius-medium);
  box-sizing: border-box;
}

.cube-user-nav__track {
  display: flex;
  align-items: stretch;
  gap: 4px;
  flex: 1 1 auto;
  min-width: 0;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  padding: 2px 4px;
  scroll-padding-inline: 8px;
}
.cube-user-nav__track::-webkit-scrollbar {
  display: none;
}

.cube-user-nav__item {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex: 0 0 auto;
  min-height: 40px;
  padding: 0 14px;
  border-radius: calc(var(--border-radius-medium) - 2px);
  font-size: 13px;
  line-height: 1;
  color: var(--color-text-2);
  text-decoration: none;
  white-space: nowrap;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.cube-user-nav__item:hover {
  background: var(--color-fill-2);
  color: var(--color-text-1);
}
.cube-user-nav__item:focus-visible {
  outline: 2px solid rgba(var(--primary-6), 0.38);
  outline-offset: 2px;
}
.cube-user-nav__item.is-active {
  background: var(--color-primary-light-1);
  color: rgb(var(--primary-6));
  font-weight: 600;
}
.cube-user-nav__item.is-active::after {
  content: '';
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 0;
  height: 2px;
  border-radius: 2px;
  background: rgb(var(--primary-6));
}
.cube-user-nav__item :deep(svg) {
  width: 15px;
  height: 15px;
  flex: none;
}

.cube-user-nav__target {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 0 1 auto;
  min-width: 0;
  max-width: 180px;
  height: 30px;
  padding: 0 10px;
  margin-left: 4px;
  border-radius: 999px;
  background: var(--color-fill-2);
  color: var(--color-text-1);
  font-size: 12px;
  box-sizing: border-box;
}
.cube-user-nav__target :deep(svg) {
  flex: none;
  width: 14px;
  height: 14px;
  color: rgb(var(--primary-6));
}
.cube-user-nav__target-label {
  color: var(--color-text-3);
  white-space: nowrap;
}
.cube-user-nav__target-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}
.cube-user-nav__divider {
  flex: none;
  width: 1px;
  height: 20px;
  background: var(--color-border-2);
}

.cube-user-nav.has-right::after,
.cube-user-nav.has-left::before {
  content: '';
  position: absolute;
  top: 1px;
  bottom: 1px;
  width: 28px;
  pointer-events: none;
  z-index: 1;
}
.cube-user-nav.has-right::after {
  right: 1px;
  border-radius: 0 calc(var(--border-radius-medium) - 1px) calc(var(--border-radius-medium) - 1px) 0;
  background: linear-gradient(to right, transparent, var(--color-bg-2) 82%);
}
.cube-user-nav.has-left::before {
  left: 1px;
  border-radius: calc(var(--border-radius-medium) - 1px) 0 0 calc(var(--border-radius-medium) - 1px);
  background: linear-gradient(to left, transparent, var(--color-bg-2) 82%);
}

.cube-user-nav.is-loading .cube-user-nav__track {
  gap: 8px;
  align-items: center;
  padding: 4px 10px;
}
.cube-user-nav__bone {
  flex: none;
  height: 26px;
  border-radius: 6px;
  background: var(--color-fill-3);
  animation: user-nav-bone-pulse 1.4s ease-in-out infinite;
}
@keyframes user-nav-bone-pulse {
  0%,
  100% {
    opacity: 0.55;
  }
  50% {
    opacity: 1;
  }
}

@media (max-width: 767px) {
  .cube-user-nav__item {
    padding: 0 12px;
  }
  .cube-user-nav__target {
    max-width: 132px;
  }
  .cube-user-nav__target-label {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cube-user-nav__bone {
    animation: none;
  }
  .cube-user-nav__item {
    transition: none;
  }
}
:dir(rtl) .cube-user-nav.has-right::after {
  right: auto;
  left: 1px;
  border-radius: calc(var(--border-radius-medium) - 1px) 0 0 calc(var(--border-radius-medium) - 1px);
  background: linear-gradient(to left, transparent, var(--color-bg-2) 82%);
}
:dir(rtl) .cube-user-nav.has-left::before {
  left: auto;
  right: 1px;
  border-radius: 0 calc(var(--border-radius-medium) - 1px) calc(var(--border-radius-medium) - 1px) 0;
  background: linear-gradient(to right, transparent, var(--color-bg-2) 82%);
}
</style>
