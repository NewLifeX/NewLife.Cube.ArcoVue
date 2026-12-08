<template>
  <!-- 地区级联（ItemType=area/area1~4）：按层级渲染多级下拉，提交最后一级编号 -->
  <div v-if="widget === 'area'" class="field-area">
    <a-select
      v-for="(levelOptions, level) in areaOptions"
      :key="level"
      :model-value="areaPath[level] ?? ''"
      :allow-clear="true"
      :disabled="disabled"
      :placeholder="level === 0 ? t('请选择省份') : t('请选择下级')"
      style="width: 100%; margin-bottom: 4px"
      @change="(v: any) => onAreaChange(level, v)"
    >
      <a-option v-for="opt in levelOptions" :key="opt.id" :value="opt.id" :label="opt.name" />
    </a-select>
  </div>

  <!-- 时长（ItemType=TimeSpan）：时:分:秒，对外仍是原始存储值 -->
  <div v-else-if="widget === 'timeSpan'" class="field-timespan">
    <a-input-number
      v-for="(part, index) in spanPartsList"
      :key="index"
      :model-value="part.value"
      :max="part.max"
      :precision="part.precision"
      :disabled="disabled"
      :placeholder="part.placeholder"
      style="width: 88px"
      @change="(v: any) => onSpanChange(index, v)"
      @update:model-value="(v: any) => onSpanChange(index, v)"
    />
  </div>

  <!-- Cron 表达式（SPA-34r）：itemType=cron 用六段编辑器，不用纯文本框 -->
  <CronEditor
    v-else-if="isCronField"
    :model-value="value == null ? '' : String(value)"
    :disabled="disabled"
    @update:model-value="(v: string) => emit('update:value', v)"
  />

  <a-switch
    v-else-if="widget === 'switch'"
    :model-value="!!value"
    :disabled="disabled"
    @update:model-value="(v: any) => emit('update:value', !!v)"
  />

  <LovSelect
    v-else-if="isLovWidget"
    :field="field"
    :value="value"
    :disabled="disabled"
    :parent-value="parentValue"
    @update:value="(v) => emit('update:value', v)"
  />

  <a-input-number
    v-else-if="widget === 'number' || widget === 'mapInput'"
    :model-value="toNumber(value)"
    :precision="precisionOf"
    :disabled="disabled"
    :placeholder="t('请输入{0}', label)"
    style="width: 100%"
    @update:model-value="(v: any) => emit('update:value', v ?? '')"
  />

  <a-date-picker
    v-else-if="widget === 'datetime' || widget === 'date'"
    :model-value="dateValue"
    :show-time="widget === 'datetime'"
    :value-format="widget === 'datetime' ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD'"
    :disabled="disabled"
    :placeholder="t('请选择{0}', label)"
    :allow-clear="true"
    style="width: 100%"
    @change="(v: any) => emit('update:value', v ?? '')"
  />

  <a-time-picker
    v-else-if="widget === 'time'"
    :model-value="value ?? ''"
    value-format="HH:mm:ss"
    :disabled="disabled"
    :placeholder="t('请选择{0}', label)"
    :allow-clear="true"
    style="width: 100%"
    @change="(v: any) => emit('update:value', v ?? '')"
  />

  <RichTextField
    v-else-if="widget === 'html' || widget === 'markdown'"
    :value="value"
    :label="label"
    :mode="widget === 'markdown' ? 'markdown' : 'html'"
    :disabled="disabled"
    @update:value="(v) => emit('update:value', v)"
  />

  <JsonField v-else-if="widget === 'json'" :value="value" :disabled="disabled" @update:value="(v) => emit('update:value', v)" />

  <a-textarea
    v-else-if="widget === 'textarea' || widget === 'code'"
    :model-value="value ?? ''"
    :disabled="disabled"
    :placeholder="t('请输入{0}', label)"
    :auto-size="{ minRows: 3 }"
    @update:model-value="(v: string) => emit('update:value', v)"
  />

  <a-input-password
    v-else-if="widget === 'password'"
    :model-value="value ?? ''"
    :disabled="disabled"
    :placeholder="t('请输入{0}', label)"
    allow-clear
    @update:model-value="(v: string) => emit('update:value', v)"
  />

  <div v-else-if="widget === 'color'" class="field-color">
    <a-color-picker
      :model-value="String(value ?? '#165dff')"
      :disabled="disabled"
      @change="(v: string) => emit('update:value', v)"
    />
    <a-input
      :model-value="value ?? ''"
      :disabled="disabled"
      :placeholder="t('请输入颜色值，如 #1677ff')"
      allow-clear
      @update:model-value="(v: string) => emit('update:value', v)"
    />
  </div>

  <IconSelect
    v-else-if="widget === 'icon'"
    :value="String(value ?? '')"
    :disabled="disabled"
    @update:value="(v) => emit('update:value', v)"
  />

  <!-- 图片 / 附件：支持上传与地址手填 -->
  <UploadField
    v-else-if="widget === 'image' || widget === 'file'"
    :field="field"
    :value="value"
    :disabled="disabled"
    :upload-type="uploadType"
    :record-id="recordId"
    @update:value="(v) => emit('update:value', v)"
  />

  <a-link v-else-if="widget === 'link' && field.url" :href="field.url" :target="field.target || '_self'">
    {{ field.text || value || field.url }}
  </a-link>

  <span v-else-if="widget === 'readonly'" class="field-readonly">{{ value ?? '-' }}</span>

  <a-input
    v-else
    :model-value="value ?? ''"
    :disabled="disabled"
    :type="inputType as 'text'"
    :placeholder="t('请输入{0}', label)"
    allow-clear
    @update:model-value="(v: string) => emit('update:value', v)"
  />
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import type { AreaOption, DataField, TimeSpanParts, TimeSpanUnit } from '@newlifex/cube';
import {
  createAreaCascade,
  joinTimeSpan,
  resolveWidget,
  splitTimeSpan,
  timeSpanUnitOfDescription,
} from '@newlifex/cube';
import cubeApi from '@/api';
import CronEditor from '@/components/CronEditor.vue';
import IconSelect from '@/components/IconSelect.vue';
import JsonField from '@/components/JsonField.vue';
import LovSelect from '@/components/LovSelect.vue';
import RichTextField from '@/components/RichTextField.vue';
import UploadField from '@/components/UploadField.vue';
import { itemTypeOf } from '@/utils/fieldMeta';
import { t } from '@/utils/i18n';

