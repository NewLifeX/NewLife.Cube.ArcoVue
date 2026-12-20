<template>
  <a-card v-if="fields.length" class="search-bar" :bordered="false">
    <a-form :model="model" layout="inline" @submit.prevent="emit('search')">
      <a-form-item
        v-for="field in visibleFields"
        :key="field.name"
        :label="field.displayName || field.name"
        class="search-item"
      >
        <a-tooltip v-if="field.description" :content="field.description" position="top">
          <span class="search-label-tip">?</span>
        </a-tooltip>

        <!-- 用户等大基数关联：远程模糊选择，提交用户编号 -->
        <UserSearchSelect
          v-if="controlOf(field).kind === 'user'"
          :model-value="model[searchKeyOf(field)] as any"
          @update:model-value="(v: any) => setValue(searchKeyOf(field), v)"
        />

        <!-- 其它关联表（SPA-20r）：有 mapProvider 无数据源时远程模糊搜索，提交关联键 -->
        <MapSelect
          v-else-if="controlOf(field).kind === 'map'"
          :model-value="model[searchKeyOf(field)] as any"
          :provider="controlOf(field).provider!"
          @update:model-value="(v: any) => setValue(searchKeyOf(field), v ?? '')"
        />

        <!-- 日期区间 -->
        <a-range-picker
          v-else-if="controlOf(field).kind === 'dateRange'"
          :model-value="rangeValue(field)"
          allow-clear
          show-time
          value-format="YYYY-MM-DD HH:mm:ss"
          style="width: 340px"
          @change="(v: any) => setRange(field, v)"
        />

        <!-- 布尔单选：全部 / 是 / 否 -->
        <a-radio-group
          v-else-if="controlOf(field).kind === 'boolean'"
          :model-value="booleanValue(field)"
          type="button"
          size="small"
          @change="(v: any) => setValue(searchKeyOf(field), v === '' ? '' : v === true || v === 'true')"
        >
          <a-radio value="">{{ t('全部') }}</a-radio>
          <a-radio :value="true">{{ t('是') }}</a-radio>
          <a-radio :value="false">{{ t('否') }}</a-radio>
        </a-radio-group>

        <!-- 数值区间 -->
        <a-input-group v-else-if="controlOf(field).kind === 'numberRange'" compact>
          <a-input-number
            :model-value="numberOrUndefined(model[searchKeyOf(field)])"
            :placeholder="t('开始')"
            :hide-button="true"
            style="width: 110px"
            @update:model-value="(v: any) => setValue(searchKeyOf(field), v ?? '')"
          />
          <a-input-number
            :model-value="numberOrUndefined(model[(field as any).end])"
            :placeholder="t('结束')"
            :hide-button="true"
            style="width: 110px"
            @update:model-value="(v: any) => setValue((field as any).end, v ?? '')"
          />
        </a-input-group>

        <!-- 下拉（数据源 / 值集 / 枚举），支持多选 -->
        <a-select
          v-else-if="controlOf(field).kind === 'select'"
          :model-value="selectValue(field) as any"
          :allow-clear="true"
          :multiple="controlOf(field).multiple"
          :placeholder="searchPlaceholder(field)"
          :loading="loadingOptions[field.name] === true"
          :max-tag-count="1"
          style="min-width: 160px; max-width: 240px"
          @change="(v: any) => setSelect(field, v)"
        >
          <a-option v-for="opt in optionsOf(field)" :key="String(opt.value)" :value="opt.value" :label="opt.label" />
        </a-select>

        <!-- 地区级联 -->
        <div v-else-if="controlOf(field).kind === 'area'" class="search-area">
          <a-select
            v-for="(levelOptions, level) in areaState(field).options"
            :key="level"
            :model-value="areaState(field).path[level] ?? ''"
            :allow-clear="true"
            :placeholder="level === 0 ? t('省份') : t('下级')"
            style="width: 96px; margin-right: 4px"
            @change="(v: any) => onAreaChange(field, level, v)"
          >
            <a-option v-for="opt in levelOptions" :key="opt.id" :value="opt.id" :label="opt.name" />
          </a-select>
        </div>

        <!-- 其它文本 -->
        <a-input
          v-else
          :model-value="textValue(searchKeyOf(field))"
          :placeholder="searchPlaceholder(field)"
          allow-clear
          style="width: 180px"
          @update:model-value="(v: string) => setValue(searchKeyOf(field), v)"
          @press-enter="emit('search')"
        />
      </a-form-item>

      <a-form-item class="search-actions">
        <a-space>
          <!-- 关键字是最后一个查询项：紧邻搜索按钮、无标签 -->
          <a-input
            v-if="keywordField"
            :model-value="textValue(keywordName)"
            :placeholder="t('请输入关键字')"
            allow-clear
            class="search-keyword"
            @update:model-value="(v: string) => setValue(keywordName, v)"
            @press-enter="emit('search')"
          />
          <a-button type="primary" :loading="loading" @click="emit('search')">
            <template #icon><icon-search /></template>
            {{ t('搜索') }}
          </a-button>
          <a-button @click="resetAll">{{ t('重置') }}</a-button>
          <a-link v-if="fields.length > collapseAt" @click="expanded = !expanded">
            {{ expanded ? t('收起') : `展开（${fields.length - collapseAt}）` }}
          </a-link>
        </a-space>
      </a-form-item>
    </a-form>
  </a-card>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import type { AreaOption, DataField } from '@newlifex/cube';
