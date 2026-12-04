<template>
  <div class="json-field">
    <a-textarea
      :model-value="String(value ?? '')"
      :disabled="disabled"
      :placeholder="t('请输入 JSON')"
      :auto-size="{ minRows: 5, maxRows: 14 }"
      @update:model-value="onInput"
    />
    <div class="json-actions">
      <a-space>
        <a-button size="mini" :disabled="disabled" @click="formatJson">{{ t('格式化') }}</a-button>
        <a-button size="mini" :disabled="disabled" @click="compressJson">{{ t('压缩') }}</a-button>
      </a-space>
      <span v-if="error" class="json-error">{{ error }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { t } from '@/utils/i18n';

const props = defineProps<{
  value?: unknown;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:value', v: string): void;
}>();

const error = ref('');

function parse(): unknown {
  const text = String(props.value ?? '').trim();
  if (!text) return undefined;
  try {
    const parsed = JSON.parse(text);
    error.value = '';
    return parsed;
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : t('JSON 格式不正确');
    return undefined;
  }
}

function onInput(text: string) {
  emit('update:value', text);
  const trimmed = text.trim();
  if (!trimmed) {
    error.value = '';
    return;
  }
  try {
    JSON.parse(trimmed);
    error.value = '';
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : t('JSON 格式不正确');
  }
}

function formatJson() {
  const parsed = parse();
  if (parsed !== undefined) emit('update:value', JSON.stringify(parsed, null, 2));
}

function compressJson() {
  const parsed = parse();
  if (parsed !== undefined) emit('update:value', JSON.stringify(parsed));
}
</script>

<style scoped>
.json-field {
  width: 100%;
}
.json-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 4px;
}
.json-error {
  color: rgb(var(--danger-6));
  font-size: 12px;
}
</style>
