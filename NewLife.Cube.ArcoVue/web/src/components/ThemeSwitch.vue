<template>
  <a-dropdown trigger="click" @select="onSelect">
    <a-button type="text" :title="t('layout.theme')" :aria-label="t('layout.theme')">
      <template #icon>
        <icon-sun v-if="appStore.darkMode" />
        <icon-moon v-else />
      </template>
    </a-button>
    <template #content>
      <a-dgroup :title="t('layout.theme')">
        <a-doption value="theme:light" :disabled="appStore.themeMode === 'light'">
          {{ t('layout.theme.light') }}
        </a-doption>
        <a-doption value="theme:dark" :disabled="appStore.themeMode === 'dark'">
          {{ t('layout.theme.dark') }}
        </a-doption>
        <a-doption value="theme:auto" :disabled="appStore.themeMode === 'auto'">
          {{ t('layout.theme.auto') }}
        </a-doption>
      </a-dgroup>
      <a-dgroup :title="t('layout.layout')">
        <a-doption value="layout:side" :disabled="appStore.layoutMode === 'side'">
          {{ t('layout.layout.side') }}
        </a-doption>
        <a-doption value="layout:top" :disabled="appStore.layoutMode === 'top'">
          {{ t('layout.layout.top') }}
        </a-doption>
        <a-doption value="layout:mix" :disabled="appStore.layoutMode === 'mix'">
          {{ t('layout.layout.mix') }}
        </a-doption>
      </a-dgroup>
    </template>
  </a-dropdown>
</template>

<script setup lang="ts">
import { IconMoon, IconSun } from '@arco-design/web-vue/es/icon';
import { useAppStore } from '@/stores/app';
import { t } from '@/utils/i18n';
import type { LayoutMode, ThemeMode } from '@/utils/theme';

const appStore = useAppStore();

function onSelect(value: unknown) {
  const text = String(value ?? '');
  if (text.startsWith('theme:')) appStore.setThemeMode(text.slice(6) as ThemeMode);
  else if (text.startsWith('layout:')) appStore.setLayoutMode(text.slice(7) as LayoutMode);
}
</script>
