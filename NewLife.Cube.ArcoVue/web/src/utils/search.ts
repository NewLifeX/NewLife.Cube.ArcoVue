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

/** 是否关键字字段 */
export function isKeywordField(field: DataField): boolean {
  const name = (field.name ?? '').toLowerCase();
  return field.kind === 'keyword' || name === 'q' || name === 'keyword';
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
    if (isRangeField(field)) {
      const start = form[field.name];
      const end = form[field.end];
      if (!isEmptySearchValue(start)) params[field.name] = normalize(start);
      if (!isEmptySearchValue(end)) params[field.end] = normalize(end);
      rangeEnds.add(field.end);
      continue;
    }
    const value = form[field.name];
    if (isEmptySearchValue(value)) continue;
    params[field.name] = normalize(value);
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
  const labels = new Map(fields.map((field) => [field.name.toLowerCase(), field.displayName || field.name]));
  return Object.entries(business)
    .map(([key, value]) => `${labels.get(key.toLowerCase()) ?? key}=${value === true ? t('是') : value === false ? t('否') : String(value)}`)
    .join('；');
}
