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

  /**
   * 真实后端形状（admin 实测 `/api/Admin/Role/PermissionTree`）：节点只有
   * `id/name/displayName/flags/granted/children`，**没有 `own`/`owned`**。
   * 受限（租户管理员）时后端已把 `flags` 过滤成「当前用户拥有的位」。
   */
  const restrictedNode = (patch: Partial<PermissionMenuNode> = {}): PermissionMenuNode => ({
    id: 44,
    name: 'Ai',
    displayName: 'AI',
    // 受限管理员只拥有「查看 + 编辑」
    flags: [
      { value: 0x01, name: '查看' },
      { value: 0x02, name: '编辑' },
    ],
    // 目标角色当前持有……；默认未持有，用于验证「空操作」回归
    granted: 0,
    ...patch,
  });

  it('受限模式：全部权限能授出 flags 内的位（不是空操作）', () => {
    // 回归：曾因回退到 granted 再取交集，导致 granted=0 时永远授不出任何位
    const fresh = restrictedNode({ granted: 0 });
    expect(grantableMask(fresh, true)).toBe(0x03);
    expect(bulkMask(fresh, 'all', true)).toBe(0x03);

    // 目标角色已有部分位时，全部权限补齐到 flags 全量
    const partial = restrictedNode({ granted: 0x01 });
    expect(bulkMask(partial, 'all', true)).toBe(0x03);
  });

  it('受限模式：自己拥有但目标角色还没有的位可勾（不被灰掉）', () => {
    const fresh = restrictedNode({ granted: 0 });
    expect(canToggleFlag(fresh, 0x01, true)).toBe(true);
    expect(canToggleFlag(fresh, 0x02, true)).toBe(true);
    // flags 之外的位（删除 0x04）不可改
    expect(canToggleFlag(fresh, 0x04, true)).toBe(false);
  });

  it('受限模式：不动 flags 之外的位，批量操作不越权', () => {
    // granted 里残留一个自己已无权的「删除」位（0x04，不在 flags 内）
    const locked = restrictedNode({ granted: 0x05 });
    // 清空：只清可改位，0x04 原样保留
    expect(bulkMask(locked, 'none', true)).toBe(0x04);
    // 只读：可改位保留查看，0x04 原样保留
    expect(bulkMask(locked, 'read', true)).toBe(0x05);
    // 全部：0x04 保留，其余补齐
    expect(bulkMask(locked, 'all', true)).toBe(0x07);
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
    // 受限但 flags 全空（当前用户没有任何位）：三个操作都无从下手
    expect(bulkAvailability([node({ granted: 0, flags: [] })], true)).toEqual({ all: false, read: false, none: false });
    // 受限且 flags 非空：全部/只读可用；granted 为 0 时清空无意义
    expect(bulkAvailability([restrictedNode({ granted: 0 })], true)).toEqual({ all: true, read: true, none: false });
    expect(bulkAvailability([restrictedNode({ granted: 0x01 })], true)).toEqual({ all: true, read: true, none: true });
  });
});
