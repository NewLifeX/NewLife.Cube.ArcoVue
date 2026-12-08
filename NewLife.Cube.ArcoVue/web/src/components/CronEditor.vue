<script setup lang="ts">
/**
 * Cron 表达式编辑器（SPA-34r）。
 *
 * 后端把 Cron 字段标记为 `itemType=cron`，FieldInput 直接复用本组件。
 * 三种用法叠加：常用模板一键套用、六段（秒 分 时 日 月 周）逐段输入、把当前表达式翻译成人话；
 * 星期允许 MON 等英文缩写，提交前统一归一为数字；段数不足时给出提示（不阻断提交其它字段）。
 */
import { computed, ref, watch } from 'vue';
import { CRON_RANGES, CRON_SEGMENTS, cronSegments, describeCron, isCompleteCron, joinCron, normalizeCronWeek } from '@/utils/cron';
import { t } from '@/utils/i18n';

const props = withDefaults(
  defineProps<{
    modelValue?: string | null;
    disabled?: boolean;
    placeholder?: string;
  }>(),
  { modelValue: '', disabled: false, placeholder: '' },
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

/** 常用模板：词条键 → 六段表达式 */
const PRESETS: Array<{ key: string; value: string }> = [
  { key: 'cron.presetEveryMinute', value: '* * * * * *' },
  { key: 'cron.presetEvery5Minutes', value: '0 */5 * * * *' },
  { key: 'cron.presetEveryHour', value: '0 0 * * * *' },
  { key: 'cron.presetEveryDay9', value: '0 0 9 * * *' },
  { key: 'cron.presetWorkday9', value: '0 0 9 ? * 1-5' },
  { key: 'cron.presetMonday9', value: '0 0 9 ? * 1' },
  { key: 'cron.presetMonthly1', value: '0 0 0 1 * *' },
];

/** 组件内文本：外部值变化时同步，输入时立即回显 */
const text = ref(String(props.modelValue ?? ''));

watch(
  () => props.modelValue,
  (value) => {
    const next = String(value ?? '');
    if (next !== text.value) text.value = next;
  },
);

const segments = computed(() => cronSegments(text.value));
const complete = computed(() => isCompleteCron(text.value));
const summary = computed(() => describeCron(text.value));
const hasValue = computed(() => text.value.trim() !== '');

/** 段内输入时不打断用户：保留原始写法，只把边界空白清掉 */
function onSegmentInput(index: number, value: string) {
  const parts = [...segments.value];
  parts[index] = String(value ?? '').trim();
  const next = joinCron(parts);
  text.value = next;
  emit('update:modelValue', next);
}

/** 星期缩写（MON 等）在输入过程中允许存在，提交时由 buildSubmitData 统一归一 */
function onRawInput(value: string) {
  const next = String(value ?? '');
  text.value = next;
  emit('update:modelValue', next);
}

function applyPreset(value: string) {
  if (props.disabled) return;
  const next = normalizeCronWeek(value);
  text.value = next;
  emit('update:modelValue', next);
}
</script>

<template>
  <div class="cron-editor" :class="{ 'is-disabled': disabled }" data-testid="cron-editor">
    <!-- 常用模板一键套用 -->
    <div class="cron-presets">
      <a-tag
        v-for="preset in PRESETS"
        :key="preset.value"
        class="cron-preset"
        :color="normalizeCronWeek(text.trim()) === normalizeCronWeek(preset.value) ? 'arcoblue' : 'gray'"
        checkable
        :data-testid="'cron-preset-' + preset.key"
        @click="applyPreset(preset.value)"
      >
        {{ t(preset.key) }}
      </a-tag>
    </div>

    <!-- 六段分段输入：秒 分 时 日 月 周 -->
    <div class="cron-segments">
      <div v-for="(name, index) in CRON_SEGMENTS" :key="name" class="cron-segment">
        <label>{{ t(`cron.seg.${name}`) }}</label>
        <a-input
          :model-value="segments[index]"
          :disabled="disabled"
          :placeholder="CRON_RANGES[name]"
          size="mini"
          :data-testid="'cron-seg-' + name"
          @update:model-value="(v: string) => onSegmentInput(index, v)"
        />
      </div>
    </div>

    <!-- 原始表达式：既可手改，也能粘贴 -->
    <a-input
      :model-value="text"
      :disabled="disabled"
      :placeholder="placeholder || t('cron.placeholder')"
      class="cron-raw"
      :data-testid="'cron-raw'"
      @update:model-value="(v: string) => onRawInput(v)"
    >
      <template #prefix>{{ t('cron.expression') }}</template>
    </a-input>

    <p v-if="summary" class="cron-summary" data-testid="cron-summary">{{ summary }}</p>
    <p v-else-if="hasValue && !complete" class="cron-warning" data-testid="cron-incomplete">{{ t('cron.incomplete') }}</p>
  </div>
</template>

<style scoped>
.cron-editor {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.cron-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.cron-preset {
  cursor: pointer;
}

.cron-segments {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 6px;
}

.cron-segment {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.cron-segment label {
  color: var(--color-text-3);
  font-size: 12px;
}

.cron-summary {
  margin: 0;
  color: var(--color-text-2);
  font-size: 12px;
}

.cron-warning {
  margin: 0;
  color: rgb(var(--warning-6));
  font-size: 12px;
}

.is-disabled .cron-preset {
  cursor: not-allowed;
  opacity: 0.6;
}

@media (max-width: 720px) {
  .cron-segments {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