import { createAreaCascade } from '@newlifex/cube';
import { IconSearch } from '@arco-design/web-vue/es/icon';
import cubeApi from '@/api';
import MapSelect from '@/components/MapSelect.vue';
import UserSearchSelect from '@/components/UserSearchSelect.vue';
import { createLovLoader, optionsFromDataSource, type LovOption } from '@/utils/lov';
import { isKeywordField, resolveSearchControl, searchKeyOf, searchPlaceholder, type SearchControlInfo } from '@/utils/search';
import { t } from '@/utils/i18n';

const model = defineModel<Record<string, unknown>>({ required: true });

const emit = defineEmits<{
  (e: 'search'): void;
  (e: 'reset'): void;
}>();

/** 超过 6 个条件时折叠，保留“展开/收起”状态文案 */
const collapseAt = 6;
const expanded = ref(false);

const lovLoader = createLovLoader(cubeApi.client);
const lovOptions = reactive<Record<string, LovOption[]>>({});
const loadingOptions = reactive<Record<string, boolean>>({});
const areaStates = reactive<Record<string, { options: AreaOption[][]; path: number[] }>>({});
const areaCascades = new Map<string, ReturnType<typeof createAreaCascade>>();

// props 在 <script setup> 中需显式声明变量才能被 computed 使用
const props = defineProps<{ fields: DataField[]; loading?: boolean }>();

/** 关键字查询项（kind=keyword）：最后一个查询项，紧邻搜索按钮且无标签 */
const keywordField = computed(() => props.fields.find((field) => isKeywordField(field)));
const keywordName = computed(() => (keywordField.value ? searchKeyOf(keywordField.value) : 'q'));
/** 可渲染的条件字段：无数据源无映射的纯数值列按约定整条不渲染（SPA-20r） */
const conditionFields = computed(() =>
  props.fields.filter((field) => !isKeywordField(field) && controlOf(field).kind !== 'hidden'),
);

const visibleFields = computed(() => {
  const fields = conditionFields.value;
  return expanded.value ? fields : fields.slice(0, collapseAt);
});

// 页面切换后字段会变化，需为新字段加载值集/初始化地区
watch(
  () => props.fields,
  (fields) => {
    for (const field of fields ?? []) {
      const kind = controlOf(field).kind;
      if (kind === 'select' && field.lovCode) void loadOptions(field);
      else if (kind === 'area') void initArea(field);
    }
  },
);

/**
 * 搜索控件判定（SPA-20r）：外键先判关联再加区间。
 *
 * 采用搜索控件解析的单一真理源 `resolveSearchControl`，模板只按 kind 分支渲染；
 * `hidden` 的字段已在上游过滤，`map` 走关联表远程选择，不会退化成数字区间。
 */
function controlOf(field: DataField): SearchControlInfo {
  return resolveSearchControl(field);
}

function textValue(key: string): string {
  const value = model.value[key];
  if (Array.isArray(value)) return value.join(',');
  return value === null || value === undefined ? '' : String(value);
}

function numberOrUndefined(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const n = Number(value);
  return Number.isNaN(n) ? undefined : n;
}

function booleanValue(field: DataField): '' | boolean {
  const value = model.value[searchKeyOf(field)];
  if (value === true || value === 'true' || value === 1 || value === '1') return true;
  if (value === false || value === 'false' || value === 0 || value === '0') return false;
  return '';
}

