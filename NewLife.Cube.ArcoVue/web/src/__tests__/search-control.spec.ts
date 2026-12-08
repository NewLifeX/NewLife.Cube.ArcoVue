import { describe, expect, it } from 'vitest';
import type { DataField } from '@newlifex/cube';
import { isSearchableField, resolveSearchControl } from '@/utils/search';

const field = (patch: Record<string, unknown>): DataField => ({ name: 'Value', typeName: 'String', ...patch }) as DataField;

describe('搜索控件解析（SPA-20r）', () => {
  it('无数据源无映射的纯数值列不渲染搜索项', () => {
    expect(resolveSearchControl(field({ name: 'Count', typeName: 'Int32' }))).toEqual({ kind: 'hidden' });
    expect(
      resolveSearchControl(field({ name: 'Amount', typeName: 'Decimal', kind: 'range', end: 'AmountEnd' })),
    ).toEqual({ kind: 'hidden' });
    expect(isSearchableField(field({ name: 'Count', typeName: 'Int32' }))).toBe(false);
  });

  it('外键区间不退化成最小值/最大值：有 mapProvider 时走远程模糊搜索', () => {
    const userId = field({
      name: 'UserId',
      typeName: 'Int32',
      kind: 'range',
      end: 'UserIdEnd',
      mapField: 'UserId',
      mapProvider: { entity: 'User', key: 'Id', display: 'Name', table: 'User' },
    });
    const control = resolveSearchControl(userId);
    expect(control.kind).toBe('map');
    expect(control.provider?.entity).toBe('User');
    expect(isSearchableField(userId)).toBe(true);
  });

  it('有 dataSource 的外键优先渲染下拉（即使带 mapProvider）', () => {
    const tenant = field({
      name: 'TenantId',
      typeName: 'Int32',
      kind: 'range',
      mapField: 'TenantId',
      mapProvider: { entity: 'Tenant' },
      dataSource: { 1: '默认租户' },
    });
    expect(resolveSearchControl(tenant)).toEqual({ kind: 'select', multiple: false });
  });

  it('有映射但缺关联表信息的数值键不渲染；缺映射的文本键仍可搜索', () => {
    expect(resolveSearchControl(field({ name: 'RoleId', typeName: 'Int32', mapField: 'RoleId' }))).toEqual({
      kind: 'hidden',
    });
    expect(resolveSearchControl(field({ name: 'RoleName', mapField: 'RoleId' }))).toEqual({ kind: 'text' });
  });

  it('其余类型按推断给出控件', () => {
    expect(resolveSearchControl(field({ name: 'q', kind: 'keyword' }))).toEqual({ kind: 'keyword' });
    expect(resolveSearchControl(field({ name: 'UserId', itemType: 'user' }))).toEqual({ kind: 'user' });
    expect(resolveSearchControl(field({ name: 'Enable', typeName: 'Boolean' }))).toEqual({ kind: 'boolean' });
    expect(resolveSearchControl(field({ name: 'CreateTime', typeName: 'DateTime' }))).toEqual({ kind: 'dateRange' });
    expect(resolveSearchControl(field({ name: 'Area', typeName: 'Int32', itemType: 'area' }))).toEqual({ kind: 'area' });
    expect(resolveSearchControl(field({ name: 'Status', typeName: 'Int32', dataSource: { 1: '启用' } }))).toEqual({
      kind: 'select',
      multiple: false,
    });
  });

  it('文本列仍保留普通输入框', () => {
    expect(resolveSearchControl(field({ name: 'Name', typeName: 'String' }))).toEqual({ kind: 'text' });
  });
});
