<template>
  <a-popover
    v-model:visible="open"
    trigger="click"
    position="bl"
    :content-style="{ padding: 0, width: width + 'px' }"
    @popup-visible-change="onVisibleChange"
  >
    <div class="menu-search-trigger" @keydown="onKeydown">
      <a-input
        ref="inputRef"
        v-model="keyword"
        :placeholder="t('layout.search.placeholder')"
        size="small"
        allow-clear
        @focus="open = true"
      >
        <template #prefix><icon-search /></template>
        <template #suffix>
          <span class="search-hint">Ctrl+K</span>
        </template>
      </a-input>
    </div>

    <template #content>
      <div class="menu-search-panel" @keydown="onKeydown">
        <div class="panel-section" v-if="!keyword.trim()">
          <div class="panel-title">{{ t('layout.search.quick') }}</div>
          <div
            v-for="(item, index) in quick"
            :key="'quick-' + item.id"
            :class="['panel-item', { active: index === activeIndex }]"
            @click="go(item)"
            @mouseenter="activeIndex = index"
          >
            <component :is="iconOf(item)" v-if="iconOf(item)" class="panel-icon" />
            <span class="panel-text">{{ item.displayName || item.name }}</span>
            <span class="panel-hint">{{ item.name }}</span>
          </div>
        </div>

        <template v-else>
          <div class="panel-section" v-if="results.length">
            <div class="panel-title">{{ t('{0} 个结果', results.length) }}</div>
            <div
              v-for="(item, index) in results"
              :key="item.id"
              :class="['panel-item', { active: index === activeIndex }]"
              @click="go(item)"
              @mouseenter="activeIndex = index"
            >
              <component :is="iconOf(item)" v-if="iconOf(item)" class="panel-icon" />
              <span class="panel-text">{{ item.displayName || item.name }}</span>
              <span class="panel-hint">{{ item.url }}</span>
            </div>
          </div>
          <a-empty v-else :description="t('layout.search.empty')" class="panel-empty" />
        </template>

        <div class="panel-footer">{{ t('layout.search.updown') }}</div>
      </div>
    </template>
  </a-popover>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { IconSearch } from '@arco-design/web-vue/es/icon';
import type { MenuItem } from '@newlifex/cube';
import { resolveIconComponent } from '@/utils/icons';
import { t } from '@/utils/i18n';
import { menuTarget, normalizeMenuUrl, quickLinks, searchMenuItems } from '@/utils/menu';

const props = withDefaults(
  defineProps<{
    menus: MenuItem[];
    /** 面板宽度 */
    width?: number;
  }>(),
  { width: 320 },
);

const router = useRouter();
const keyword = ref('');
const open = ref(false);
const activeIndex = ref(0);
const inputRef = ref<{ focus?: () => void } | null>(null);

const quick = computed(() => quickLinks(props.menus));
const results = computed(() => searchMenuItems(props.menus, keyword.value));

watch([keyword, quick, results], () => {
  activeIndex.value = 0;
});

function iconOf(item: MenuItem) {
  return resolveIconComponent((item as { icon?: string }).icon);
}

function go(item: MenuItem) {
  const url = normalizeMenuUrl(item.url);
  if (!url) return;
  if (menuTarget(item) === '_blank') {
    window.open(url, '_blank', 'noopener,noreferrer');
  } else if (/^(https?:)?\/\//i.test(url)) {
    window.location.href = url;
  } else {
    void router.push(url);
  }
  open.value = false;
  keyword.value = '';
}

function currentList(): MenuItem[] {
  return keyword.value.trim() ? results.value : quick.value;
}

function onKeydown(event: KeyboardEvent) {
  const list = currentList();
  if (!list.length) return;
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    activeIndex.value = (activeIndex.value + 1) % list.length;
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    activeIndex.value = (activeIndex.value - 1 + list.length) % list.length;
  } else if (event.key === 'Enter') {
    event.preventDefault();
    const item = list[Math.min(activeIndex.value, list.length - 1)];
    if (item) go(item);
  } else if (event.key === 'Escape') {
    open.value = false;
    (inputRef.value as { blur?: () => void } | null)?.blur?.();
  }
}

function onVisibleChange(visible: boolean) {
  if (!visible) keyword.value = '';
}

// Ctrl+K / ⌘K 聚焦菜单搜索
function onShortcut(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    open.value = true;
    inputRef.value?.focus?.();
  }
}

onMounted(() => window.addEventListener('keydown', onShortcut));
onBeforeUnmount(() => window.removeEventListener('keydown', onShortcut));
</script>

<style scoped>
.search-hint {
  font-size: 11px;
  color: var(--color-text-3);
}
.menu-search-trigger {
  width: 100%;
}
.menu-search-panel {
  max-height: 420px;
  overflow-y: auto;
}
.panel-section {
  padding: 6px 0;
}
.panel-title {
  padding: 4px 12px;
  font-size: 12px;
  color: var(--color-text-3);
}
.panel-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  cursor: pointer;
  font-size: 13px;
}
.panel-item.active {
  background: var(--color-fill-2);
  color: rgb(var(--primary-6));
}
.panel-icon {
  color: var(--color-text-2);
}
.panel-text {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.panel-hint {
  font-size: 11px;
  color: var(--color-text-3);
  max-width: 45%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.panel-empty {
  padding: 16px 0;
}
.panel-footer {
  border-top: 1px solid var(--color-border-2);
  padding: 6px 12px;
  font-size: 11px;
  color: var(--color-text-3);
}
</style>
