<template>
  <div class="rich-text-field">
    <a-tabs v-model:active-key="tab" size="small">
      <a-tab-pane key="edit" :title="isMarkdown ? 'Markdown' : 'HTML'" />
      <a-tab-pane key="preview" :title="t('预览')" />
    </a-tabs>
    <a-textarea
      v-if="tab === 'edit'"
      :model-value="String(value ?? '')"
      :disabled="disabled"
      :placeholder="t('请输入{0}', label ?? '')"
      :auto-size="{ minRows: 6, maxRows: 14 }"
      @update:model-value="(v: string) => emit('update:value', v)"
    />
    <div v-else class="rich-preview" v-html="previewHtml"></div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { renderMarkdown } from '@/utils/markdown';
import { sanitizeHtml } from '@/utils/xss';
import { t } from '@/utils/i18n';

const props = defineProps<{
  value?: unknown;
  label?: string;
  disabled?: boolean;
  /** markdown 或 html */
  mode?: 'markdown' | 'html';
}>();

const emit = defineEmits<{
  (e: 'update:value', v: string): void;
}>();

const tab = ref('edit');
const isMarkdown = computed(() => props.mode === 'markdown');
const previewHtml = computed(() => {
  const text = props.value ?? '';
  if (!text) return `<span class="rich-empty">${t('暂无内容')}</span>`;
  // Markdown 渲染前已转义 HTML；HTML 模式必须先清理脚本与事件属性
  return isMarkdown.value ? renderMarkdown(text) : sanitizeHtml(text);
});
</script>

<style scoped>
.rich-text-field {
  width: 100%;
}
.rich-preview {
  min-height: 96px;
  padding: 12px;
  border: 1px solid var(--color-border-2);
  border-radius: 4px;
  background: var(--color-fill-1);
  overflow: auto;
}
.rich-preview :deep(img) {
  max-width: 100%;
}
.rich-empty {
  color: var(--color-text-3);
}
</style>
