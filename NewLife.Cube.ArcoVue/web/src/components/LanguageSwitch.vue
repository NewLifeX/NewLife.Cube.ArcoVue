<template>
  <a-dropdown v-if="!locked && options.length" trigger="click" @select="onSelect">
    <a-button type="text" class="language-switch" :title="currentLabel">
      <template #icon><icon-language /></template>
    </a-button>
    <template #content>
      <a-doption value="__auto__">跟随系统</a-doption>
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
import { loadLanguage, saveLanguage } from '@/utils/language';

const appStore = useAppStore();

const language = computed(() => appStore.siteConfig?.language ?? null);
const locked = computed(() => !!language.value?.locked);
const options = computed(() => language.value?.options ?? []);

const currentLabel = computed(() => {
  const saved = loadLanguage();
  const current = saved || language.value?.current || language.value?.default || '';
  const hit = options.value.find((item) => item.name === current);
  return hit?.nativeName || current || '语言';
});

function onSelect(value: unknown) {
  const next = String(value ?? '');
  saveLanguage(next === '__auto__' ? '' : next);
  // 菜单、元数据与运行时消息均由服务端按请求语言返回，刷新以重新拉取
  window.location.reload();
}
</script>

<style scoped>
.language-switch {
  font-weight: 500;
}
</style>
