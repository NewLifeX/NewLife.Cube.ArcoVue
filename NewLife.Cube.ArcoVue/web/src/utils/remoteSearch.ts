/**
 * 关联表远程搜索的行映射（SPA-20r）。
 *
 * 纯函数，便于单测覆盖「提交关联键、显示显示名」这一关键约定：
 * - 提交的是 `mapProvider.key`（关联键，如 Tenant.Id）；
 * - 显示的是 `mapProvider.display` 对应的**显示名**（如 Tenant.Name），显示名缺失才退回主键；
 * - 后端行数据可能按 camelCase（`{ id, name }`）或 PascalCase（`{ Id, Name }`）下发，取值一律大小写不敏感。
 */

/** 一个下拉选项 */
export interface RemoteOption {
  /** 提交值（关联键） */
  value: number | string;
  /** 显示文本（显示名） */
  label: string;
}

/** 从行对象取键值，兼容大小写差异 */
function pick(row: Record<string, unknown> | null | undefined, name: string | undefined): unknown {
  if (!row || !name) return undefined;
  if (name in row) return row[name];
  const lower = name.toLowerCase();
  for (const key of Object.keys(row)) {
    if (key.toLowerCase() === lower) return row[key];
  }
  return undefined;
}

/**
 * 解析关联行里显示字段的真实键名。
 *
 * `mapProvider.display` 是表主字段名（Tenant → `Name`）；行数据一般按 camelCase 下发，
 * 所以按「display → DisplayName → Name → Code」逐个大小写不敏感匹配。
 *
 * @param row 关联表行
 * @param display `mapProvider.display` 声明的显示字段名
 * @returns 命中的键名；都没有时返回 undefined
 */
export function resolveLabelKey(row: Record<string, unknown> | null | undefined, display: string): string | undefined {
  if (!row) return undefined;
  const candidates = [display, 'DisplayName', 'Name', 'Code'].filter((item) => !!item);
  const keys = Object.keys(row);
  for (const candidate of candidates) {
    const lower = candidate.toLowerCase();
    const hit = keys.find((key) => key.toLowerCase() === lower);
    if (hit) return hit;
  }
  return undefined;
}

/** 是否为可用的关联键值 */
function isUsableKey(value: unknown): value is number | string {
  return value !== undefined && value !== null && value !== '';
}

/**
 * 把关联表行转换成下拉选项。
 *
 * @param row 关联表行
 * @param keyName `mapProvider.key`，缺省 Id
 * @param display `mapProvider.display`，缺省 Name
 * @returns 下拉选项；缺少关联键时返回 null
 */
export function toRemoteOption(
  row: Record<string, unknown> | null | undefined,
  keyName = 'Id',
  display = 'Name',
): RemoteOption | null {
  if (!row) return null;
  const raw = pick(row, keyName) ?? pick(row, 'Id') ?? pick(row, 'id');
  if (!isUsableKey(raw)) return null;

  const labelKey = resolveLabelKey(row, display);
  // 显示名缺失时退回主键，保证不出现「undefined」；但提交值始终是关联键
  const label = labelKey === undefined ? raw : (pick(row, labelKey) ?? raw);
  return { value: raw, label: String(label) };
}

/**
 * 解包实体列表响应。
 *
 * 后端返回 `{code:0,data:[…]}`；也兼容裸数组与再包一层 `data` 的形状。
 *
 * @param payload 响应体
 * @returns 行数组
 */
export function readEntityRows(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload as Record<string, unknown>[];
  if (!payload || typeof payload !== 'object') return [];
  const data = (payload as { data?: unknown }).data;
  if (Array.isArray(data)) return data as Record<string, unknown>[];
  if (data && typeof data === 'object' && Array.isArray((data as { data?: unknown }).data)) {
    return (data as { data: Record<string, unknown>[] }).data;
  }
  return [];
}
