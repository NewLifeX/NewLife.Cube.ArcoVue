<template>
  <a-popover trigger="click" position="bl" :disabled="disabled">
    <div class="icon-select">
      <a-input
        :model-value="value ?? ''"
        :disabled="disabled"
        :placeholder="t('选择或输入图标名')"
        allow-clear
        @update:model-value="(v: string) => emit('update:value', v)"
      >
        <template #prefix>
          <component :is="iconComponent" v-if="iconComponent" />
          <icon-apps v-else />
        </template>
      </a-input>
    </div>
    <template #content>
      <div class="icon-grid">
        <button
          v-for="name in icons"
          :key="name"
          type="button"
          class="icon-cell"
          :class="{ active: name === value }"
          :title="name"
          :data-icon="name"
          @click="pick(name)"
        >
          <component :is="resolveIconComponent(name)" />
        </button>
      </div>
    </template>
  </a-popover>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { IconApps } from '@arco-design/web-vue/es/icon';
import { iconOptions, resolveIconComponent } from '@/utils/icons';
import { t } from '@/utils/i18n';

const props = defineProps<{
  value?: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:value', v: string): void;
}>();

const icons = iconOptions();
const iconComponent = computed(() => resolveIconComponent(props.value));

function pick(name: string) {
  emit('update:value', name);
}
</script>

<style scoped>
.icon-select {
  width: 100%;
}
.icon-grid {
  display: grid;
  grid-template-columns: repeat(6, 32px);
  gap: 6px;
  max-height: 200px;
  overflow-y: auto;
}
.icon-cell {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--color-border-2);
  border-radius: 4px;
  background: var(--color-bg-2);
  cursor: pointer;
  color: var(--color-text-1);
}
.icon-cell:hover,
.icon-cell.active {
  border-color: rgb(var(--primary-6));
  color: rgb(var(--primary-6));
}
</style>
