<script setup lang="ts">
/**
 * 关联表远程模糊选择（SPA-20r）。
 *
 * 外键关联表很大（用户、海量租户）时后端不下发 `dataSource`，只给 `mapProvider`
 * （entity/key/display/table）。此时不能预加载全量选项，也不能退化成数字区间，
 * 而是按关键字远程检索，提交关联键：
 * - 用户实体：`/Cube/UserSearch?key=`，按用户名/昵称/手机号模糊匹配；
 * - 其它实体：`/api/Admin/{entity}?q=` 取前 20 条，显示字段取 `mapProvider.display`。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import cubeApi from '@/api';
import { t } from '@/utils/i18n';
import type { MapProviderMeta } from '@/utils/fieldMeta';
import { readEntityRows, toRemoteOption, type RemoteOption } from '@/utils/remoteSearch';

/** 远程检索条数上限 */
const PAGE_SIZE = 20;

const props = withDefaults(
  defineProps<{
    modelValue?: number | string | null;
    provider: MapProviderMeta;
    placeholder?: string;
    disabled?: boolean;
    /** 下拉宽度，默认沿用搜索区宽度 */
    width?: string;
  }>(),
  { modelValue: undefined, placeholder: '', disabled: false, width: '180px' },
);

const emit = defineEmits<{
  'update:modelValue': [value: number | string | undefined];
}>();

interface Option extends RemoteOption {}

const options = ref<Option[]>([]);
const loading = ref(false);
let timer: ReturnType<typeof setTimeout> | null = null;
let seq = 0;

/** 用户实体走专用模糊检索接口 */
function isUserEntity(): boolean {
  return String(props.provider?.entity ?? '').toLowerCase() === 'user';
}

/**
 * 关联表列表接口。
 *
 * 实测结论（admin 登录，主仓后端）：`/api/Tenant?q=` → **404**（ApiPrefixRewriteMiddleware 去掉 /api 后
 * 是 `/Tenant`，没有该控制器）；`/api/Admin/Tenant?q=` → **200** 并返回 `{code:0,data:[…]}`。
 * 因此实体一律走 Admin 区域的 `/api/Admin/{entity}`；用户走专用模糊检索接口。
 */
const ADMIN_ENTITY_BASE = '/api/Admin/';

/** 关联表列表接口地址：用户实体在 Cube 下，其余在 Admin 下按实体名推导 */
function apiPath(): string {
  return ADMIN_ENTITY_BASE + String(props.provider?.entity ?? '').trim();
}

/**
 * 用户搜索结果 → 选项。
 *
 * `/Cube/UserSearch` 返回 `{Id,Code,Name,DisplayName,DepartmentName}`：显示名优先 DisplayName，
 * 与 Code 不同时并列，便于区分同名用户；提交值仍是用户编号。
 *
 * @param row 用户行
 * @returns 下拉选项；缺少编号时返回 null
 */
function userOption(row: Record<string, unknown>): Option | null {
  const option = toRemoteOption(row, 'Id', 'DisplayName');
  if (!option) return null;
  const code = row.Code ?? row.code;
  const name = row.DisplayName ?? row.displayName ?? row.Name ?? row.name;
  if (code && name && String(code) !== String(name)) return { ...option, label: `${name}（${code}）` };
  return option;
}

/** 当前值对应的数字编号（用户/租户主键均为整型） */
function currentId(): number | undefined {
  const value = Number(props.modelValue);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

async function load(keyword: string): Promise<void> {
  const current = ++seq;
  loading.value = true;
  try {
    const keyName = props.provider?.key || 'Id';
    const display = props.provider?.display || 'Name';
    const res = isUserEntity()
      ? await cubeApi.client.get('/Cube/UserSearch', { params: { key: keyword || undefined } })
      : await cubeApi.client.get(apiPath(), { params: { q: keyword || undefined, pageSize: PAGE_SIZE } });

    if (current !== seq) return;
    const payload = (res.data ?? {}) as Record<string, unknown>;
    // 实体列表接口返回 AxiosResponse.data（即 {code,data}），用户接口同样包一层 data
    const rows = readEntityRows(payload);
    const list = rows
      .slice(0, PAGE_SIZE)
      .map((row) => (isUserEntity() ? userOption(row) : toRemoteOption(row, keyName, display)))
      .filter((item): item is Option => item != null);

    // 搜索结果可能不含当前选中项，保留原选项避免回显变成编号
    const selectedId = currentId();
    const selected = options.value.find((item) => Number(item.value) === selectedId);
    if (selected && !list.some((item) => Number(item.value) === selectedId)) list.unshift(selected);
    options.value = list;
  } catch {
    if (current === seq) options.value = [];
  } finally {
    if (current === seq) loading.value = false;
  }
}

/** 输入防抖，避免每个字符都打后端 */
function onSearch(keyword: string): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void load((keyword ?? '').trim()), 300);
}

function onChange(value: unknown): void {
  if (value === undefined || value === null || value === '') {
    emit('update:modelValue', undefined);
    return;
  }
  // 整型关联键以数字提交，避免后端反序列化失败
  const num = Number(value);
  emit('update:modelValue', Number.isFinite(num) && String(value).trim() !== '' ? num : (value as string));
}

function placeholderText(): string {
  const label = String(props.provider?.entity ?? '');
  return props.placeholder || (label ? t('请输入{0}', label) : t('请输入关键字'));
}

onMounted(() => void load(''));

// 同一组件复用于不同字段：实体或键变化时重置候选
watch(
  () => [props.provider?.entity, props.provider?.key, props.provider?.display],
  () => {
    options.value = [];
    void load('');
  },
);

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer);
});
</script>

<template>
  <a-select
    :model-value="currentId()"
    :options="options"
    :loading="loading"
    :disabled="disabled"
    :placeholder="placeholderText()"
    allow-search
    allow-clear
    :filter-option="false"
    :style="{ minWidth: '160px', maxWidth: '240px', width }"
    @search="onSearch"
    @change="onChange"
  />
</template>
