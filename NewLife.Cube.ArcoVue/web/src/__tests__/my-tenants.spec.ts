import { describe, expect, it } from 'vitest';
import {
  buildSwitchTenantRequest,
  buildTenantOptions,
  canSwitchTenant,
  disabledReasonsOf,
  ensureSwitchSucceeded,
  hasSwitchTarget,
  isCurrentTenant,
  isUnauthorizedError,
  joinTimeText,
  normalizeTenantResult,
  parseTenantResponse,
  resolveCurrentTenant,
  showSystemTenantConsole,
  TenantLoadError,
  TenantSwitchError,
  tenantErrorMessage,
  tenantNameOf,
  tenantSummaryState,
  tenantSummaryTags,
  toTenantRows,
} from '@/utils/myTenants';

function membership(tenantId: number, extra: Record<string, unknown> = {}) {
  return {
    tenantId,
    code: `t${tenantId}`,
    name: `租户${tenantId}`,
    enable: true,
    tenantEnable: true,
    roleNames: '成员',
    joinTime: '2026-01-02T03:04:05',
    isCurrent: false,
    canSwitch: true,
    ...extra,
  };
}

describe('我的租户数据归一', () => {
  it('空数据与非法条目归一为安全默认值', () => {
    expect(normalizeTenantResult(null)).toEqual({
      enableTenant: false,
      currentTenantId: 0,
      tenantMode: 0,
      isSystemAdmin: false,
      items: [],
    });
    const result = normalizeTenantResult({ enableTenant: true, currentTenantId: '5', items: [null, 'x', { tenantId: 0 }, membership(5)] });
    expect(result.currentTenantId).toBe(5);
    expect(result.items.map((item) => item.tenantId)).toEqual([5]);
  });

  it('超过 10 条的成员关系全部保留，不做分页截断', () => {
    const items = Array.from({ length: 23 }, (_, index) => membership(index + 1));
    const rows = toTenantRows(normalizeTenantResult({ enableTenant: true, currentTenantId: 3, items }));
    expect(rows).toHaveLength(23);
    expect(rows.filter((row) => row.isCurrent).map((row) => row.tenantId)).toEqual([3]);
    // 当前租户本身不再提供切换入口
    expect(rows.filter((row) => row.canSwitch)).toHaveLength(22);
  });

  it('停用成员关系与停用租户分别给出停用原因', () => {
    expect(disabledReasonsOf(membership(1))).toEqual([]);
    expect(disabledReasonsOf(membership(1, { enable: false }))).toEqual(['tenant.reason.membership']);
    expect(disabledReasonsOf(membership(1, { tenantEnable: false }))).toEqual(['tenant.reason.tenant']);
    expect(disabledReasonsOf(membership(1, { enable: false, tenantEnable: false }))).toEqual([
      'tenant.reason.membership',
      'tenant.reason.tenant',
    ]);
    const [row] = toTenantRows(normalizeTenantResult({ enableTenant: true, items: [membership(1, { enable: false, canSwitch: false })] }));
    expect(row.enabled).toBe(false);
    expect(row.canSwitch).toBe(false);
  });

  it('canSwitch 以后端为准：停用成员关系的系统管理员仍可切换', () => {
    const adminRow = membership(9, { enable: false, canSwitch: true });
    expect(canSwitchTenant(adminRow, 1)).toBe(true);
    expect(canSwitchTenant(membership(9, { canSwitch: false }), 1)).toBe(false);
    // 后端缺失 canSwitch 时不可擅自放开
    expect(canSwitchTenant({ tenantId: 9 }, 1)).toBe(false);
  });

  it('当前租户判定：isCurrent 优先，其次编号；0 不匹配任何租户', () => {
    expect(isCurrentTenant({ tenantId: 7, isCurrent: true }, 0)).toBe(true);
    expect(isCurrentTenant({ tenantId: 7 }, 7)).toBe(true);
    expect(isCurrentTenant({ tenantId: 7 }, 0)).toBe(false);
  });

  it('加入时间：0001 年或缺失显示 -', () => {
    expect(joinTimeText('2026-01-02T03:04:05')).toBe('2026-01-02 03:04:05');
    expect(joinTimeText('0001-01-01T00:00:00')).toBe('-');
    expect(joinTimeText(undefined)).toBe('-');
  });

  it('租户显示名依次回退名称、编码、编号', () => {
    expect(tenantNameOf({ tenantId: 1, name: 'A', code: 'a' })).toBe('A');
    expect(tenantNameOf({ tenantId: 1, code: 'a' })).toBe('a');
    expect(tenantNameOf({ tenantId: 1 })).toBe('#1');
  });
});

