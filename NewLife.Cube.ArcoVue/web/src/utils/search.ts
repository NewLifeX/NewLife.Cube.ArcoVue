/**
 * 搜索参数构建。
 *
 * 后端 /meta 下发的 search 字段约定：
 * - kind=keyword：统一关键字框（字段名通常是 q）
 * - kind=range：区间搜索，start 字段名即字段 name，end 为区间结束参数名
 * - 其它：普通条件（枚举 / 布尔 / 文本）
 *
 * 空值（null/undefined/空串/空数组）一律不提交，避免后端把空条件当过滤。
 */
import type { DataField } from '@newlifex/cube';
import { t } from '@/utils/i18n';
import { hasFieldDataSource, isMappedField, isNumericField, readMapProvider } from '@/utils/fieldMeta';

/** 是否关键字字段 */
export function isKeywordField(field: DataField): boolean {
  const name = (field.name ?? '').toLowerCase();
  return field.kind === 'keyword' || name === 'q' || name === 'keyword';
}

/**
 * 搜索参数名：优先后端 /meta 下发的 queryName（小驼峰），缺省回退字段 name。
 *
 * 特殊字段会用 queryName 规避保留参数或映射到专用筛选参数，例如租户过滤 filterTenantId。
 *
 * @param field 字段元数据
 * @returns 查询参数名
 */
export function searchKeyOf(field: DataField): string {
  return String(field.queryName || field.name || '').trim() || field.name;
}

/** 是否大基数关联字段（用户等），需远程模糊选择 */
export function isUserField(field: DataField): boolean {
  return (field.itemType ?? '').trim().toLowerCase() === 'user';
}

/** 是否区间字段 */
export function isRangeField(field: DataField): field is DataField & { end: string } {
  return field.kind === 'range' && !!field.end;
}

/** 值是否为空（用于剔除空条件） */
export function isEmptySearchValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/**
 * 从搜索表单构建请求参数。
 *
 * @param fields 搜索字段元数据
 * @param form 搜索表单模型
 * @returns 请求参数；区间字段同时产出 start/end 两个参数
 */
export function buildSearchParams(
  fields: DataField[],
  form: Record<string, unknown>,
): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  const rangeEnds = new Set<string>();

  const normalize = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(String).join(',');
    return typeof value === 'string' ? value.trim() : value;
  };

  for (const field of fields) {
    const key = searchKeyOf(field);
    if (isRangeField(field)) {
      const start = form[key];
      const end = form[field.end];
      if (!isEmptySearchValue(start)) params[key] = normalize(start);
      if (!isEmptySearchValue(end)) params[field.end] = normalize(end);
      rangeEnds.add(field.end);
      continue;
    }
    const value = form[key];
    if (isEmptySearchValue(value)) continue;
    params[key] = normalize(value);
  }

  // 区间结束值可能未出现在字段列表中（防御性剔除残留空值）
  for (const key of rangeEnds) {
    if (isEmptySearchValue(params[key])) delete params[key];
  }
  // 排序参数不参与“是否有查询条件”的判断，但对后端有效
  if (isEmptySearchValue(params.sort)) delete params.sort;
  if (params.desc === false) delete params.desc;
  return params;
}

/** 关键字输入占位符 */
export function searchPlaceholder(field: DataField): string {
  if (isKeywordField(field)) return t('请输入关键字');
  const label = field.displayName || field.name;
  if (field.typeName === 'Boolean') return t('请选择{0}', label);
  if (field.dataSource && Object.keys(field.dataSource).length > 0) return t('请选择{0}', label);
  if (isRangeField(field)) return t('请选择{0}', label);
  return t('请输入{0}', label);
}

/** 是否有任何搜索条件 */
export function hasSearchConditions(params: Record<string, unknown>): boolean {
  return Object.keys(params).length > 0;
}

/**
 * 搜索控件类型。
 *
 * - `hidden`：不渲染该搜索项（无数据源无映射的纯数值列）；
 * - `map`：大基数关联表的远程模糊搜索，提交关联键；
 * - 其余与页面模板中已有的分支一一对应。
 */
export type SearchControl =
  | 'keyword'
  | 'user'
  | 'text'
  | 'select'
  | 'boolean'
  | 'dateRange'
  | 'numberRange'
  | 'number'
  | 'area'
  | 'map'
  | 'hidden';

/** 搜索控件解析结果 */
export interface SearchControlInfo {
  /** 控件类型 */
  kind: SearchControl;
  /** 是否多选（仅 select 有效） */
  multiple?: boolean;
  /** 关联表信息（仅 map 有效） */
  provider?: ReturnType<typeof readMapProvider>;
}

