import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  clearPageMetaCache: vi.fn(),
}));

vi.mock('@newlifex/cube', () => ({
  createApiClient: vi.fn(() => ({})),
  createRequest: vi.fn(() => (config: unknown) => mocks.request(config)),
  clearPageMetaCache: mocks.clearPageMetaCache,
}));
vi.mock('@/api', () => ({ default: { tokenManager: {} } }));

const TENANT_KEY = 'cube.arco.tenant';

/** 每个用例使用全新的模块实例，避免上一个用例成功后持有的切换锁泄漏 */
async function loadApi() {
  vi.resetModules();
  const api = await import('@/api/tenants');
  const tenants = await import('@/utils/myTenants');
  return { ...api, ...tenants };
}

describe('租户专用接口', () => {
  const store = new Map<string, string>();
  const reload = vi.fn();

  beforeEach(() => {
    store.clear();
    store.set(TENANT_KEY, 'OLD');
    reload.mockReset();
    mocks.request.mockReset();
    mocks.clearPageMetaCache.mockReset();
    vi.stubGlobal('window', {
      location: { reload },
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
        removeItem: (key: string) => store.delete(key),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('code=0 且 data=true：POST 查询参数，清旧租户编码并刷新，成功后持锁到刷新', async () => {
    const { switchTenantAndReload, tenantSwitching } = await loadApi();
    mocks.request.mockResolvedValue({ code: 0, data: true });
    await switchTenantAndReload(0);
    expect(mocks.request).toHaveBeenCalledWith({ url: '/Auth/SwitchTenant', method: 'post', params: { tenantId: 0 } });
    expect(store.has(TENANT_KEY)).toBe(false);
    expect(mocks.clearPageMetaCache).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(tenantSwitching.value).toBe(0);
  });

  it('HTML、204、空体、data≠true 都按失败：不清旧编码、不刷新，并释放锁', async () => {
    const { switchTenantAndReload, tenantSwitching, TenantSwitchError } = await loadApi();
    for (const response of ['<!doctype html>', undefined, '', { code: 0 }, { code: 0, data: false }, { code: 1, data: true }]) {
      mocks.request.mockResolvedValueOnce(response);
      await expect(switchTenantAndReload(2)).rejects.toBeInstanceOf(TenantSwitchError);
      expect(tenantSwitching.value).toBeNull();
    }
    expect(store.get(TENANT_KEY)).toBe('OLD');
    expect(mocks.clearPageMetaCache).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it('请求本身失败（HTTP/网络）时原样抛出，不清旧编码、不刷新，并释放锁', async () => {
    const { switchTenantAndReload, tenantSwitching } = await loadApi();
    const failure = new Error('boom');
    mocks.request.mockRejectedValue(failure);
    await expect(switchTenantAndReload(2)).rejects.toBe(failure);
    expect(store.get(TENANT_KEY)).toBe('OLD');
    expect(reload).not.toHaveBeenCalled();
    expect(tenantSwitching.value).toBeNull();
  });

  it('非法租户编号在发请求前就被拒绝，也不占锁', async () => {
    const { switchTenantAndReload, tenantSwitching } = await loadApi();
    await expect(switchTenantAndReload(-1)).rejects.toBeInstanceOf(RangeError);
    expect(mocks.request).not.toHaveBeenCalled();
    expect(tenantSwitching.value).toBeNull();
  });

  it('切换进行中重复调用被拒绝（不发第二个请求），失败释放后可再次切换', async () => {
    const { switchTenantAndReload, tenantSwitching, TenantSwitchBusyError } = await loadApi();
    let release!: (value: unknown) => void;
    mocks.request.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));

    const first = switchTenantAndReload(2);
    expect(tenantSwitching.value).toBe(2);
    await expect(switchTenantAndReload(3)).rejects.toBeInstanceOf(TenantSwitchBusyError);
    await expect(switchTenantAndReload(0)).rejects.toBeInstanceOf(TenantSwitchBusyError);
    expect(mocks.request).toHaveBeenCalledTimes(1);
    // 被拒绝的调用不得释放进行中的那把锁
    expect(tenantSwitching.value).toBe(2);

    release({ code: 0, data: false });
    await expect(first).rejects.toBeDefined();
    expect(tenantSwitching.value).toBeNull();

    mocks.request.mockResolvedValueOnce({ code: 0, data: true });
    await switchTenantAndReload(3);
    expect(reload).toHaveBeenCalledTimes(1);
    // 成功后持锁，刷新前任何入口都不能再发起
    await expect(switchTenantAndReload(4)).rejects.toBeInstanceOf(TenantSwitchBusyError);
  });

  it('租户列表：只有 code=0 的合法响应才被接受，204/HTML/空对象等一律抛加载失败', async () => {
    const { fetchTenants, TenantLoadError } = await loadApi();
    mocks.request.mockResolvedValueOnce({
      code: 0,
      data: {
        enableTenant: true,
        currentTenantId: 1,
        isSystemAdmin: false,
        items: [{ tenantId: 1, name: 'A', enable: true, tenantEnable: true, canSwitch: true }],
      },
    });
    expect((await fetchTenants()).items).toHaveLength(1);

    for (const response of [
      undefined,
      '<!doctype html>',
      { code: 0, data: {} },
      { code: 0, data: { items: [] } },
      { code: 0, data: { enableTenant: true } },
      { code: 0, data: { enableTenant: true, currentTenantId: 1, items: [] } },
      { code: 0, data: { enableTenant: false, isSystemAdmin: false, items: [] } },
    ]) {
      mocks.request.mockResolvedValueOnce(response);
      await expect(fetchTenants()).rejects.toBeInstanceOf(TenantLoadError);
    }
    expect(mocks.request).toHaveBeenLastCalledWith({ url: '/Auth/Tenants', method: 'get' });
  });

  it('退出前清租户选择：POST tenantId=0、清旧编码且不触发整页刷新，完成后释放锁', async () => {
    const { resetTenantSelection, tenantSwitching } = await loadApi();
    mocks.request.mockResolvedValueOnce({ code: 0, data: true });

    await resetTenantSelection();
    expect(mocks.request).toHaveBeenCalledWith({ url: '/Auth/SwitchTenant', method: 'post', params: { tenantId: 0 } });
    expect(store.has(TENANT_KEY)).toBe(false);
    expect(mocks.clearPageMetaCache).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
    expect(tenantSwitching.value).toBeNull();
  });

  it('退出前清租户失败时释放锁且保留本地编码', async () => {
    const { resetTenantSelection, tenantSwitching } = await loadApi();
    mocks.request.mockResolvedValueOnce({ code: 1, data: false, message: 'nope' });

    await expect(resetTenantSelection()).rejects.toBeDefined();
    expect(store.get(TENANT_KEY)).toBe('OLD');
    expect(reload).not.toHaveBeenCalled();
    expect(tenantSwitching.value).toBeNull();
  });
});
