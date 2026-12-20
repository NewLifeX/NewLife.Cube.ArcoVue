/**
 * 列表限时分享纯逻辑：读取凭据、锁定查询、构造分享地址与解析响应。
 *
 * 分享凭据只通过请求头 `X-Share` 发送，不进入列表请求地址，也不随筛选条件复制。
 */

/** 分享结果 */
export interface ListShareResult {
  /** 可复制的绝对地址 */
  url: string;
  /** 过期时间文案（后端原始值） */
  expire: string;
  /** 撤销用凭据 */
  token: string;
}

const CREDENTIAL_KEYS = new Set([
  'share',
  'token',
  'access_token',
  'refresh_token',
  'authorization',
  'bearer',
  'act',
  'sharetenant',
]);

const SHARE_QUERY_SKIP = new Set([
  ...CREDENTIAL_KEYS,
  'pageindex',
  'pagesize',
  'sort',
  'desc',
]);

/**
 * 读取路由查询中的分享凭据。
 *
 * @param query 路由查询对象
 * @returns 非空凭据；缺失时为空串
 */
export function readShareToken(query: Record<string, unknown> | null | undefined): string {
  const raw = query?.token;
  const text = Array.isArray(raw) ? raw[0] : raw;
  return typeof text === 'string' ? text.trim() : '';
}

/**
 * 剔除请求参数中的凭据与内部参数。
 *
 * @param params 当前查询条件
 * @returns 可写入分享范围的新对象
 */
export function stripShareCredentialParams(params: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params ?? {})) {
    if (key.startsWith('_') || CREDENTIAL_KEYS.has(key.toLowerCase())) continue;
    if (value === undefined || value === null || value === '') continue;
    result[key] = value;
  }
  return result;
}

/**
 * 从分享链接读取锁定的筛选条件（去掉分页、凭据与排序）。
 *
 * @param query 路由查询对象
 * @returns 锁定条件；没有有效条件时返回 undefined
 */
export function readShareQuery(query: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!query) return undefined;
  const result: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(query)) {
    if (SHARE_QUERY_SKIP.has(key.toLowerCase())) continue;
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value === undefined || value === null || value === '' || typeof value === 'object') continue;
    result[key] = value;
  }
  return Object.keys(result).length ? result : undefined;
}

/**
 * 把后端返回的相对分享路径补成可复制的绝对地址。
 *
 * @param path 后端返回的地址
 * @param origin 当前站点 origin
 * @returns 绝对地址
 */
export function toAbsoluteShareUrl(path: string, origin: string): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const base = origin.replace(/\/$/, '');
  return base + (path.startsWith('/') ? path : `/${path}`);
}

/**
 * 解析分享接口业务体；缺 url 或 token 时返回 null。
 *
 * @param res 接口响应体（ApiResponse 或已解包对象）
 * @param origin 当前站点 origin
 * @returns 分享结果或 null
 */
export function readSharePayload(res: unknown, origin = ''): ListShareResult | null {
  if (!res || typeof res !== 'object') return null;
  const body = res as { data?: unknown; url?: unknown; expire?: unknown; token?: unknown };
  const data = (body.data && typeof body.data === 'object' ? body.data : body) as {
    url?: unknown;
    expire?: unknown;
    token?: unknown;
  };
  const url = typeof data.url === 'string' ? data.url : '';
  const token = typeof data.token === 'string' ? data.token : '';
  if (!url || !token) return null;
  return {
    url: toAbsoluteShareUrl(url, origin),
    expire: data.expire == null ? '' : String(data.expire),
    token,
  };
}
