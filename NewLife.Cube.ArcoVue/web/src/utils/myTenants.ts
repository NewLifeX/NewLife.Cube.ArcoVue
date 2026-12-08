/**
 * 我的租户（GET /Auth/Tenants）数据归一、判定与切换请求构造。
 *
 * 后端 SwitchTenant(Int32 tenantId) 是简单参数，按查询字符串绑定；tenantId=0 是合法的“管理后台”值，
 * 必须原样下发。站点请求层默认附加登录时保存的 X-Tenant，该请求头在服务端优先于查询参数与 Cookie，
 * 因此切换请求不得携带旧租户头。
 */
import { formatDateTime } from '@/utils/format';

/** 租户成员关系（对齐 /Auth/Tenants 的 items） */
export interface TenantMembership {
  /** 租户编号 */
  tenantId: number;
  /** 租户编码 */
  code?: string;
  /** 租户名称 */
  name?: string;
  /** 成员关系是否启用 */
  enable?: boolean;
  /** 租户是否启用 */
  tenantEnable?: boolean;
  /** 租户内角色名称 */
  roleNames?: string;
  /** 加入时间 */
  joinTime?: string;
  /** 是否当前租户（后端已按当前上下文计算） */
  isCurrent?: boolean;
  /** 是否允许切换（后端已综合成员关系、租户状态与系统管理员身份计算） */
  canSwitch?: boolean;
}

/** /Auth/Tenants 响应 */
export interface TenantMembershipResult {
  /** 是否启用多租户 */
  enableTenant: boolean;
  /** 当前租户编号。0=管理后台 */
  currentTenantId: number;
  /** 租户模式。0=未设置，1=管理后台，2=租户 */
  tenantMode: number;
  /** 是否系统管理员 */
  isSystemAdmin: boolean;
  /** 全部成员关系（含停用关系与停用租户） */
  items: TenantMembership[];
}

/** 停用原因的词条键 */
export type TenantDisabledReason = 'tenant.reason.membership' | 'tenant.reason.tenant';

/** 页面展示行：在成员关系上补齐状态与格式化文本 */
export interface TenantRow extends TenantMembership {
  /** 成员关系与租户同时启用 */
  enabled: boolean;
  /** 是否当前租户 */
  isCurrent: boolean;
  /** 当前行是否可切换（已排除当前租户） */
  canSwitch: boolean;
  /** 加入时间文本 */
  joinTimeText: string;
  /** 停用原因词条键，启用时为空 */
  disabledReasons: TenantDisabledReason[];
}

/** 切换请求：查询参数携带 tenantId；租户头由专用请求客户端保证不附加 */
export interface TenantSwitchRequest {
  params: { tenantId: number };
}

/** /Auth/Info 中与本功能相关的用户字段 */
export interface TenantUserLike {
  enableTenant?: boolean;
  tenantId?: number;
  tenantName?: string;
  tenantCode?: string;
  isSystemAdmin?: boolean;
}

/** 当前租户展示信息 */
export interface TenantCurrentView {
  name: string;
  code: string;
  isAdminConsole: boolean;
}

/** 判定当前租户。显式 isCurrent 优先，其次比较编号（0 表示管理后台，不匹配任何租户） */
export function isCurrentTenant(item: TenantMembership, currentTenantId?: number): boolean {
  if (item.isCurrent === true) return true;
  const current = Number(currentTenantId ?? 0);
  return current > 0 && item.tenantId === current;
}

/** 成员关系与租户是否同时启用（缺省字段按启用处理，兼容旧响应） */
export function isMembershipEnabled(item: TenantMembership): boolean {
  return item.enable !== false && item.tenantEnable !== false;
}

/** 停用原因：成员关系与租户各自独立，可同时存在 */
export function disabledReasonsOf(item: TenantMembership): TenantDisabledReason[] {
  const reasons: TenantDisabledReason[] = [];
  if (item.enable === false) reasons.push('tenant.reason.membership');
  if (item.tenantEnable === false) reasons.push('tenant.reason.tenant');
  return reasons;
}

