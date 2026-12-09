/**
 * 关联表远程搜索的行映射（SPA-20r）。
 *
 * 纯函数，便于单测覆盖「提交关联键、显示显示名」这一关键约定：
 * - 提交的是 `mapProvider.key`（关联键，如 Tenant.Id）；
 * - 显示的是 `mapProvider.display` 对应的**显示名**（如 Tenant.Name），显示名缺失才退回主键；
 * - 后端行数据可能按 camelCase（`{ id, name }`）或 PascalCase（`{ Id, Name }`）下发，取值一律大小写不敏感。
 */

import { extractMapRows, isUserProvider as isUserProviderShared, toMapOption as toMapOptionShared } from '@newlifex/cube';

/** 一个下拉选项 */
export interface RemoteOption {
  /** 提交值（关联键） */
  value: number | string;
  /** 显示文本（显示名） */
  label: string;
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

/**
 * 关联行转下拉选项。
 *
 * 键与显示字段的归一走共享包（键取 `keyName`，取不到回落 Id；显示字段逐级退回）。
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
  const one = toMapOptionShared({ key: keyName, display }, row);
  return one ? { value: one.value, label: one.label } : null;
}

/**
 * 是否为用户实体（走 `/Cube/UserSearch` 专用检索）。
 *
 * 判定已上收到 `@newlifex/cube`。
 *
 * @param provider 关联表信息
 * @returns 用户实体返回 true
 */
export function isUserProvider(provider: { entity?: string } | null | undefined): boolean {
  return isUserProviderShared(provider);
}

/**
 * 关联实体的列表接口地址。
 *
 * 后端 `mapProvider.area` 按控制器命名空间反查区域注册表得出（`Tenant` → Admin、`Area` → Cube）。
 * 实测：`/api/Tenant?q=` → 404（`ApiPrefixRewriteMiddleware` 去掉 `/api` 后是 `/Tenant`，无此控制器），
 * 而 `/api/Admin/Tenant?q=` → 200；`/api/Cube/Area` → 200 而 `/api/Admin/Area` → 404。
 * 因此区域不能硬编码，必须按 `area` 拼接；旧后端不下发 `area` 时回退 `Admin`，行为与之前一致。
 *
 * 注意不要拼 `/Index`：`/api/Admin/Tenant/Index` 会被当成数据名，返回
 * `{"code":500,"message":"要查看的数据[Index]不存在！"}`。
 *
 * @param entity 关联实体名，如 Tenant / Area
 * @param area `mapProvider.area`，缺省回退 Admin
 * @returns 形如 `/api/Admin/Tenant`、`/api/Cube/Area` 的地址；实体名为空时返回空串
 */
export function entityApiPath(entity: string | undefined, area: string | undefined): string {
  const name = String(entity ?? '').trim();
  if (!name) return '';
  // 区域名只取最后一段并去掉可能的 "Area" 后缀，避免拼出 /api/AdminArea/…
  const region = (String(area ?? '').trim() || 'Admin').split('.').pop()!.replace(/Area$/i, '') || 'Admin';
  return `/api/${region}/${name}`;
}

/**
 * 解包实体列表响应。
 *
 * 实现已上收到 `@newlifex/cube`，兼容信封与裸数组。
 *
 * @param payload 响应体
 * @returns 行数组
 */
export function readEntityRows(payload: unknown): Record<string, unknown>[] {
  return extractMapRows(payload);
}
