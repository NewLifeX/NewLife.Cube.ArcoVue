import { describe, expect, it } from 'vitest';
import type { DataField } from '@newlifex/cube';
import {
  cellWidthClassOf,
  columnWidthClass,
  hasFieldDataSource,
  isMappedField,
  isNumericField,
  itemTypeOf,
  readColumnMaxWidth,
  readFieldWidth,
  readMapProvider,
  readMetaKey,
  resolveColumnWidthRange,
} from '@/utils/fieldMeta';

const field = (patch: Record<string, unknown>): DataField => ({ name: 'Value', typeName: 'String', ...patch }) as DataField;

describe('readMetaKey 大小写容错', () => {
  it('精确命中优先，其次忽略大小写', () => {
    expect(readMetaKey({ minWidth: 120 }, 'minWidth')).toBe(120);
    expect(readMetaKey({ MinWidth: 120 }, 'minWidth')).toBe(120);
    expect(readMetaKey({ MINWIDTH: 120 }, 'minWidth')).toBe(120);
  });

  it('缺失或非对象返回 undefined，不抛错', () => {
    expect(readMetaKey(undefined, 'minWidth')).toBeUndefined();
    expect(readMetaKey(null, 'minWidth')).toBeUndefined();
    expect(readMetaKey({}, 'mapProvider')).toBeUndefined();
  });
});

describe('readFieldWidth', () => {
  it('只接受正数，非法值视为未声明', () => {
    expect(readFieldWidth(field({ minWidth: 160 }), 'minWidth')).toBe(160);
    expect(readFieldWidth(field({ MinWidth: '160' }), 'minWidth')).toBe(160);
    expect(readFieldWidth(field({ minWidth: 0 }), 'minWidth')).toBeUndefined();
    expect(readFieldWidth(field({ minWidth: -5 }), 'minWidth')).toBeUndefined();
    expect(readFieldWidth(field({ minWidth: 'auto' }), 'minWidth')).toBeUndefined();
  });
});

describe('resolveColumnWidthRange（SPA-21s）', () => {
  it('未声明区间返回 null，列保持原样', () => {
    expect(resolveColumnWidthRange(field({}))).toBeNull();
  });

  it('同时声明最小与最大时按区间', () => {
    expect(resolveColumnWidthRange(field({ minWidth: 120, columnMaxWidth: 320 }))).toEqual({ minWidth: 120, maxWidth: 320 });
  });

  it('只声明最大时最小取兜底宽度，不会比原列更窄', () => {
    expect(resolveColumnWidthRange(field({ ColumnMaxWidth: 240 }), 100)).toEqual({ minWidth: 100, maxWidth: 240 });
  });

  it('只声明最小时等价固定宽度，最大小于最小时以最小为准', () => {
    expect(resolveColumnWidthRange(field({ minWidth: 200 }))).toEqual({ minWidth: 200, maxWidth: 200 });
    expect(resolveColumnWidthRange(field({ minWidth: 300, columnMaxWidth: 120 }))).toEqual({ minWidth: 300, maxWidth: 300 });
  });
});

describe('readMapProvider', () => {
  it('读取 entity/key/display/table（camel 与 Pascal 均可）', () => {
    expect(readMapProvider(field({ mapProvider: { entity: 'User', key: 'Id', display: 'Name', table: 'User' } }))).toEqual({
      entity: 'User',
      key: 'Id',
      display: 'Name',
      table: 'User',
      area: undefined,
    });

    expect(readMapProvider(field({ MapProvider: { Entity: 'Tenant', Key: 'Id' } }))).toEqual({
      entity: 'Tenant',
      key: 'Id',
      display: undefined,
      table: undefined,
      area: undefined,
    });
  });

  it('读取新增的 area 字段（旧后端缺失时为 undefined，由消费方回退 Admin）', () => {
    expect(readMapProvider(field({ mapProvider: { entity: 'Tenant', area: 'Admin' } }))?.area).toBe('Admin');
    expect(readMapProvider(field({ MapProvider: { Entity: 'Area', Area: 'Cube' } }))?.area).toBe('Cube');
    expect(readMapProvider(field({ mapProvider: { entity: 'Tenant' } }))?.area).toBeUndefined();
    expect(readMapProvider(field({ mapProvider: { entity: 'Tenant', area: '  ' } }))?.area).toBeUndefined();
  });

  it('缺 entity 或结构非法时视为无映射', () => {
    expect(readMapProvider(field({ mapProvider: { key: 'Id' } }))).toBeUndefined();
    expect(readMapProvider(field({ mapProvider: 'User' }))).toBeUndefined();
    expect(readMapProvider(field({}))).toBeUndefined();
  });
});

describe('列宽上限落到单元格（SPA-21s）', () => {
  /** admin 实测 `/api/Admin/Log/meta` 的真实区间：Action 120-220 / Remark 320-640 / TraceId 80-160 / CreateTime 90-160 */
  const logFields: Array<[string, number, number]> = [
    ['Action', 120, 220],
    ['Remark', 320, 640],
    ['TraceId', 80, 160],
    ['CreateTime', 90, 160],
  ];

  it('读取 columnMaxWidth；未声明返回 undefined', () => {
    expect(readColumnMaxWidth(field({ columnMaxWidth: 640 }))).toBe(640);
    expect(readColumnMaxWidth(field({ ColumnMaxWidth: 220 }))).toBe(220);
    expect(readColumnMaxWidth(field({}))).toBeUndefined();
    expect(readColumnMaxWidth(field({ columnMaxWidth: 0 }))).toBeUndefined();
  });

  it('四组真实区间都能解析出上下限', () => {
    for (const [name, min, max] of logFields) {
      expect(resolveColumnWidthRange(field({ name, minWidth: min, columnMaxWidth: max }))).toEqual({
        minWidth: min,
        maxWidth: max,
      });
    }
  });

  it('声明上限的列产出可落到单元格的样式类名，上限值可直接读出', () => {
    for (const [, , max] of logFields) {
      const parsed = field({ columnMaxWidth: max });
      // 类名带上限值，便于 CSS 按档位命中（Arco colgroup 本身不支持 max-width）
      expect(cellWidthClassOf(parsed)).toBe(columnWidthClass(max));
      expect(columnWidthClass(220)).toBe('cube-col-max-220');
      expect(columnWidthClass(640)).toBe('cube-col-max-640');
    }
    // 未声明上限的列不加上限类，保持原样
    expect(cellWidthClassOf(field({ minWidth: 100 }))).toBeUndefined();
    expect(cellWidthClassOf(field({}))).toBeUndefined();
  });

  it('上限类名取整并保证为正，避免非法 CSS 值', () => {
    expect(columnWidthClass(640.4)).toBe('cube-col-max-640');
    expect(columnWidthClass(0)).toBe('cube-col-max-1');
    expect(columnWidthClass(-5)).toBe('cube-col-max-1');
  });
});

describe('字段分类辅助', () => {
  it('数据源 / 映射 / 数值 / itemType 判定', () => {
    expect(hasFieldDataSource(field({ dataSource: { 1: 'A' } }))).toBe(true);
    expect(hasFieldDataSource(field({ dataSource: {} }))).toBe(false);
    expect(isMappedField(field({ mapField: 'RoleId' }))).toBe(true);
    expect(isMappedField(field({ mapField: '  ' }))).toBe(false);
    expect(isNumericField(field({ typeName: 'Int32' }))).toBe(true);
    expect(isNumericField(field({ typeName: 'String' }))).toBe(false);
    expect(itemTypeOf(field({ itemType: ' Cron ' }))).toBe('cron');
  });
});
