<template>
  <template v-for="item in menus" :key="itemKey(item)">
    <a-sub-menu v-if="item.children?.length" :key="'sub-' + item.id">
      <template #icon>
        <component :is="iconOf(item)" v-if="iconOf(item)" />
        <icon-apps v-else />
      </template>
      <template #title>{{ item.displayName || item.name }}</template>
      <MenuTree :menus="item.children as any[]" />
    </a-sub-menu>
    <a-menu-item v-else :key="itemKey(item)">
      <template #icon>
        <component :is="iconOf(item)" v-if="iconOf(item)" />
        <icon-apps v-else />
      </template>
      {{ item.displayName || item.name }}
      <icon-launch v-if="isNewWindow(item)" class="new-window" />
    </a-menu-item>
  </template>
</template>

<script setup lang="ts">
import type { MenuItem } from '@newlifex/cube';
import { IconApps, IconLaunch } from '@arco-design/web-vue/es/icon';
import { resolveMenuIcon } from '@/utils/icons';
import { normalizeMenuUrl } from '@/utils/menu';

defineOptions({ name: 'MenuTree' });

defineProps<{
  menus: MenuItem[];
}>();

function itemKey(item: MenuItem): string {
  return normalizeMenuUrl(item.url) || `menu-${item.id}`;
}

function iconOf(item: MenuItem): any {
  return resolveMenuIcon(item.url, (item as { icon?: string }).icon);
}

/** `newWindow` 菜单在新窗口打开，加一个外链标记 */
function isNewWindow(item: MenuItem): boolean {
  return (item as { newWindow?: boolean }).newWindow === true;
}
</script>

<style scoped>
.new-window {
  margin-left: 4px;
  font-size: 12px;
  color: var(--color-text-3);
}
</style>