describe('当前租户与管理后台入口', () => {
  it('系统管理员进入非成员租户时回退 /Auth/Info 的租户名', () => {
    const data = normalizeTenantResult({ enableTenant: true, currentTenantId: 88, isSystemAdmin: true, items: [membership(1)] });
    expect(resolveCurrentTenant(data, { tenantId: 88, tenantName: '外部租户', tenantCode: 'ext' })).toEqual({
      name: '外部租户',
      code: 'ext',
      isAdminConsole: false,
    });
  });

  it('管理后台（0）没有租户名；成员租户取成员关系名称', () => {
    const admin = normalizeTenantResult({ enableTenant: true, currentTenantId: 0, isSystemAdmin: true, items: [] });
    expect(resolveCurrentTenant(admin, null).isAdminConsole).toBe(true);
    const member = normalizeTenantResult({ enableTenant: true, currentTenantId: 1, items: [membership(1)] });
    expect(resolveCurrentTenant(member, null).name).toBe('租户1');
  });

  it('仅系统管理员且位于租户内才显示返回管理后台', () => {
    const inTenant = normalizeTenantResult({ enableTenant: true, currentTenantId: 1, isSystemAdmin: true, items: [] });
    expect(showSystemTenantConsole(inTenant)).toBe(true);
    expect(showSystemTenantConsole({ ...inTenant, currentTenantId: 0 })).toBe(false);
    expect(showSystemTenantConsole({ ...inTenant, isSystemAdmin: false })).toBe(false);
    expect(showSystemTenantConsole({ ...inTenant, enableTenant: false })).toBe(false);
    expect(showSystemTenantConsole(null)).toBe(false);
  });
});

describe('切换请求构造', () => {
  it('tenantId=0 原样保留，不按真值过滤', () => {
    expect(buildSwitchTenantRequest(0)).toEqual({ params: { tenantId: 0 } });
    expect(buildSwitchTenantRequest(12)).toEqual({ params: { tenantId: 12 } });
  });

  it('非法编号直接拒绝，不下发请求', () => {
    expect(() => buildSwitchTenantRequest(-1)).toThrow(RangeError);
    expect(() => buildSwitchTenantRequest(1.5)).toThrow(RangeError);
    expect(() => buildSwitchTenantRequest(Number.NaN)).toThrow(RangeError);
  });
});

describe('错误消息提取', () => {
  it('HTTP 错误优先使用后端响应体 message', () => {
    for (const status of [400, 403, 500, 503]) {
      const error = Object.assign(new Error(`Request failed with status code ${status}`), {
        response: { status, data: { code: status, message: `后端消息 ${status}` } },
      });
      expect(tenantErrorMessage(error, 'fallback')).toBe(`后端消息 ${status}`);
    }
  });

  it('业务错误使用 ApiError 消息，缺失消息时回退', () => {
    const business = Object.assign(new Error('租户不存在'), { name: 'ApiError', code: 500 });
    expect(tenantErrorMessage(business, 'fallback')).toBe('租户不存在');
    const generated = Object.assign(new Error('API error: 500'), { name: 'ApiError', code: 500 });
    expect(tenantErrorMessage(generated, 'fallback')).toBe('fallback');
  });

  it('网络错误与超时不暴露 axios 文案，使用回退文案', () => {
    expect(tenantErrorMessage(new Error('Network Error'), 'fallback')).toBe('fallback');
    expect(tenantErrorMessage(new Error('timeout of 50000ms exceeded'), 'fallback')).toBe('fallback');
    expect(tenantErrorMessage(undefined, 'fallback')).toBe('fallback');
  });

  it('只有数字 401/4001 业务码与 HTTP 401 依赖全局未授权跳转，其它形态（含字符串码）都在页内显示', () => {
    expect(isUnauthorizedError({ response: { status: 401 } })).toBe(true);
    expect(isUnauthorizedError({ name: 'ApiError', code: 401 })).toBe(true);
    expect(isUnauthorizedError({ name: 'ApiError', code: 4001 })).toBe(true);
    expect(isUnauthorizedError({ response: { status: 403 } })).toBe(false);
    expect(isUnauthorizedError({ name: 'ApiError', code: '401' })).toBe(false);
    expect(isUnauthorizedError({ name: 'ApiError', code: '4001' })).toBe(false);
    expect(isUnauthorizedError({ name: 'Error', code: 401 })).toBe(false);
    expect(isUnauthorizedError({ response: { status: '401' } })).toBe(false);
    expect(isUnauthorizedError(null)).toBe(false);
    // 字符串码的业务错误有后端 message 时直接显示
    expect(tenantErrorMessage(Object.assign(new Error('会话已失效'), { name: 'ApiError', code: '401' }), 'fallback')).toBe('会话已失效');
  });
});

