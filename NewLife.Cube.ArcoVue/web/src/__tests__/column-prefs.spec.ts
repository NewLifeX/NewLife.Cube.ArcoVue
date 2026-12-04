import { describe, expect, it } from 'vitest';
import { applyColumnPrefs, type ColumnPrefs } from '@/utils/prefs';
import type { DataField } from '@newlifex/cube';

const fields = [
  { name: 'Id', displayName: '编号' },
  { name: 'Name', displayName: '名称' },
  { name: 'Secret', displayName: '密钥', visible: false },
] as DataField[];

describe('列设置（含固定列）', () => {
  it('隐藏列与顺序生效', () => {
    const prefs: ColumnPrefs = { hidden: ['secret'], order: ['Name', 'Id', 'Secret'] };
    const result = applyColumnPrefs(fields, prefs);
    expect(result.map((item) => item.name)).toEqual(['Name', 'Id', 'Secret']);
    expect(result.find((item) => item.name === 'Secret')?.visible).toBe(false);
  });

  it('固定列写入字段元数据', () => {
    const prefs: ColumnPrefs = { hidden: [], order: [], fixed: { id: 'left', name: 'right' } };
    const result = applyColumnPrefs(fields, prefs);
    expect(result.find((item) => item.name === 'Id')?.fixed).toBe('left');
    expect(result.find((item) => item.name === 'Name')?.fixed).toBe('right');
    expect(result.find((item) => item.name === 'Secret')?.fixed).toBeUndefined();
  });
});
