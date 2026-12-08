/**
 * 字段元数据的容错读取。
 *
 * 后端 `/meta` 同一接口内可能下发 PascalCase（`MapProvider` / `MinWidth`）或 camelCase
 * （`mapProvider` / `minWidth`），共享包 `DataField` 类型也尚未收录新增键；
 * 这里统一按「精确 → 忽略大小写」两级查键，缺失时返回 undefined，不让取值抛错。
 */
import type { DataField } from '@newlifex/cube';

/** 关联表信息（后端 `mapProvider`）。用于大基数外键的远程模糊搜索 */
export interface MapProviderMeta {
  /** 关联实体名，如 User / Tenant / Department */
  entity?: string;
  /** 关联键字段名 */
  key?: string;
  /** 关联表主显示字段名 */
  display?: string;
  /** 关联表表名，用于兜底接口地址 */
  table?: string;
  /**
   * 关联实体所属控制器区域，如 Admin / Cube。后端按控制器命名空间反查区域注册表得出。
   * 旧后端不下发该键，取值时须回退 `Admin`。
   */
  area?: string;
}

/** 带扩展键的字段元数据视图 */
type FieldRecord = Record<string, unknown>;

const hasOwn = (record: FieldRecord, key: string) => Object.prototype.hasOwnProperty.call(record, key);

/**
 * 从对象中取键值：精确匹配优先，其次忽略大小写匹配。
 *
 * @param source 数据对象（字段元数据、mapProvider 等）
 * @param name 期望的键名
 * @returns 命中值；不存在时返回 undefined
 */
export function readMetaKey<T = unknown>(source: unknown, name: string): T | undefined {
  if (!source || typeof source !== 'object' || !name) return undefined;
  const record = source as FieldRecord;
  if (hasOwn(record, name)) return record[name] as T;

  const lower = name.toLowerCase();
  for (const key of Object.keys(record)) {
    if (key.toLowerCase() === lower) return record[key] as T;
  }
  return undefined;
}

/**
 * 读取字段的正数像素宽度。非法值（0、负数、非数字、字符串非数字）一律视为未声明。
 *
 * @param field 字段元数据
 * @param key 宽度键名（minWidth / columnMaxWidth / width）
 * @returns 正数宽度；未声明时返回 undefined
 */
export function readFieldWidth(field: DataField, key: string): number | undefined {
  const raw = readMetaKey<unknown>(field, key);
  if (raw === null || raw === undefined || raw === '') return undefined;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/**
 * 列宽区间（最小 / 最大）。
 *
 * 约定：
 * - 两者都未声明 → null，列保持原有定宽；
 * - 只声明最大 → 最小取「原有默认最小宽度」，内容短时不会比原来的列更窄；
 * - 只声明最小 → 最大值取最小值，等价固定宽度；
 * - 最大 < 最小 → 以最小为准，避免出现负区间。
 *
 * @param field 列字段元数据
 * @param fallbackMin 未声明最小宽度时使用的兜底最小宽度
 * @returns 归一后的区间；未声明任何宽度约束时返回 null
 */
export function resolveColumnWidthRange(
  field: DataField,
  fallbackMin = 100,
): { minWidth: number; maxWidth: number } | null {
  const min = readFieldWidth(field, 'minWidth');
  const max = readFieldWidth(field, 'columnMaxWidth');
  if (min === undefined && max === undefined) return null;

  const lower = min !== undefined ? min : Math.min(fallbackMin, max!);
  const upper = max !== undefined ? max : lower;
  return upper < lower ? { minWidth: lower, maxWidth: lower } : { minWidth: lower, maxWidth: upper };
}

/**
 * 读取字段的关联表信息。
 *
 * 只认后端下发的结构；`entity` 缺失时视为无效，避免渲染出空搜索框。
 *
 * @param field 字段元数据
 * @returns 关联表信息；未声明或结构不完整时返回 undefined
 */
export function readMapProvider(field: DataField): MapProviderMeta | undefined {
  const raw = readMetaKey<unknown>(field, 'mapProvider');
  if (!raw || typeof raw !== 'object') return undefined;

  const provider = raw as FieldRecord;
  const entity = String(readMetaKey(provider, 'entity') ?? '').trim();
  if (!entity) return undefined;

  return {
    entity,
    key: String(readMetaKey(provider, 'key') ?? '').trim() || undefined,
    display: String(readMetaKey(provider, 'display') ?? '').trim() || undefined,
    table: String(readMetaKey(provider, 'table') ?? '').trim() || undefined,
    // 旧后端不下发 area：留空，由消费方回退 Admin
    area: String(readMetaKey(provider, 'area') ?? '').trim() || undefined,
  };
}

/**
 * 列宽上限的样式类名。单元格通过该类名拿到 `max-width`，超出后省略并悬浮看全文。
 *
 * Arco 的 `<colgroup>` 只认 `width`/`minWidth`，没有 max 概念（见 `table-col-group.js` 的
 * `fixedWidth`）；`table-layout: fixed` 下列宽由表格分配，仅受 `minWidth` 下界约束。
 * 因此上限必须落到单元格上，而类名要能按上限值复用（不随字段数量膨胀）。
 *
 * @param maxWidth 列宽上限（px）
 * @returns 样式类名，如 `cube-col-max-640`
 */
export function columnWidthClass(maxWidth: number): string {
  return `cube-col-max-${Math.max(1, Math.round(maxWidth))}`;
}

/**
 * 读取字段的列宽上限（未声明返回 undefined）。
 *
 * @param field 字段元数据
 * @returns 正数上限或 undefined
 */
export function readColumnMaxWidth(field: DataField): number | undefined {
  return readFieldWidth(field, 'columnMaxWidth');
}

/**
 * 字段在表格里应附加的宽度样式类名（SPA-21s）。
 *
 * 声明了 `columnMaxWidth` 的列以该类名给单元格加上限；未声明返回 undefined，列保持原样。
 *
 * @param field 列字段元数据
 * @returns 样式类名，如 `cube-col-max-640`；未声明上限时返回 undefined
 */
export function cellWidthClassOf(field: DataField): string | undefined {
  const max = readColumnMaxWidth(field);
  return max === undefined ? undefined : columnWidthClass(max);
}

/**
 * 字段是否有本地数据源（枚举字典 / 小关联表）。
 *
 * @param field 字段元数据
 * @returns 存在至少一个键值对时为 true
 */
export function hasFieldDataSource(field: DataField): boolean {
  return !!field.dataSource && Object.keys(field.dataSource).length > 0;
}

/**
 * 是否带关联键的映射字段（列表里展示名称、提交关联键）。
 *
 * @param field 字段元数据
 * @returns 声明了 mapField 时为 true
 */
export function isMappedField(field: DataField): boolean {
  return !!String(field.mapField ?? '').trim();
}

/** 判定「纯数值」的 CLR 类型名 */
const NUMERIC_TYPES = new Set([
  'int16',
  'int32',
  'int64',
  'uint16',
  'uint32',
  'uint64',
  'decimal',
  'double',
  'single',
  'float',
  'byte',
]);

/**
 * 字段类型是否为数值。
 *
 * @param field 字段元数据
 * @returns typeName 属于数值族时为 true
 */
export function isNumericField(field: DataField): boolean {
  return NUMERIC_TYPES.has(String(field.typeName ?? '').trim().toLowerCase());
}

/**
 * 读取字段的小写 itemType，便于比较。
 *
 * @param field 字段元数据
 * @returns 归一后的 itemType；未声明时为空串
 */
export function itemTypeOf(field: DataField): string {
  return String(field.itemType ?? '').trim().toLowerCase();
}