describe('个人资料租户摘要', () => {
  it('摘要标签来自全部成员关系，并标出当前与停用', () => {
    const data = normalizeTenantResult({
      enableTenant: true,
      currentTenantId: 2,
      items: [membership(1, { enable: false }), membership(2)],
    });
    expect(tenantSummaryTags(data)).toEqual([
      { tenantId: 1, label: '租户1', isCurrent: false, enabled: false },
      { tenantId: 2, label: '租户2', isCurrent: true, enabled: true },
    ]);
    expect(tenantSummaryState({ summary: data, loading: false, failed: false })).toBe('ready');
  });

  it('有成员关系但全部不可切换时仍是 ready 且标签完整，不会被当作“未加入租户”', () => {
    const data = normalizeTenantResult({
      enableTenant: true,
      currentTenantId: 0,
      items: [membership(1, { enable: false, canSwitch: false }), membership(2, { tenantEnable: false, canSwitch: false })],
    });
    expect(tenantSummaryState({ summary: data, loading: false, failed: false }, { enableTenant: true })).toBe('ready');
    expect(tenantSummaryTags(data).map((tag) => tag.tenantId)).toEqual([1, 2]);
  });

  it('未返回时不使用 /Auth/Info.tenants 推断：加载中显示加载态，失败只显示错误', () => {
    const user = { enableTenant: true, tenantId: 3, tenants: [{ id: 3, name: '三号' }] };
    expect(tenantSummaryState({ summary: null, loading: true, failed: false }, user)).toBe('loading');
    expect(tenantSummaryState({ summary: null, loading: false, failed: true }, user)).toBe('error');
    expect(tenantSummaryTags(null)).toEqual([]);
  });

  it('后端确认未开启多租户时不展示摘要；Info 否认多租户时加载/失败也不占位', () => {
    const off = normalizeTenantResult({ enableTenant: false });
    expect(tenantSummaryState({ summary: off, loading: false, failed: false }, { enableTenant: true })).toBe('hidden');
    expect(tenantSummaryTags(off)).toEqual([]);
    expect(tenantSummaryState({ summary: null, loading: true, failed: false }, { enableTenant: false })).toBe('hidden');
    expect(tenantSummaryState({ summary: null, loading: false, failed: true }, { enableTenant: false })).toBe('hidden');
    expect(tenantSummaryState({ summary: null, loading: false, failed: false }, { enableTenant: true })).toBe('hidden');
  });

  it('/Auth/Info 未返回或未知时，租户请求加载中显示加载态、失败显示错误，只有明确 enableTenant=false 才隐藏', () => {
    for (const user of [undefined, null, {}, { enableTenant: undefined }]) {
      expect(tenantSummaryState({ summary: null, loading: true, failed: false }, user)).toBe('loading');
      expect(tenantSummaryState({ summary: null, loading: false, failed: true }, user)).toBe('error');
    }
    expect(tenantSummaryState({ summary: null, loading: true, failed: false }, { enableTenant: false })).toBe('hidden');
  });
});

