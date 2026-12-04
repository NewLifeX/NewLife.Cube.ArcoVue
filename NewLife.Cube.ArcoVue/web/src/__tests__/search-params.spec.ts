import { describe, expect, it } from 'vitest';
import type { DataField } from '@newlifex/cube';
import {
  buildSearchParams,
  businessSearchParams,
  describeSearchParams,
  hasBusinessConditions,
  hasSearchConditions,
  isEmptySearchValue,
} from '@/utils/search';

const fields = [
  { name: 'Q', displayName: '关键字', kind: 'keyword' },
  { name: 'Status', displayName: '状态', dataSource: { '1': '启用', '2': '停用' }, multiple: true },
  { name: 'dtStart', displayName: '开始时间', kind: 'range', end: 'dtEnd' },
] as DataField[];

describe('搜索参数构建', () => {
  it('空值一律不提交', () => {
    expect(isEmptySearchValue('')).toBe(true);
    expect(isEmptySearchValue('  ')).toBe(true);
    expect(isEmptySearchValue([])).toBe(true);
    expect(isEmptySearchValue(null)).toBe(true);
    expect(isEmptySearchValue(0)).toBe(false);
    expect(isEmptySearchValue(false)).toBe(false);
  });

  it('多选值合并为逗号串，区间拆成起止参数', () => {
    const params = buildSearchParams(fields, {
      Q: ' 张三 ',
      Status: ['1', '2'],
      dtStart: '2026-01-01',
      dtEnd: '2026-01-31',
      sort: 'Id',
      desc: false,
    });
    expect(params).toEqual({
      Q: '张三',
      Status: '1,2',
      dtStart: '2026-01-01',
      dtEnd: '2026-01-31',
    });
  });

  it('排序参数不计入业务条件', () => {
    expect(businessSearchParams({ sort: 'Id', desc: true, Q: 'a' })).toEqual({ Q: 'a' });
    expect(hasBusinessConditions({ sort: 'Id', desc: true })).toBe(false);
    expect(hasBusinessConditions({ Q: 'a' })).toBe(true);
    expect(hasSearchConditions({ sort: 'Id' })).toBe(true);
  });

  it('条件摘要使用字段显示名', () => {
    const text = describeSearchParams({ Status: '1', Q: '张三' }, fields);
    expect(text).toContain('状态=1');
    expect(text).toContain('关键字=张三');
  });
});
