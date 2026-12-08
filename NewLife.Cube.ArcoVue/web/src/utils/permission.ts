/**
 * 角色菜单权限的批量操作逻辑（SPA-49r）。
 *
 * 纯函数，便于单测覆盖，也让页面模板只关心「怎么渲染」：
 * - 「全部权限」：可授予的位全给；
 * - 「只读权限」：只保留查看位（0x01），其余清掉；
 * - 「清空权限」：全部清空。
 *
 * 受限模式（租户管理员）下，后端返回 `restricted=true`，前端只能改动
 * 「自己已拥有的权限位」——未拥有的位既不显示为可勾选，也不参与批量操作。
 */

/** 权限位含义：查看位属于内建只读位，其余按位标记 */
export const READ_FLAG = 0x01;

/** 权限树节点 */
export interface PermissionMenuNode {
  id: number;
  name: string;
  displayName?: string;
  /** 该菜单可用的权限位 */
  flags?: Array<{ value: number; name: string }>;
  /** 当前角色已授权的位掩码 */
  granted?: number;
  /** 受限模式下「自己拥有」的位掩码（后端可下发 own / owned / maxGrant 任一字段） */
  own?: number;
  children?: PermissionMenuNode[];
}

/** 批量操作类型 */
export type PermissionBulkKind = 'all' | 'read' | 'none';

/** 摊平菜单树（保留顺序，父在子前） */
export function flattenMenus(nodes: PermissionMenuNode[] | null | undefined): PermissionMenuNode[] {
  const result: PermissionMenuNode[] = [];
  const walk = (items: PermissionMenuNode[] | undefined) => {
    for (const item of items ?? []) {
      result.push(item);
      if (item.children?.length) walk(item.children);
    }
  };
  walk(nodes ?? []);
  return result;
}

/**
 * 节点可授予的位掩码。
 *
 * 受限模式只允许操作 `own` 位；`own` 缺省时（后端未下发）退化为「当前已授权位」，
 * 避免把整个菜单锁死成不可改。
 *
 * @param node 菜单节点
 * @param restricted 是否受限
 * @returns 可授予位掩码
 */
export function grantableMask(node: PermissionMenuNode, restricted: boolean): number {
  const available = (node.flags ?? []).reduce((sum, flag) => sum | Number(flag.value ?? 0), 0);
  if (!restricted) return available;

  const own = Number(node.own ?? 0);
  const base = own > 0 ? own : Number(node.granted ?? 0);
  return base & available;
}

/**
 * 某个权限位在受限模式下是否可改。
 *
 * @param node 菜单节点
 * @param flag 权限位
 * @param restricted 是否受限
 * @returns 可改动时为 true
 */
export function canToggleFlag(node: PermissionMenuNode, flag: number, restricted: boolean): boolean {
  if (!restricted) return true;
  return (grantableMask(node, true) & flag) === flag;
}

/**
 * 计算批量操作后的授权位。
 *
 * @param node 菜单节点
 * @param kind 批量操作类型
 * @param restricted 是否受限
 * @returns 新的授权位掩码
 */
export function bulkMask(node: PermissionMenuNode, kind: PermissionBulkKind, restricted: boolean): number {
  const grantable = grantableMask(node, restricted);
  const current = Number(node.granted ?? 0);

  switch (kind) {
    case 'all':
      return current | grantable;
    case 'read': {
      const readable = (node.flags ?? []).some((flag) => Number(flag.value) === READ_FLAG);
      // 不支持查看位的菜单保持原样，避免「只读」把整块菜单清零
      if (!readable) return current;
      const keep = grantable & READ_FLAG;
      // 受限模式下不可改的位原样保留，避免越权顺带撤销
      const locked = restricted ? current & ~grantable : 0;
      return keep | locked;
    }
    case 'none':
    default: {
      // 受限模式下不可改的位原样保留
      const locked = restricted ? current & ~grantable : 0;
      return locked;
    }
  }
}

/**
 * 一次性对整棵树应用批量操作。
 *
 * @param nodes 菜单树
 * @param kind 批量操作类型
 * @param restricted 是否受限
 * @returns 菜单编号 → 新授权位
 */
export function applyBulk(
  nodes: PermissionMenuNode[] | null | undefined,
  kind: PermissionBulkKind,
  restricted: boolean,
): Map<number, number> {
  const result = new Map<number, number>();
  for (const node of flattenMenus(nodes)) {
    result.set(node.id, bulkMask(node, kind, restricted));
  }
  return result;
}

/**
 * 权限位掩码 → 后端权限串（`菜单编号#位掩码`，逗号分隔，0 位不提交）。
 *
 * @param grants 菜单编号 → 授权位
 * @returns 权限串
 */
export function toPermissionString(grants: Map<number, number> | Record<number, number>): string {
  const entries = grants instanceof Map ? Array.from(grants.entries()) : Object.entries(grants).map(([key, value]) => [Number(key), value] as [number, number]);
  return entries
    .filter(([id, mask]) => Number(id) > 0 && Number(mask) > 0)
    .map(([id, mask]) => `${id}#${Number(mask)}`)
    .join(',');
}

/**
 * 批量操作在当前限制下的可用性。
 *
 * 受限模式没有可授予位时，整菜单操作会静默无效，此时应禁用按钮并给出说明。
 *
 * @param nodes 菜单树
 * @param restricted 是否受限
 * @returns 三种批量操作是否可用
 */
export function bulkAvailability(
  nodes: PermissionMenuNode[] | null | undefined,
  restricted: boolean,
): Record<PermissionBulkKind, boolean> {
  const list = flattenMenus(nodes);
  const any = (predicate: (node: PermissionMenuNode) => boolean) => list.some(predicate);
  return {
    all: any((node) => grantableMask(node, restricted) > 0),
    // 只读操作只在存在「可授予的查看位」或「可清空的非查看位」时才有意义
    read: any((node) => grantableMask(node, restricted) > 0),
    none: any((node) => Number(node.granted ?? 0) > 0 && (!restricted || grantableMask(node, true) > 0)),
  };
}