describe('/Auth/Tenants 响应严格解析', () => {
  const okBody = (data: unknown) => ({ code: 0, data });
  const body = (extra: Record<string, unknown> = {}) =>
    okBody({ enableTenant: true, currentTenantId: 2, isSystemAdmin: false, items: [membership(2)], ...extra });

  it('合法响应：必需字段齐全，items 可为空数组；未开启多租户也要给全字段', () => {
    const on = parseTenantResponse(body());
    expect(on.enableTenant).toBe(true);
    expect(on.currentTenantId).toBe(2);
    expect(on.items).toHaveLength(1);
    expect(parseTenantResponse(body({ currentTenantId: 0, isSystemAdmin: true, items: [] })).isSystemAdmin).toBe(true);
    const off = parseTenantResponse(okBody({ enableTenant: false, currentTenantId: 0, isSystemAdmin: false, items: [] }));
    expect(off.enableTenant).toBe(false);
  });

  it('204、HTML、空体、data:{}、缺任一必需字段、类型不符、非法条目一律是加载失败，不用默认值补齐', () => {
    const missing = (key: string) => {
      const data: Record<string, unknown> = { enableTenant: true, currentTenantId: 2, isSystemAdmin: false, items: [membership(2)] };
      delete data[key];
      return okBody(data);
    };
    const item = (extra: Record<string, unknown>) => body({ items: [{ ...membership(2), ...extra }] });
    const failures: unknown[] = [
      undefined,
      null,
      '',
      '<!doctype html><html></html>',
      okBody(undefined),
      okBody(null),
      okBody({}),
      missing('enableTenant'),
      missing('currentTenantId'),
      missing('isSystemAdmin'),
      missing('items'),
      body({ enableTenant: 'true' }),
      body({ currentTenantId: '2' }),
      body({ currentTenantId: -1 }),
      body({ currentTenantId: 1.5 }),
      body({ isSystemAdmin: 'false' }),
      body({ items: null }),
      body({ items: {} }),
      body({ items: [null] }),
      item({ tenantId: 0 }),
      item({ tenantId: '3' }),
      item({ enable: undefined }),
      item({ tenantEnable: undefined }),
      item({ canSwitch: undefined }),
      item({ canSwitch: 'true' }),
      { data: { enableTenant: false, currentTenantId: 0, isSystemAdmin: false, items: [] } },
      { code: 1, data: { enableTenant: false, currentTenantId: 0, isSystemAdmin: false, items: [] } },
    ];
    for (const value of failures) {
      expect(() => parseTenantResponse(value), JSON.stringify(value)).toThrow(TenantLoadError);
    }
  });

  it('加载失败带后端 message 时原样提示，缺失时用回退文案', () => {
    const withMessage = (() => {
      try {
        parseTenantResponse({ code: 0, message: '后端说明', data: {} });
      } catch (error) {
        return error;
      }
    })();
    expect(tenantErrorMessage(withMessage, 'fallback')).toBe('后端说明');
    expect(tenantErrorMessage(new TenantLoadError(), 'fallback')).toBe('fallback');
  });
});

describe('切换器可用性', () => {
  const user = (extra: Record<string, unknown>) => ({ enableTenant: true, tenantId: 1, isSystemAdmin: false, tenants: [{ id: 1, name: '一号' }], ...extra });

  it('普通用户只有当前租户时没有可用操作', () => {
    const options = buildTenantOptions(user({}), '管理后台');
    expect(options).toEqual([{ id: 1, name: '一号' }]);
    expect(hasSwitchTarget(options, 1)).toBe(false);
  });

  it('普通用户有其它可切换租户时显示', () => {
    const options = buildTenantOptions(user({ tenants: [{ id: 1, name: '一号' }, { id: 2, name: '二号' }] }), '管理后台');
    expect(hasSwitchTarget(options, 1)).toBe(true);
  });

  it('管理员在租户内即使只有当前租户也能返回管理后台(0)；已在管理后台且无租户时不显示', () => {
    const inTenant = buildTenantOptions(user({ isSystemAdmin: true }), '管理后台');
    expect(inTenant[0]).toEqual({ id: 0, name: '管理后台' });
    expect(hasSwitchTarget(inTenant, 1)).toBe(true);
    const atConsole = buildTenantOptions(user({ isSystemAdmin: true, tenantId: 0, tenants: [] }), '管理后台');
    expect(hasSwitchTarget(atConsole, 0)).toBe(false);
  });

  it('未开启多租户时没有选项', () => {
    expect(buildTenantOptions(user({ enableTenant: false }), '管理后台')).toEqual([]);
    expect(buildTenantOptions(null, '管理后台')).toEqual([]);
    expect(hasSwitchTarget([], 0)).toBe(false);
  });
});

describe('切换响应判定', () => {
  it('只有 code===0 且 data===true 才算成功', () => {
    expect(() => ensureSwitchSucceeded({ code: 0, data: true })).not.toThrow();
  });

  it('HTML 字符串、204/空体、缺少 code 或 data、code≠0、data≠true 一律失败', () => {
    const failures: unknown[] = [
      '<!doctype html><html></html>',
      '',
      undefined,
      null,
      {},
      { code: 0 },
      { code: 0, data: false },
      { code: 0, data: 'true' },
      { code: 1, data: true },
      { code: '0', data: true },
      { data: true },
    ];
    for (const value of failures) {
      expect(() => ensureSwitchSucceeded(value), JSON.stringify(value)).toThrow(TenantSwitchError);
    }
  });

  it('失败时带出后端 message，缺失时由页面使用回退文案', () => {
    expect(tenantErrorMessage(captureSwitchError({ code: 0, data: false, message: '切换被拒绝' }), 'fallback')).toBe('切换被拒绝');
    expect(tenantErrorMessage(captureSwitchError('<html></html>'), 'fallback')).toBe('fallback');
    expect(tenantErrorMessage(captureSwitchError(undefined), 'fallback')).toBe('fallback');
  });
});

function captureSwitchError(value: unknown): unknown {
  try {
    ensureSwitchSucceeded(value);
  } catch (error) {
    return error;
  }
  return undefined;
}