function optionsOf(field: DataField): LovOption[] {
  if (lovOptions[field.name]?.length) return lovOptions[field.name];
  return optionsFromDataSource(field.dataSource);
}

function selectValue(field: DataField): unknown {
  const value = model.value[searchKeyOf(field)];
  if (controlOf(field).multiple) {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string' && value) return value.split(',').filter(Boolean);
    return [];
  }
  return value === null || value === undefined || value === '' ? undefined : value;
}

function setSelect(field: DataField, value: unknown) {
  if (controlOf(field).multiple) {
    const list = Array.isArray(value) ? value.map(String) : [];
    model.value[searchKeyOf(field)] = list.join(',');
    return;
  }
  model.value[searchKeyOf(field)] = castOptionValue(field, value);
}

/** 数据源键为数字时按数值提交，避免后端枚举解析失败 */
function castOptionValue(field: DataField, value: unknown): unknown {
  if (value === null || value === undefined || value === '') return '';
  const numeric = field.dataSource && Object.keys(field.dataSource).length > 0 && Object.keys(field.dataSource).every((key) => /^-?\d+$/.test(key));
  return numeric ? Number(value) : value;
}

function setValue(key: string, value: unknown) {
  model.value[key] = value;
}

function rangeValue(field: DataField & { end?: string }): [string, string] | undefined {
  const start = model.value[searchKeyOf(field)];
  const end = field.end ? model.value[field.end] : undefined;
  if (!start && !end) return undefined;
  return [String(start ?? ''), String(end ?? '')];
}

function setRange(field: DataField & { end?: string }, value: unknown) {
  const pair = Array.isArray(value) ? value : [];
  model.value[searchKeyOf(field)] = pair[0] ?? '';
  if (field.end) model.value[field.end] = pair[1] ?? '';
}

// ── 地区级联 ──
function areaState(field: DataField) {
  if (!areaStates[field.name]) areaStates[field.name] = { options: [], path: [] };
  return areaStates[field.name];
}

async function initArea(field: DataField) {
  let cascade = areaCascades.get(field.name);
  if (!cascade) {
    cascade = createAreaCascade(cubeApi.area, Number(field.props?.areaLevel ?? 3) || 3);
    areaCascades.set(field.name, cascade);
  }
  const state = await cascade.init(Number(model.value[searchKeyOf(field)] ?? 0) || 0);
  areaStates[field.name] = { options: state.options, path: state.path };
}

async function onAreaChange(field: DataField, level: number, value: unknown) {
  const cascade = areaCascades.get(field.name);
  if (!cascade) return;
  const state = await cascade.selectLevel(level, value === '' || value == null ? null : Number(value));
  areaStates[field.name] = { options: state.options, path: state.path };
  model.value[searchKeyOf(field)] = state.value ?? '';
}

// ── 值集加载 ──
async function loadOptions(field: DataField) {
  if (!field.lovCode || (field.dataSource && Object.keys(field.dataSource).length)) return;
  loadingOptions[field.name] = true;
  try {
    lovOptions[field.name] = await lovLoader.load(field);
  } finally {
    loadingOptions[field.name] = false;
  }
}

function resetAll() {
  for (const field of props.fields) {
    delete model.value[searchKeyOf(field)];
    const end = (field as DataField & { end?: string }).end;
    if (end) delete model.value[end];
  }
  emit('reset');
}

onMounted(() => {
  for (const field of props.fields) {
    const kind = controlOf(field).kind;
    if (kind === 'select' && field.lovCode) void loadOptions(field);
    if (kind === 'area') void initArea(field);
  }
});
</script>

<style scoped>
.search-bar {
  margin-bottom: 16px;
}
.search-keyword {
  width: 220px;
}
.search-item {
  margin-bottom: 10px;
}
.search-label-tip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  margin-right: 4px;
  border-radius: 50%;
  border: 1px solid var(--color-border-3);
  color: var(--color-text-3);
  font-size: 10px;
  cursor: help;
}
.search-area {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
}
.search-actions {
  margin-left: auto;
}
@media (max-width: 767px) {
  .search-keyword,
  .search-bar :deep(.arco-input-wrapper) {
    width: 100%;
  }
  .search-actions {
    margin-left: 0;
  }
}
</style>
