import { describe, expect, it } from 'vitest';
import {
  applyBulk,
  bulkAvailability,
  bulkMask,
  canToggleFlag,
  flattenMenus,
  grantableMask,
  READ_FLAG,
  toPermissionString,
  type PermissionMenuNode,
} from '@/utils/permission';

const node = (patch: Partial<PermissionMenuNode>): PermissionMenuNode => ({
  id: 1,
  name: 'Admin',
  flags: [
    { value: 0x01, name: '查看' },
    { value: 0x02, name: '编辑' },
    { value: 0x04, name: '删除' },
  ],
  granted: 0,
  ...patch,
});

describe('权限整菜单快捷操作（SPA-49r）', () => {
  it('全部 / 只读 / 清空：三档语义清晰', () => {
    const n = node({ granted: 0x01 });
    expect(bulkMask(n, 'all', false)).toBe(0x07);
    expect(bulkMask(n, 'read', false)).toBe(READ_FLAG);
    expect(bulkMask(n, 'none', false)).toBe(0);
  });

  it('没有查看位的菜单做只读操作保持原样，避免整块清零', () => {
    const n = node({ granted: 0x02, flags: [{ value: 0x02, name: '编辑' }] });
    expect(bulkMask(n, 'read', false)).toBe(0x02);
  });

  it('受限模式只改动自己拥有的位，批量操作不越权', () => {
    const n = node({ granted: 0x01, own: 0x03 });
    // 全部：只在原有基础上加自己拥有的位
    expect(bulkMask(n, 'all', true)).toBe(0x03);
    // 清空：保留自己无权改动的位（0x04 不可改）
    const locked = node({ granted: 0x05, own: 0x01 });
    expect(bulkMask(locked, 'none', true)).toBe(0x04);
    // 只读：可改位保留查看，不可改位原样保留
    expect(bulkMask(locked, 'read', true)).toBe(0x05);

    expect(grantableMask(n, true)).toBe(0x03);
    expect(grantableMask(n, false)).toBe(0x07);
    expect(canToggleFlag(n, 0x02, true)).toBe(true);
    expect(canToggleFlag(n, 0x04, true)).toBe(false);
  });

  it('applyBulk 铺平整棵树并逐节点计算', () => {
    const tree: PermissionMenuNode[] = [
      node({ id: 1, granted: 0x01, children: [node({ id: 2, granted: 0 })] }),
    ];
    const result = applyBulk(tree, 'all', false);
    expect(result.get(1)).toBe(0x07);
    expect(result.get(2)).toBe(0x07);
    expect(flattenMenus(tree).map((item) => item.id)).toEqual([1, 2]);
  });

  it('权限串按 `资源ID#位掩码` 输出，0 位不提交', () => {
    const grants = new Map<number, number>([
      [1, 0x05],
      [2, 0],
      [3, 0x02],
    ]);
    expect(toPermissionString(grants)).toBe('1#5,3#2');
    expect(toPermissionString({})).toBe('');
  });

  it('批量按钮可用性：无可授予位 / 无可清空位时禁用', () => {
    expect(bulkAvailability([node({ granted: 0x01 })], false)).toEqual({ all: true, read: true, none: true });
    expect(bulkAvailability([node({ granted: 0 })], false)).toEqual({ all: true, read: true, none: false });
    expect(bulkAvailability([node({ granted: 0, own: 0 })], true)).toEqual({ all: false, read: false, none: false });
  });
});
