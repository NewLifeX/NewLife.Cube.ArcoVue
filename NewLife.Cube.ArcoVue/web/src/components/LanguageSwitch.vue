<template>
  <a-dropdown v-if="!locked" trigger="click" @select="onSelect">
    <a-button type="text" class="language-switch" :title="currentLabel" :aria-label="currentLabel">
      <template #icon><icon-language /></template>
    </a-button>
    <template #content>
      <a-doption value="__auto__">{{ t('layout.language.auto') }}</a-doption>
      <a-doption v-for="item in options" :key="item.name" :value="item.name">
        {{ item.nativeName || item.englishName || item.name }}
      </a-doption>
    </template>
  </a-dropdown>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { IconLanguage } from '@arco-design/web-vue/es/icon';
import { useAppStore } from '@/stores/app';
import { t } from '@/utils/i18n';
import { applyLanguage, loadLanguage, saveLanguage } from '@/utils/language';

const appStore = useAppStore();

const language = computed(() => appStore.siteConfig?.language ?? null);
const locked = computed(() => !!language.value?.locked || language.value?.allowSwitch === false);

/** 站点未下发语言列表时给出与共享包一致的 11 语兜底 */
const FALLBACK_LANGUAGES: Array<{ name: string; nativeName?: string; englishName?: string }> = [
  { name: 'zh-CN', nativeName: t('简体中文') },
  { name: 'zh-TW', nativeName: t('繁體中文') },
  { name: 'en-US', nativeName: 'English' },
  { name: 'ja-JP', nativeName: t('日本語') },
  { name: 'ko-KR', nativeName: '한국어' },
  { name: 'de-DE', nativeName: 'Deutsch' },
  { name: 'fr-FR', nativeName: 'Français' },
  { name: 'es-ES', nativeName: 'Español' },
  { name: 'pt-BR', nativeName: 'Português' },
  { name: 'ru-RU', nativeName: 'Русский' },
  { name: 'ar-SA', nativeName: 'العربية' },
];

const options = computed(() => {
  const list = language.value?.options ?? [];
  return list.length ? list : FALLBACK_LANGUAGES;
});

const currentLabel = computed(() => {
  const saved = loadLanguage();
  const current = saved || language.value?.current || language.value?.default || '';
  const hit = options.value.find((item) => item.name === current);
  return hit?.nativeName || current || t('语言');
});

function onSelect(value: unknown) {
  const next = String(value ?? '');
  const language = next === '__auto__' ? '' : next;
  saveLanguage(language);
  // 立即同步 html lang/dir，再刷新以重新拉取菜单/元数据（服务端按 Accept-Language 下发）
  applyLanguage(language || undefined);
  window.location.reload();
}
</script>

<style scoped>
.language-switch {
  font-weight: 500;
}
</style>