/** 是否可切换：当前租户不可切换，且必须以后端 canSwitch=true 为准 */
export function canSwitchTenant(item: TenantMembership, currentTenantId?: number): boolean {
  return !isCurrentTenant(item, currentTenantId) && item.canSwitch === true;
}

/** 租户显示名称：名称 → 编码 → #编号 */
export function tenantNameOf(item: TenantMembership): string {
  return item.name || item.code || `#${item.tenantId}`;
}

function toInt(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) ? Math.trunc(num) : 0;
}

function normalizeMembership(value: unknown): TenantMembership | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const tenantId = toInt(raw.tenantId ?? raw.id);
  if (tenantId <= 0) return null;
  return {
    tenantId,
    code: typeof raw.code === 'string' ? raw.code : '',
    name: typeof raw.name === 'string' ? raw.name : '',
    enable: raw.enable === undefined ? undefined : raw.enable !== false,
    tenantEnable: raw.tenantEnable === undefined ? undefined : raw.tenantEnable !== false,
    roleNames: typeof raw.roleNames === 'string' ? raw.roleNames : '',
    joinTime: typeof raw.joinTime === 'string' ? raw.joinTime : undefined,
    isCurrent: raw.isCurrent === true,
    canSwitch: raw.canSwitch === true,
  };
}

/** 归一化 /Auth/Tenants 响应，容忍空数据、缺失集合与非法条目 */
export function normalizeTenantResult(value?: unknown): TenantMembershipResult {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const current = toInt(raw.currentTenantId);
  const items: TenantMembership[] = [];
  if (Array.isArray(raw.items)) {
    for (const entry of raw.items) {
      const item = normalizeMembership(entry);
      if (item) items.push(item);
    }
  }
  return {
    enableTenant: raw.enableTenant === true,
    currentTenantId: current > 0 ? current : 0,
    tenantMode: toInt(raw.tenantMode),
    isSystemAdmin: raw.isSystemAdmin === true,
    items,
  };
}

/** /Auth/Tenants 响应不符合契约（204、HTML、data 为空对象、缺 enableTenant、开启多租户但 items 非数组等） */
export class TenantLoadError extends Error {
  constructor(message = '') {
    super(message);
    this.name = 'TenantLoadError';
  }
}

/**
 * 严格解析 /Auth/Tenants 的完整响应体。
 *
 * 必须是 code===0 的 JSON；data 里的必需字段 enableTenant(布尔)、currentTenantId(≥0 整数)、
 * isSystemAdmin(布尔)、items(数组) 缺一不可，items 每一项都带有效租户编号和 enable/tenantEnable/canSwitch 布尔值。
 * 任何不满足都抛 TenantLoadError（按加载失败处理），不得用 0/false 等默认值补齐，
 * 也不能把“没解析出来”当成“未开启多租户”或“尚未加入任何租户”。
 */
export function parseTenantResponse(response: unknown): TenantMembershipResult {
  const res = response as { code?: unknown; data?: unknown; message?: unknown } | null | undefined;
  const message = res && typeof res === 'object' && typeof res.message === 'string' ? res.message.trim() : '';
  const fail = () => new TenantLoadError(message);
  if (!res || typeof res !== 'object' || res.code !== 0) throw fail();
  const data = res.data as Record<string, unknown> | null | undefined;
  if (!data || typeof data !== 'object') throw fail();
  if (typeof data.enableTenant !== 'boolean' || typeof data.isSystemAdmin !== 'boolean') throw fail();
  const current = data.currentTenantId;
  if (typeof current !== 'number' || !Number.isInteger(current) || current < 0) throw fail();
  if (!Array.isArray(data.items)) throw fail();
  for (const entry of data.items) {
    const item = entry as Record<string, unknown> | null;
    const id = item?.tenantId;
    if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) throw fail();
    if (typeof item?.enable !== 'boolean' || typeof item.tenantEnable !== 'boolean' || typeof item.canSwitch !== 'boolean') throw fail();
  }
  return normalizeTenantResult(data);
}

