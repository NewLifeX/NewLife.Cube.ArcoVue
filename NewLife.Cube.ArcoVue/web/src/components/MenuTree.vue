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
    </a-menu-item>
  </template>
</template>

<script setup lang="ts">
import type { MenuItem } from '@newlifex/cube';
import { IconApps } from '@arco-design/web-vue/es/icon';
import { resolveIconComponent } from '@/utils/icons';

defineOptions({ name: 'MenuTree' });

defineProps<{
  menus: MenuItem[];
}>();

function itemKey(item: MenuItem): string {
  return item.url || `menu-${item.id}`;
}

function iconOf(item: MenuItem): any {
  return resolveIconComponent((item as { icon?: string }).icon);
}
</script>