/**
 * 解析搜索项应使用的控件。
 *
 * 关键约定（SPA-20r）：外键不得退化成「最小值/最大值」数字区间。
 * 后端 `SearchField` 默认把整型外键按区间下发（`kind=range`），因此必须先判关联性再判区间：
 *   1. 本地数据源 / lovCode → 下拉；
 *   2. `mapProvider` 且无数据源 → 远程模糊搜索（提交关联键）；
 *   3. `mapField` + 数值类型但无任何映射信息 → 纯数值列，按约定不渲染该搜索项；
 *   4. 无数据源、无映射的数值列 → 不渲染；
 *   5. 其余沿用类型推断。
 *
 * @param field 搜索字段元数据
 * @returns 控件解析结果
 */
export function resolveSearchControl(field: DataField): SearchControlInfo {
  if (isKeywordField(field)) return { kind: 'keyword' };

  const itemType = (field.itemType ?? '').trim().toLowerCase();
  if (itemType === 'user') return { kind: 'user' };
  if (itemType === 'singleselect' || itemType === 'multipleselect' || itemType === 'lovtable' || itemType === 'lovtablemulti') {
    return { kind: 'select', multiple: itemType.endsWith('multi') || field.multiple === true };
  }
  if (itemType.startsWith('file') || itemType.startsWith('image')) return { kind: 'text' };
  if (itemType === 'area' || /^area[1-4]$/.test(itemType)) return { kind: 'area' };

  // 1. 本地数据源 / 值集：下拉优先，数字键按数字提交
  if (hasFieldDataSource(field) || field.lovCode) {
    return { kind: 'select', multiple: field.multiple === true };
  }

  const mapped = isMappedField(field);
  const provider = readMapProvider(field);

  // 2. 关联表映射：有 mapProvider 时走远程模糊搜索
  if (mapped && provider) return { kind: 'map', provider };

  // 3. 带映射但缺关联表信息：数值键不渲染区间，文本键按普通文本
  if (mapped) return { kind: isNumericField(field) ? 'hidden' : 'text' };

  // 4. 无数据源、无映射的纯数值列：区间查询对运维无意义，按约定不提供该搜索项（含 kind=range）
  if (isNumericField(field)) return { kind: 'hidden' };

  if (field.kind === 'range') return { kind: isDateLike(field) ? 'dateRange' : 'numberRange' };

  const type = (field.typeName ?? '').trim().toLowerCase();
  if (type === 'boolean') return { kind: 'boolean' };
  if (isDateLike(field)) return { kind: 'dateRange' };

  return { kind: 'text' };
}

/**
 * 搜索字段是否需要渲染。
 *
 * @param field 搜索字段元数据
 * @returns 控件为 hidden 时返回 false
 */
export function isSearchableField(field: DataField): boolean {
  return resolveSearchControl(field).kind !== 'hidden';
}

/**
 * 日期类字段（Date / DateTime / DateTimeOffset）。
 *
 * @param field 字段元数据
 * @returns 属于日期族时为 true
 */
export function isDateLike(field: DataField): boolean {
  const type = (field.typeName ?? '').trim().toLowerCase();
  return type === 'datetime' || type === 'date' || type === 'datetimeoffset';
}

/**
 * 业务查询条件：剔除排序等非过滤参数。
 *
 * 「删除全部」只允许按业务条件删除；只有排序参数时视为无条件，后端会拒绝。
 *
 * @param params 请求参数
 * @returns 仅含过滤条件的新对象
 */
export function businessSearchParams(params: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params ?? {})) {
    if (key === 'sort' || key === 'desc' || key === 'pageIndex' || key === 'pageSize') continue;
    if (isEmptySearchValue(value)) continue;
    result[key] = value;
  }
  return result;
}

/** 是否存在业务查询条件（删除全部/导出的前置判定） */
export function hasBusinessConditions(params: Record<string, unknown>): boolean {
  return Object.keys(businessSearchParams(params)).length > 0;
}

/** 查询条件摘要（确认框展示，如 `Name=张三; Status=启用`） */
export function describeSearchParams(params: Record<string, unknown>, fields: DataField[] = []): string {
  const business = businessSearchParams(params);
  const labels = new Map<string, string>();
  for (const field of fields) {
    const label = field.displayName || field.name;
    labels.set(field.name.toLowerCase(), label);
    labels.set(searchKeyOf(field).toLowerCase(), label);
  }
  return Object.entries(business)
    .map(([key, value]) => `${labels.get(key.toLowerCase()) ?? key}=${value === true ? t('是') : value === false ? t('否') : String(value)}`)
    .join('；');
}