const props = defineProps<{
  field: DataField;
  value?: any;
  disabled?: boolean;
  /** 实体路径（上传接口使用） */
  uploadType?: string;
  /** 主记录主键（编辑时关联附件） */
  recordId?: number | string;
  /** 级联父字段当前值（枚举子字典过滤） */
  parentValue?: unknown;
}>();

const emit = defineEmits<{
  (e: 'update:value', v: any): void;
}>();

const mapping = computed(() => resolveWidget(props.field));
const widget = computed(() => mapping.value.widget);
const label = computed(() => props.field.displayName || props.field.name);

const isLovWidget = computed(() => ['select', 'lov', 'lovMulti', 'mapSelect'].includes(widget.value));

/** 后端把 Cron 字段标记为 itemType=cron（共享包控件推断尚未覆盖该类型） */
const isCronField = computed(() => itemTypeOf(props.field) === 'cron');

/** 输入框原生类型：邮箱/电话/网址用浏览器校验，其余文本 */
const inputType = computed(() => {
  switch (widget.value) {
    case 'email':
      return 'email';
    case 'phone':
      return 'tel';
    case 'url':
      return 'url';
    default:
      return 'text';
  }
});

/** 数值精度：Decimal 使用 scale，整数固定 0，浮点不限制 */
const precisionOf = computed(() => {
  const type = (props.field.typeName ?? '').toLowerCase();
  if (type === 'decimal') return Number(props.field.scale ?? 0);
  if (type === 'double' || type === 'single' || type === 'float') return undefined;
  return 0;
});

function toNumber(v: any): number | undefined {
  if (v === null || v === undefined || v === '') return undefined;
  const n = Number(v);
  return Number.isNaN(n) ? undefined : n;
}

/** 日期值：仅保留字符串，避免 Arco 组件内部对象与后端格式不一致 */
const dateValue = computed(() => (props.value == null || props.value === '' ? undefined : String(props.value)));

// ── 时长 ──
const spanUnit = computed<TimeSpanUnit>(
  () => (mapping.value.props?.unit as TimeSpanUnit) ?? timeSpanUnitOfDescription(props.field.description),
);
const spanParts = ref<TimeSpanParts>(splitTimeSpan(props.value, spanUnit.value));
/** 原始值为空时保持三格空置，避免“看起来已填 0 实际未提交” */
const spanBlank = ref(props.value === null || props.value === undefined || props.value === '');
watch(
  () => props.value,
  (v) => {
    spanBlank.value = v === null || v === undefined || v === '';
    spanParts.value = splitTimeSpan(v, spanUnit.value);
  },
);

const spanPartsList = computed(() => [
  { value: spanBlank.value ? undefined : spanParts.value.hours, max: undefined, precision: 0, placeholder: t('时') },
  { value: spanBlank.value ? undefined : spanParts.value.minutes, max: 59, precision: 0, placeholder: t('分') },
  {
    value: spanBlank.value ? undefined : spanParts.value.seconds,
    max: 59,
    precision: spanUnit.value === 'milliseconds' ? 3 : 0,
    placeholder: t('秒'),
  },
]);

const SPAN_KEYS: (keyof TimeSpanParts)[] = ['hours', 'minutes', 'seconds'];

function onSpanChange(index: number, v: any) {
  const next = { ...spanParts.value, [SPAN_KEYS[index]]: Number(v ?? 0) || 0 };
  spanParts.value = next;
  emit('update:value', joinTimeSpan(next, spanUnit.value));
}

// ── 地区级联 ──
const areaOptions = ref<AreaOption[][]>([]);
const areaPath = ref<number[]>([]);
let areaCascade: ReturnType<typeof createAreaCascade> | null = null;

function applyArea(state: { options: AreaOption[][]; path: number[] }) {
  areaOptions.value = state.options;
  areaPath.value = state.path;
}

async function initArea(value: any) {
  areaCascade ??= createAreaCascade(cubeApi.area, Number(mapping.value.props?.areaLevel ?? 3) || 3);
  applyArea(await areaCascade.init(toNumber(value) ?? 0));
}

async function onAreaChange(level: number, v: any) {
  if (!areaCascade) return;
  const state = await areaCascade.selectLevel(level, v === '' || v == null ? null : Number(v));
  applyArea(state);
  emit('update:value', state.value ?? '');
}

onMounted(() => {
  if (widget.value === 'area') void initArea(props.value);
});

watch(
  () => props.value,
  (v) => {
    if (widget.value !== 'area' || !areaCascade) return;
    const current = areaCascade.snapshot.value;
    if (Number(v ?? 0) !== Number(current ?? 0)) void initArea(v);
  },
);
</script>

<style scoped>
.field-timespan {
  display: flex;
  gap: 6px;
}

.field-color {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.field-readonly {
  color: var(--color-text-3);
}

.field-area {
  width: 100%;
}
</style>