/** 加入时间文本：后端默认的 0001 年表示未记录 */
export function joinTimeText(value?: string): string {
  if (!value || value.startsWith('0001')) return '-';
  return formatDateTime(value) || '-';
}

/** 转为页面展示行（不分页、不截断） */
export function toTenantRows(value?: TenantMembershipResult | null): TenantRow[] {
  const data = value ?? normalizeTenantResult(null);
  return data.items.map((item) => ({
    ...item,
    enabled: isMembershipEnabled(item),
    isCurrent: isCurrentTenant(item, data.currentTenantId),
    canSwitch: canSwitchTenant(item, data.currentTenantId),
    joinTimeText: joinTimeText(item.joinTime),
    disabledReasons: disabledReasonsOf(item),
  }));
}

/** 系统管理员在租户内时显示“返回管理后台”入口 */
export function showSystemTenantConsole(value?: TenantMembershipResult | null): boolean {
  if (value?.enableTenant !== true || value.isSystemAdmin !== true) return false;
  return Number(value.currentTenantId ?? 0) !== 0;
}

/** 当前租户的成员关系；管理后台或未匹配时返回 null */
export function findCurrentTenant(value?: TenantMembershipResult | null): TenantMembership | null {
  if (!value) return null;
  return value.items.find((item) => isCurrentTenant(item, value.currentTenantId)) ?? null;
}

/**
 * 解析当前租户名称。
 *
 * 系统管理员可进入本人不是成员的租户，此时 /Auth/Tenants 的 items 没有对应关系，
 * 必须回退 /Auth/Info 的 tenantName（其次 tenantCode），不能显示 '-'。
 */
export function resolveCurrentTenant(value?: TenantMembershipResult | null, user?: TenantUserLike | null): TenantCurrentView {
  const item = findCurrentTenant(value);
  if (item) return { name: tenantNameOf(item), code: item.code || '', isAdminConsole: false };

  const current = value ? value.currentTenantId : toInt(user?.tenantId);
  if (current === 0) return { name: '', code: '', isAdminConsole: true };

  return {
    name: user?.tenantName || user?.tenantCode || `#${current}`,
    code: user?.tenantCode || '',
    isAdminConsole: false,
  };
}

/** 个人资料摘要中的租户标签 */
export interface TenantTag {
  tenantId: number;
  label: string;
  isCurrent: boolean;
  enabled: boolean;
}

/** 个人资料摘要状态 */
export type TenantSummaryState = 'hidden' | 'loading' | 'error' | 'ready';

/**
 * 摘要状态只由 /Auth/Tenants 的结果决定：
 * 已返回时按 enableTenant 显示或隐藏；未返回（加载中/失败）时，只有 /Auth/Info 明确 enableTenant=false
 * 才隐藏——/Auth/Info 未返回或未知时一律显示加载态/错误，不能因此把摘要藏起来。
 * 也不使用 /Auth/Info.tenants（只含可切换租户）推断“是否加入租户”。
 */
export function tenantSummaryState(
  input: { summary: TenantMembershipResult | null; loading: boolean; failed: boolean },
  user?: TenantUserLike | null,
): TenantSummaryState {
  if (input.summary) return input.summary.enableTenant ? 'ready' : 'hidden';
  if (user?.enableTenant === false) return 'hidden';
  if (input.loading) return 'loading';
  if (input.failed) return 'error';
  return 'hidden';
}

/** 摘要标签：全部成员关系（含停用关系与停用租户） */
export function tenantSummaryTags(summary?: TenantMembershipResult | null): TenantTag[] {
  if (!summary?.enableTenant) return [];
  return toTenantRows(summary).map((row) => ({
    tenantId: row.tenantId,
    label: tenantNameOf(row),
    isCurrent: row.isCurrent,
    enabled: row.enabled,
  }));
}

