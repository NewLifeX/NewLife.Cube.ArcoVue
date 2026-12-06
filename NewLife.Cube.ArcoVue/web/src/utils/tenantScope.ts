/**
 * 租户成员页筛选作用域。
 *
 * 路由 `/Admin/TenantUser?tenantId={Id}` 的租户编号不是普通搜索条件：
 * 它必须随列表、搜索、重置、分页、排序、导出、详情与危险操作一起提交，
 * 并在租户切换（含同路由换租户、离页再返回、A→B→A）后作废旧请求与旧确认。
 *
 * 这里只提供纯函数与守卫对象，不注册全局请求钩子，避免影响其他路由。
 */

/** 租户成员页路径（对应主仓 TenantUserController） */
export const TENANT_USER_PATH = '/Admin/TenantUser';

/**
 * 是否为租户成员页。
 *
 * @param path 路由路径
 * @returns 是否为 /Admin/TenantUser（忽略大小写与尾斜杠）
 */
export function isTenantUserPath(path?: string | null): boolean {
  const text = String(path ?? '').trim().replace(/\/+$/, '');
  return text.toLowerCase() === TENANT_USER_PATH.toLowerCase();
}

/**
 * 归一化路由中的租户编号。
 *
 * 只接受正整数；数组取最后一项（浏览器重复参数以最后一项为准），非法值返回 0，表示不提交。
 *
 * @param value 路由查询值
 * @returns 合法租户编号或 0
 */
export function normalizeTenantId(value: unknown): number {
  const raw = Array.isArray(value) ? value[value.length - 1] : value;
  if (raw === null || raw === undefined) return 0;
  const text = String(raw).trim();
  if (!/^\d+$/.test(text)) return 0;
  const id = Number(text);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

/**
 * 删除所有大小写变体的 TenantId 参数。
 *
 * 后端 `Pager` 的参数读取不区分大小写，`TenantId` 与 `tenantId` 同时出现时
 * 合并结果不可控；租户成员页必须只保留唯一的路由租户值。
 *
 * @param params 原始请求参数
 * @returns 已去除 TenantId/tenantId/TENANTID 等全部变体的新对象
 */
export function stripTenantIdParams(params: Record<string, unknown> = {}): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params ?? {})) {
    if (key.toLowerCase() === 'tenantid') continue;
    result[key] = value;
  }
  return result;
}

/** 作用域快照：代数用于识别旧请求与旧确认 */
export interface TenantScopeSnapshot {
  /** 作用域代数，每次租户切换或离页都会推进 */
  epoch: number;
  /** 当前生效租户编号，0 表示非租户页面 */
  tenantId: number;
}

/** 危险操作快照：确认前固定租户代数、目标路径、筛选条件、选中项与行数 */
export interface ScopedActionSnapshot extends TenantScopeSnapshot {
  /** 确认时的路由目标，执行时不再读取新的 typePath */
  type: string;
  /** 确认时的查询条件（已附加 tenantId） */
  params: Record<string, unknown>;
  /** 确认时的选中项副本 */
  keys: (string | number)[];
  /** 确认时的影响行数 */
  total: number;
}

/**
 * 租户作用域守卫。
 *
 * 使用方在每次租户切换时调用 {@link setTenant}，离页时调用 {@link invalidate}；
 * 在途请求与确认框执行前用 {@link isCurrent} 校验快照，避免旧操作影响当前租户。
 */
export class TenantScope {
  #epoch = 0;
  #tenantId = 0;

  /** 当前作用域代数 */
  get epoch(): number {
    return this.#epoch;
  }

  /** 当前租户编号，0 表示非租户页面 */
  get tenantId(): number {
    return this.#tenantId;
  }

  /**
   * 更新当前租户；租户变化时推进代数，使全部在途请求与旧确认失效。
   *
   * @param value 路由租户编号
   * @returns 是否发生变化
   */
  setTenant(value: unknown): boolean {
    const id = normalizeTenantId(value);
    if (id === this.#tenantId) return false;
    this.#tenantId = id;
    this.#epoch += 1;
    return true;
  }

  /** 离开页面或重建时作废全部在途操作 */
  invalidate(): void {
    this.#epoch += 1;
  }

  /** 生成当前作用域快照 */
  snapshot(): TenantScopeSnapshot {
    return { epoch: this.#epoch, tenantId: this.#tenantId };
  }

  /**
   * 快照是否仍属于当前作用域。
   *
   * 同时比较代数与租户编号，覆盖 A→B→A 场景：即便租户编号回到 A，
   * 旧代数的请求与确认也已失效。
   *
   * @param snapshot 请求或确认时保存的快照
   * @returns 是否仍然有效
   */
  isCurrent(snapshot?: TenantScopeSnapshot | null): boolean {
    return !!snapshot && snapshot.epoch === this.#epoch && snapshot.tenantId === this.#tenantId;
  }

  /**
   * 为请求参数附加租户编号。
   *
   * 处于租户成员页时，先删除 TenantId 的所有大小写变体，再写入唯一的小写
   * `tenantId`；非租户页保持原参数，避免影响其他路由的普通搜索字段。
   *
   * @param params 原始请求参数
   * @param tenantId 指定租户编号，默认使用当前租户
   * @param scoped 是否处于租户成员页作用域
   * @returns 新的参数对象
   */
  withTenant(params: Record<string, unknown> = {}, tenantId = this.#tenantId, scoped = tenantId > 0): Record<string, unknown> {
    if (!scoped) return { ...params };
    const result = stripTenantIdParams(params);
    if (tenantId > 0) result.tenantId = tenantId;
    return result;
  }
}

/**
 * 创建危险操作快照。
 *
 * 参数与选中项都做浅拷贝，确认后即使页面筛选或选择发生变化，也不会串到旧操作。
 *
 * @param scope 当前租户作用域
 * @param type 目标路由
 * @param params 当前筛选条件
 * @param keys 当前选中项
 * @param total 当前影响行数
 * @param scoped 是否处于租户成员页作用域
 * @returns 危险操作快照
 */
export function createScopedActionSnapshot(
  scope: TenantScope,
  type: string,
  params: Record<string, unknown>,
  keys: (string | number)[] = [],
  total = 0,
  scoped = scope.tenantId > 0,
): ScopedActionSnapshot {
  const snapshot = scope.snapshot();
  return {
    ...snapshot,
    type,
    params: scope.withTenant(params, snapshot.tenantId, scoped),
    keys: [...keys],
    total,
  };
}
