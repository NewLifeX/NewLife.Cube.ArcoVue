import { describe, expect, it } from 'vitest';
import {
  TENANT_USER_PATH,
  createScopedActionSnapshot,
  isTenantUserPath,
  normalizeTenantId,
  stripTenantIdParams,
  TenantScope,
} from '@/utils/tenantScope';

describe('租户成员页作用域', () => {
  it('只识别 /Admin/TenantUser，忽略大小写与尾斜杠', () => {
    expect(TENANT_USER_PATH).toBe('/Admin/TenantUser');
    expect(isTenantUserPath('/Admin/TenantUser')).toBe(true);
    expect(isTenantUserPath('/admin/tenantuser/')).toBe(true);
    expect(isTenantUserPath('  /Admin/TenantUser/  ')).toBe(true);
    expect(isTenantUserPath('/Admin/TenantUser/Manage')).toBe(false);
    expect(isTenantUserPath('/Admin/User')).toBe(false);
    expect(isTenantUserPath(undefined)).toBe(false);
  });

  it('租户编号只接受正整数，数组取最后一项', () => {
    expect(normalizeTenantId('101')).toBe(101);
    expect(normalizeTenantId(202)).toBe(202);
    expect(normalizeTenantId(' 303 ')).toBe(303);
    expect(normalizeTenantId(['101', '202'])).toBe(202);
    expect(normalizeTenantId('0')).toBe(0);
    expect(normalizeTenantId('-1')).toBe(0);
    expect(normalizeTenantId('1.5')).toBe(0);
    expect(normalizeTenantId('abc')).toBe(0);
    expect(normalizeTenantId(null)).toBe(0);
    expect(normalizeTenantId(undefined)).toBe(0);
  });

  it('租户变化推进代数，相同租户不重复推进', () => {
    const scope = new TenantScope();
    expect(scope.tenantId).toBe(0);
    expect(scope.epoch).toBe(0);

    expect(scope.setTenant('101')).toBe(true);
    expect(scope.tenantId).toBe(101);
    expect(scope.epoch).toBe(1);

    expect(scope.setTenant('101')).toBe(false);
    expect(scope.epoch).toBe(1);

    expect(scope.setTenant('202')).toBe(true);
    expect(scope.epoch).toBe(2);

    scope.invalidate();
    expect(scope.epoch).toBe(3);
  });

  it('A→B→A 后旧代数快照仍然失效', () => {
    const scope = new TenantScope();
    scope.setTenant('101');
    const snapshotA = scope.snapshot();
    expect(scope.isCurrent(snapshotA)).toBe(true);

    scope.setTenant('202');
    expect(scope.isCurrent(snapshotA)).toBe(false);

    scope.setTenant('101');
    expect(scope.tenantId).toBe(101);
    expect(scope.isCurrent(snapshotA)).toBe(false);
    expect(scope.isCurrent(scope.snapshot())).toBe(true);
  });

  it('离页 invalidate 后所有旧快照失效', () => {
    const scope = new TenantScope();
    scope.setTenant('101');
    const snapshot = scope.snapshot();
    scope.invalidate();
    expect(scope.isCurrent(snapshot)).toBe(false);
  });

  it('移除 TenantId 的所有大小写变体', () => {
    expect(stripTenantIdParams({ TenantId: 999, tenantId: 888, TENANTID: 777, tenantiD: 666, q: 'alice' })).toEqual({ q: 'alice' });
  });

  it('租户页只保留唯一路由 tenantId，各种大小写变体全部剔除', () => {
    const scope = new TenantScope();
    scope.setTenant('202');
    const source = { q: 'alice', TenantId: 999, tenantId: 101, TENANTID: 777, pageIndex: 2 };
    const params = scope.withTenant(source, scope.tenantId, true);

    expect(params).toEqual({ q: 'alice', tenantId: 202, pageIndex: 2 });
    expect(source.TenantId).toBe(999);
    expect(source.tenantId).toBe(101);
  });

  it('非租户页保留普通 TenantId 搜索字段，租户页缺少有效 tenantId 时也不放行变体', () => {
    const noScope = new TenantScope();
    expect(noScope.withTenant({ q: 'x', TenantId: 5 })).toEqual({ q: 'x', TenantId: 5 });

    // 租户页但路由 tenantId 缺失/非法：剔除全部变体，且不补 tenantId
    expect(noScope.withTenant({ q: 'x', TenantId: 5, tenantId: 6 }, 0, true)).toEqual({ q: 'x' });
  });

  it('危险操作快照固定租户、筛选、选中项与行数', () => {
    const scope = new TenantScope();
    scope.setTenant('101');
    const selected = [11, 12];
    const captured = createScopedActionSnapshot(scope, '/Admin/TenantUser', { q: 'alice', TenantId: 999, tenantId: 888 }, selected, 45, true);

    expect(captured).toMatchObject({
      epoch: 1,
      tenantId: 101,
      type: '/Admin/TenantUser',
      params: { q: 'alice', tenantId: 101 },
      keys: [11, 12],
      total: 45,
    });

    // 后续修改选择项或切换租户都不能改变已捕获的快照
    selected.push(13);
    scope.setTenant('202');
    expect(captured.keys).toEqual([11, 12]);
    expect(captured.params.tenantId).toBe(101);
    expect(scope.isCurrent(captured)).toBe(false);
  });
});