/** 切换已在进行：页内与顶栏共用一把锁，重复调用被拒绝（调用方应静默忽略） */
export class TenantSwitchBusyError extends Error {
  constructor() {
    super('Tenant switch is already in progress');
    this.name = 'TenantSwitchBusyError';
  }
}

/** 切换器选项（对齐共享包 TenantItem 的最小子集） */
export interface TenantOption {
  id: number;
  code?: string;
  name?: string;
}

/** 切换器数据源：/Auth/Info.tenants（只含可切换租户）；系统管理员额外提供“管理后台”(0) */
export function buildTenantOptions(
  user: (TenantUserLike & { tenants?: TenantOption[] }) | null | undefined,
  adminLabel: string,
): TenantOption[] {
  if (!user?.enableTenant) return [];
  const list = [...(user.tenants ?? [])];
  if (user.isSystemAdmin && !list.some((item) => item.id === 0)) list.unshift({ id: 0, name: adminLabel });
  return list;
}

/**
 * 是否存在可切换的目标：选项中必须有当前租户以外的项。
 * 普通用户只有当前租户时没有可用操作，不显示切换器；管理员在租户内仍有“管理后台”(0) 可返回。
 */
export function hasSwitchTarget(options: TenantOption[], currentTenantId?: number): boolean {
  const current = toInt(currentTenantId);
  return options.some((item) => item.id !== current);
}

/** 切换响应不符合“成功”契约（HTTP 200 的 HTML、204、空体、code≠0、data≠true） */
export class TenantSwitchError extends Error {
  constructor(message = '') {
    super(message);
    this.name = 'TenantSwitchError';
  }
}

/**
 * 确认切换成功：必须是 code===0 且 data===true 的 JSON 响应，其余一律按失败，
 * 调用方据此决定是否清除旧租户编码与刷新页面。
 */
export function ensureSwitchSucceeded(response: unknown): void {
  const res = response as { code?: unknown; data?: unknown; message?: unknown } | null | undefined;
  if (res && typeof res === 'object' && res.code === 0 && res.data === true) return;
  const message = res && typeof res === 'object' && typeof res.message === 'string' ? res.message.trim() : '';
  throw new TenantSwitchError(message);
}

/** 构造切换请求。tenantId=0 必须原样保留，不能按真值过滤 */
export function buildSwitchTenantRequest(tenantId: number): TenantSwitchRequest {
  if (!Number.isInteger(tenantId) || tenantId < 0) throw new RangeError(`Invalid tenantId: ${tenantId}`);
  return { params: { tenantId } };
}

interface ErrorLike {
  name?: unknown;
  code?: unknown;
  message?: unknown;
  response?: { status?: unknown; data?: { message?: unknown; code?: unknown } };
}

/** 错误的 HTTP 状态或业务码是否为 401（未授权由全局拦截统一跳登录，页面内不再提示） */
export function isUnauthorizedError(error: unknown): boolean {
  const err = (error ?? {}) as ErrorLike;
  if (err.response?.status === 401) return true;
  return err.name === 'ApiError' && (err.code === 401 || err.code === 4001);
}

/**
 * 从业务错误、HTTP 错误或通用异常中提取用户可读消息：优先后端真实 message，
 * 缺失时（含网络错误）使用回退文案。
 */
export function tenantErrorMessage(error: unknown, fallback: string): string {
  const err = (error ?? {}) as ErrorLike;
  const responseMessage = err.response?.data?.message;
  if (typeof responseMessage === 'string' && responseMessage.trim()) return responseMessage.trim();

  // 共享包在响应缺少 message 时生成 “API error: {code}”，不是后端真实消息
  const apiMessage = typeof err.message === 'string' ? err.message.trim() : '';
  if (err.name === 'ApiError') return apiMessage && !/^API error:/i.test(apiMessage) ? apiMessage : fallback;

  if (error instanceof Error) {
    const message = error.message.trim();
    // axios 的状态码/网络错误文案不是后端真实消息
    if (message && !/status code|network error|failed to fetch|timeout/i.test(message)) return message;
  }
  return fallback;
}
