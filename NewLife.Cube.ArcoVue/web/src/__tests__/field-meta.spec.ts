import { describe, expect, it } from 'vitest';
import type { DataField } from '@newlifex/cube';
import {
  hasFieldDataSource,
  isMappedField,
  isNumericField,
  itemTypeOf,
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
    });

    expect(readMapProvider(field({ MapProvider: { Entity: 'Tenant', Key: 'Id' } }))).toEqual({
      entity: 'Tenant',
      key: 'Id',
      display: undefined,
      table: undefined,
    });
  });

  it('缺 entity 或结构非法时视为无映射', () => {
    expect(readMapProvider(field({ mapProvider: { key: 'Id' } }))).toBeUndefined();
    expect(readMapProvider(field({ mapProvider: 'User' }))).toBeUndefined();
    expect(readMapProvider(field({}))).toBeUndefined();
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
