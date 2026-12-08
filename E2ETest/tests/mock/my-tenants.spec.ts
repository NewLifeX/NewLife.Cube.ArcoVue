import { expect, test, type Page, type Request } from '@playwright/test';
import { installMockRoutes, json, ok, parseMockBaseUrl, readIndexHtml, waitForServer, type MockReply } from './support/mock-env';

/**
 * SPA-12 我的租户 mock 验收（不启动后端）。
 * 租户解析贴近后端 ManagerProviderHelper.GetTenantId：X-Tenant（编码）> X-Tenant-Id > 查询参数 tenantId > Cookie，
 * Cookie 名为 TenantId-{系统名}、HttpOnly，由切换响应的 Set-Cookie 下发；每次请求通过 request.allHeaders()
 * 读取浏览器真实发送的头与 Cookie，因此“刷新后读到新 Cookie”“旧租户头是否残留”都是浏览器行为而不是前端自己的状态。
 */
const baseURL = parseMockBaseUrl(process.env.E2E_MOCK_BASE_URL);
const indexHtml = readIndexHtml();
const SYSTEM_NAME = 'E2EArco';
const TENANT_COOKIE = `TenantId-${SYSTEM_NAME}`;
const TENANT_STORAGE_KEY = 'cube.arco.tenant';
// 登录时保存的旧租户编码；默认与初始 Cookie 租户(t01)一致，冲突用例会改成别的租户编码
const STALE_TENANT_CODE = 't01';

interface Member {
  tenantId: number;
  code: string;
  name: string;
  enable: boolean;
  tenantEnable: boolean;
  roleNames: string;
  joinTime: string;
  canSwitch: boolean;
}

interface Call {
  method: string;
  path: string;
  search: string;
  postData: string | null;
  headers: Record<string, string>;
  /** 按后端优先级解析出的租户编号，-1 表示无效 */
  resolved: number;
}

interface World {
  enableTenant: boolean;
  isSystemAdmin: boolean;
  /** 没有租户 Cookie 时的默认租户 */
  initialTenantId: number;
  members: Member[];
  external?: { id: number; code: string; name: string };
  infoGate?: Promise<void>;
  tenantsReply?: () => MockReply | Promise<MockReply>;
  switchReply?: () => MockReply | Promise<MockReply>;
}

let world: World;
let unknown: string[] = [];
let pageErrors: string[] = [];
let switchCalls: Call[] = [];
let tenantsCalls: Call[] = [];
let infoCalls: Call[] = [];

function member(tenantId: number, extra: Partial<Member> = {}): Member {
  const text = String(tenantId).padStart(2, '0');
  return {
    tenantId,
    code: `t${text}`,
    name: `租户${text}`,
    enable: true,
    tenantEnable: true,
    roleNames: '成员',
    joinTime: `2026-01-${text}T08:30:00`,
    canSwitch: true,
    ...extra,
  };
}

function newWorld(patch: Partial<World> = {}): World {
  return {
    enableTenant: true,
    isSystemAdmin: false,
    initialTenantId: 1,
    members: [member(1), member(2), member(3)],
    ...patch,
  };
}

function tenantIdByCode(code: string): number {
  const found = world.members.find((item) => item.code === code);
  if (found) return found.tenantId;
  return world.external?.code === code ? world.external.id : -1;
}

function parseTenantId(text: string): number {
  return /^\d+$/.test(text) ? Number(text) : -1;
}

/** 与后端 GetTenantId 一致：X-Tenant > X-Tenant-Id > 查询参数 > Cookie；头无效时不再回退到后面的来源 */
function resolveTenant(headers: Record<string, string>, search: string): number {
  const byCode = (headers['x-tenant'] ?? '').trim();
  if (byCode) return tenantIdByCode(byCode);
  const byHeaderId = (headers['x-tenant-id'] ?? '').trim();
  if (byHeaderId) return parseTenantId(byHeaderId);
  const byQuery = new URLSearchParams(search).get('tenantId');
  if (byQuery) return parseTenantId(byQuery);
  const cookie = new RegExp(`(?:^|;\\s*)${TENANT_COOKIE}=(\\d+)`).exec(headers.cookie ?? '');
  return cookie ? Number(cookie[1]) : world.initialTenantId;
}

async function record(request: Request): Promise<Call> {
  const url = new URL(request.url());
  const headers = await request.allHeaders();
  return {
    method: request.method(),
    path: url.pathname,
    search: url.search,
    postData: request.postData(),
    headers,
    resolved: resolveTenant(headers, url.search),
  };
}

/** 切换成功：服务端通过 Set-Cookie 下发 HttpOnly 租户 Cookie，脚本不可见，但浏览器后续请求会携带 */
function switchedReply(tenantId: number): MockReply {
  return {
    ...json(ok(true)),
    headers: { 'set-cookie': `${TENANT_COOKIE}=${tenantId}; Path=/; HttpOnly; SameSite=Lax` },
  };
}

function tenantNameOf(id: number): { name: string; code: string } {
  const found = world.members.find((item) => item.tenantId === id);
  if (found) return { name: found.name, code: found.code };
  if (world.external?.id === id) return { name: world.external.name, code: world.external.code };
  return { name: '', code: '' };
}

const userBase = {
  id: 1,
  name: 'e2e',
  displayName: 'E2E 用户',
  roleName: '成员',
  permission: '0',
  online: true,
};

async function handle(request: Request, url: URL): Promise<MockReply | undefined> {
  const method = request.method();
  const pathname = url.pathname;

  if (method === 'GET' && pathname === '/Auth/Info') {
    const call = await record(request);
    infoCalls.push(call);
    if (world.infoGate) await world.infoGate;
    const current = call.resolved;
    const info = tenantNameOf(current);
    return json(
      ok({
        ...userBase,
        isSystemAdmin: world.isSystemAdmin,
        enableTenant: world.enableTenant,
        tenantId: world.enableTenant ? current : 0,
        tenantName: info.name,
        tenantCode: info.code,
        // 与后端 GetSwitchable 一致：只含可切换租户
        tenants: world.members.filter((item) => item.canSwitch).map((item) => ({ id: item.tenantId, code: item.code, name: item.name })),
      }),
    );
  }

  if (method === 'GET' && pathname === '/Auth/Tenants') {
    const call = await record(request);
    tenantsCalls.push(call);
    if (world.tenantsReply) return world.tenantsReply();
    if (!world.enableTenant) {
      return json(ok({ enableTenant: false, currentTenantId: 0, tenantMode: 0, isSystemAdmin: world.isSystemAdmin, items: [] }));
    }
    const current = call.resolved;
    return json(
      ok({
        enableTenant: true,
        currentTenantId: current,
        tenantMode: current === 0 ? 1 : 2,
        isSystemAdmin: world.isSystemAdmin,
        items: world.members.map((item) => ({ ...item, isCurrent: item.tenantId === current })),
      }),
    );
  }

  if (method === 'POST' && pathname === '/Auth/SwitchTenant') {
    const call = await record(request);
    switchCalls.push(call);
    if (world.switchReply) return world.switchReply();
    const tenantId = Number(new URLSearchParams(call.search).get('tenantId'));
    const target = world.members.find((item) => item.tenantId === tenantId);
    const allowed = tenantId === 0 ? world.isSystemAdmin : !!target && (target.canSwitch || world.isSystemAdmin);
    if (!allowed) return json({ code: 500, message: `不允许切换到租户 ${tenantId}` }, 400);
    return switchedReply(tenantId);
  }

  if (method === 'GET' && pathname === '/api/Admin/User/Info') return json(ok({ ...userBase, sex: 0, mail: 'e2e@example.com' }));
  if (method === 'GET' && pathname === '/Cube/MenuTree') {
    return json(ok([{ id: 1, name: 'Home', displayName: '工作台', parentId: 0, url: '/home', visible: true, children: [] }]));
  }
  if (method === 'GET' && pathname === '/Cube/Site') return json(ok({ name: 'E2E Arco', features: { menuSearch: false } }));
  if (method === 'GET' && pathname === '/Notify/Count') return json(ok({ count: 0 }));
  if (method === 'GET' && pathname === '/Notify/Recent') return json(ok([]));
  if (method === 'POST' && pathname === '/Notify/StreamTicket') return json(ok({ ticket: '' }));
  // 401 用例会被全局拦截带到登录页，登录页只做展示，不属于本验收范围
  if (pathname === '/Auth/LoginConfig') return json(ok({}));
  return undefined;
}

test.beforeAll(async () => {
  await waitForServer(baseURL);
});

test.beforeEach(async ({ page }) => {
  world = newWorld();
  unknown = [];
  switchCalls = [];
  tenantsCalls = [];
  infoCalls = [];
  await page.context().addCookies([{ name: 'token', value: 'e2e-token', url: baseURL }]);
  // 只在首次打开时写入旧租户编码；刷新后若仍存在，说明切换成功后没有清理
  await page.context().addInitScript(
    ([key, code]) => {
      if (!sessionStorage.getItem('__seeded')) {
        localStorage.setItem(key, code);
        sessionStorage.setItem('__seeded', '1');
      }
    },
    [TENANT_STORAGE_KEY, STALE_TENANT_CODE],
  );
  // 记录页面生命周期内出现过的全部 Arco 消息提示，用于断言“只提示一次”（提示自动消失也不会漏计）
  await page.context().addInitScript(() => {
    const w = window as unknown as { __toasts: number };
    w.__toasts = 0;
    const seen = new WeakSet<Element>();
    const count = (node: Node) => {
      if (!(node instanceof HTMLElement)) return;
      const items = [node, ...Array.from(node.querySelectorAll('.arco-message'))].filter((item) => item.classList.contains('arco-message'));
      for (const item of items) {
        if (seen.has(item)) continue;
        seen.add(item);
        w.__toasts += 1;
      }
    };
    new MutationObserver((records) => records.forEach((record) => record.addedNodes.forEach(count))).observe(document, {
      childList: true,
      subtree: true,
    });
  });
  await installMockRoutes(page, baseURL, indexHtml, unknown, (request, url) => handle(request, url));
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
});

test.afterEach(() => {
  expect(unknown, `出现未登记的请求：${unknown.join(', ')}`).toEqual([]);
  expect(pageErrors, `出现未捕获的页面异常：${pageErrors.join('; ')}`).toEqual([]);
});

/** 覆盖默认的旧租户编码；传空串表示登录时没有保存租户编码（此时才由 Cookie/默认租户决定） */
async function seedStaleTenantCode(page: Page, code: string) {
  await page.context().addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem('__seeded_override')) return;
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
      sessionStorage.setItem('__seeded_override', '1');
    },
    [TENANT_STORAGE_KEY, code],
  );
}

async function openTenants(page: Page) {
  await page.goto(`${baseURL}/account/tenants`);
  await expect(page.getByTestId('my-tenants-page')).toBeVisible();
}

async function markNoReload(page: Page) {
  await page.evaluate(() => {
    (window as unknown as { __noReload: boolean }).__noReload = true;
  });
}

async function expectNoReload(page: Page) {
  expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);
}

/** 等两帧，让同一次响应触发的其它界面更新全部落地，替代固定时长等待 */
async function flushFrames(page: Page) {
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

async function toastCount(page: Page) {
  await flushFrames(page);
  return page.evaluate(() => (window as unknown as { __toasts: number }).__toasts);
}

async function oldTenantCode(page: Page) {
  return page.evaluate((key) => localStorage.getItem(key), TENANT_STORAGE_KEY);
}

/** 切换请求必须是：POST + 查询参数 tenantId + 空请求体 + 不带任何旧租户头，且按后端优先级解析到目标租户 */
function expectSafeSwitch(call: Call, tenantId: number) {
  expect(call.method).toBe('POST');
  expect(call.path).toBe('/Auth/SwitchTenant');
  expect(call.search).toBe(`?tenantId=${tenantId}`);
  expect(call.postData ?? '').toBe('');
  expect(call.headers['x-tenant'] ?? '').toBe('');
  expect(call.headers['x-tenant-id'] ?? '').toBe('');
  // 没有旧头残留时，查询参数优先于 Cookie；若旧 X-Tenant 泄漏，这里会解析成旧租户
  expect(call.resolved).toBe(tenantId);
}

test('超过 10 条成员关系全部可见可切换，不被分页截断', async ({ page }) => {
  const members = Array.from({ length: 25 }, (_, index) => member(index + 1));
  members[6] = member(7, { enable: false, canSwitch: false });
  members[7] = member(8, { tenantEnable: false, canSwitch: false });
  world = newWorld({ members });
  await openTenants(page);

  await expect(page.locator('[data-testid^="tenant-name-"]')).toHaveCount(25);
  await expect(page.locator('.arco-pagination')).toHaveCount(0);
  await expect(page.getByTestId('tenant-name-25')).toHaveText('租户25');
  // 当前租户(1)、停用关系(7)、停用租户(8)没有切换按钮，其余 22 条均可切换
  await expect(page.locator('[data-testid^="tenant-switch-"]')).toHaveCount(22);
  await expect(page.locator('[data-testid^="tenant-locked-"]')).toHaveCount(2);
  await expect(page.getByTestId('tenant-current-name')).toHaveText('租户01');
  // 角色、状态、加入时间、停用原因
  await expect(page.getByTestId('tenant-status-7')).toHaveText('停用');
  await expect(page.getByTestId('tenant-reason-7')).toHaveText('成员关系已停用');
  await expect(page.getByTestId('tenant-reason-8')).toHaveText('租户已停用');
  await expect(page.getByTestId('tenant-reason-2')).toHaveText('-');
  await expect(page.locator('.arco-table-tr', { has: page.getByTestId('tenant-name-25') })).toContainText('2026-01-25 08:30:00');
  await expect(page.locator('.arco-table-tr', { has: page.getByTestId('tenant-name-25') })).toContainText('成员');

  // 第 25 条同样可以切换
  await page.getByTestId('tenant-switch-25').scrollIntoViewIfNeeded();
  await page.getByTestId('tenant-switch-25').click();
  await expect(page.getByTestId('tenant-current-name')).toHaveText('租户25');
  expect(switchCalls).toHaveLength(1);
  expectSafeSwitch(switchCalls[0], 25);
});

test('非零切换：POST 查询参数、空请求体、旧头已清空，刷新后由 HttpOnly Cookie 决定租户', async ({ page }) => {
  await openTenants(page);
  await expect(page.getByTestId('tenant-current-name')).toHaveText('租户01');
  // 切换前站点请求仍携带登录时保存的旧租户头，证明下面的“已清空”不是巧合
  expect(tenantsCalls[0].headers['x-tenant']).toBe(STALE_TENANT_CODE);

  await page.getByTestId('tenant-switch-3').click();
  await expect(page.getByTestId('tenant-current-name')).toHaveText('租户03');

  expect(switchCalls).toHaveLength(1);
  expectSafeSwitch(switchCalls[0], 3);

  // 旧租户编码已清除；刷新后的请求不再带 X-Tenant，只靠 Cookie
  expect(await page.evaluate((key) => localStorage.getItem(key), TENANT_STORAGE_KEY)).toBeNull();
  const afterReload = tenantsCalls[tenantsCalls.length - 1];
  expect(afterReload.headers['x-tenant'] ?? '').toBe('');
  expect(afterReload.headers.cookie).toContain(`${TENANT_COOKIE}=3`);
  expect(infoCalls[infoCalls.length - 1].headers.cookie).toContain(`${TENANT_COOKIE}=3`);

  // Cookie 是 HttpOnly：浏览器带上了，但脚本读不到
  const cookie = (await page.context().cookies()).find((item) => item.name === TENANT_COOKIE);
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.value).toBe('3');
  expect(await page.evaluate(() => document.cookie)).not.toContain(TENANT_COOKIE);
  expect(await toastCount(page)).toBe(0);
});

test('旧租户头与 Cookie 冲突时头优先；切换请求不带旧头，刷新后由新 Cookie 决定租户', async ({ page }) => {
  // 登录时保存了租户 3 的编码，但服务端 Cookie 仍是租户 1：按 X-Tenant > Cookie，头赢
  await seedStaleTenantCode(page, 't03');
  await page.context().addCookies([{ name: TENANT_COOKIE, value: '1', url: baseURL, httpOnly: true }]);
  await openTenants(page);
  await expect(page.getByTestId('tenant-current-name')).toHaveText('租户03');
  expect(tenantsCalls[0].headers['x-tenant']).toBe('t03');
  expect(tenantsCalls[0].headers.cookie).toContain(`${TENANT_COOKIE}=1`);
  expect(tenantsCalls[0].resolved).toBe(3);

  await page.getByTestId('tenant-switch-2').click();
  // 若旧头没清，刷新后仍按 t03 解析，这里会停在租户03
  await expect(page.getByTestId('tenant-current-name')).toHaveText('租户02');
  expect(switchCalls).toHaveLength(1);
  expectSafeSwitch(switchCalls[0], 2);
  // 切换请求自己的解析：无旧头时查询参数(2)优先于 Cookie(1)
  expect(switchCalls[0].headers.cookie).toContain(`${TENANT_COOKIE}=1`);
  const afterReload = tenantsCalls[tenantsCalls.length - 1];
  expect(afterReload.headers['x-tenant'] ?? '').toBe('');
  expect(afterReload.headers.cookie).toContain(`${TENANT_COOKIE}=2`);
  expect(afterReload.resolved).toBe(2);
  expect(await oldTenantCode(page)).toBeNull();
});

test('系统管理员返回管理后台：tenantId=0 原样下发并按 Cookie 刷新', async ({ page }) => {
  world = newWorld({ isSystemAdmin: true });
  await openTenants(page);
  await expect(page.getByTestId('tenant-back-admin')).toBeVisible();

  await page.getByTestId('tenant-back-admin').click();
  await expect(page.getByTestId('tenant-current-name')).toHaveText('管理后台');

  expect(switchCalls).toHaveLength(1);
  expectSafeSwitch(switchCalls[0], 0);
  expect(tenantsCalls[tenantsCalls.length - 1].headers.cookie).toContain(`${TENANT_COOKIE}=0`);
  // 已在管理后台：不再提供返回入口，当前租户行也不会误判
  await expect(page.getByTestId('tenant-back-admin')).toHaveCount(0);
  await expect(page.locator('[data-testid^="tenant-switch-"]')).toHaveCount(3);
});

test('非管理员看不到返回管理后台入口', async ({ page }) => {
  await openTenants(page);
  await expect(page.getByTestId('tenant-table')).toBeVisible();
  await expect(page.getByTestId('tenant-back-admin')).toHaveCount(0);
});

test('停用成员关系的系统管理员仍可切换（canSwitch 以后端为准）', async ({ page }) => {
  world = newWorld({
    isSystemAdmin: true,
    members: [member(1), member(2, { enable: false, canSwitch: true }), member(3, { enable: false, canSwitch: false })],
  });
  await openTenants(page);

  await expect(page.getByTestId('tenant-status-2')).toHaveText('停用');
  await expect(page.getByTestId('tenant-reason-2')).toHaveText('成员关系已停用');
  await expect(page.getByTestId('tenant-switch-2')).toBeVisible();
  // 后端 canSwitch=false 的停用关系不可切换，即便当前用户是管理员
  await expect(page.getByTestId('tenant-switch-3')).toHaveCount(0);
  await expect(page.getByTestId('tenant-locked-3')).toBeVisible();

  await page.getByTestId('tenant-switch-2').click();
  await expect(page.getByTestId('tenant-current-name')).toHaveText('租户02');
  expectSafeSwitch(switchCalls[0], 2);
});

test('系统管理员进入非成员租户：当前租户名取 /Auth/Info 的 tenantName', async ({ page }) => {
  world = newWorld({ isSystemAdmin: true, initialTenantId: 88, external: { id: 88, code: 'ext', name: '外部租户' } });
  await seedStaleTenantCode(page, '');
  await openTenants(page);

  await expect(page.getByTestId('tenant-current-name')).toHaveText('外部租户');
  await expect(page.getByTestId('tenant-current')).toContainText('ext');
  // 成员关系里没有 88，列表中不应有任何“当前”行
  await expect(page.locator('.tenant-current-tag')).toHaveCount(0);
  await expect(page.getByTestId('tenant-back-admin')).toBeVisible();
});

for (const status of [400, 403, 500, 503]) {
  test(`切换失败 HTTP ${status}：页面内显示后端真实 message，只提示一次且不刷新`, async ({ page }) => {
    world = newWorld({ switchReply: () => json({ code: status, message: `后端拒绝 ${status}` }, status) });
    await openTenants(page);
    await markNoReload(page);

    await page.getByTestId('tenant-switch-2').click();
    await expect(page.getByTestId('tenant-error')).toHaveCount(1);
    await expect(page.getByTestId('tenant-error')).toContainText(`后端拒绝 ${status}`);
    expect(await toastCount(page)).toBe(0);
    await expectNoReload(page);
    expect(await oldTenantCode(page)).toBe(STALE_TENANT_CODE);
    expect(switchCalls).toHaveLength(1);
    // 失败后可再次操作
    await expect(page.getByTestId('tenant-switch-2')).toBeEnabled();
  });
}

// HTTP 200 但不满足 code=0 且 data=true：都按失败，不清旧编码、不刷新，页内只提示一次
const invalidSwitchBodies: { name: string; reply: () => MockReply; message?: string }[] = [
  { name: 'HTML 页面', reply: () => ({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><html><body>login</body></html>' }) },
  { name: '204 无内容', reply: () => ({ status: 204, body: '' }) },
  { name: '200 空体', reply: () => ({ status: 200, contentType: 'application/json', body: '' }) },
  { name: 'code=0 但 data=false', reply: () => json({ code: 0, data: false }) },
  { name: 'code=0 缺少 data', reply: () => json({ code: 0 }) },
  { name: '业务码错误', reply: () => json({ code: 500, message: '租户 [2] 不存在或已停用' }), message: '租户 [2] 不存在或已停用' },
];

for (const body of invalidSwitchBodies) {
  test(`切换响应无效（${body.name}）：页内只提示一次，不清旧编码也不刷新`, async ({ page }) => {
    world = newWorld({ switchReply: body.reply });
    await openTenants(page);
    await markNoReload(page);
    await page.getByTestId('tenant-switch-2').click();

    await expect(page.getByTestId('tenant-error')).toHaveCount(1);
    await expect(page.getByTestId('tenant-error')).toContainText(body.message ?? '切换租户失败');
    expect(await toastCount(page)).toBe(0);
    await expectNoReload(page);
    expect(await oldTenantCode(page)).toBe(STALE_TENANT_CODE);
    expect(switchCalls).toHaveLength(1);
    expect(tenantsCalls).toHaveLength(1);
    await expect(page.getByTestId('tenant-current-name')).toHaveText('租户01');
    await expect(page.getByTestId('tenant-switch-2')).toBeEnabled();
  });
}

test('切换失败：网络错误只提示一次通用文案', async ({ page }) => {
  world = newWorld({ switchReply: () => 'abort' });
  await openTenants(page);
  await markNoReload(page);
  await page.getByTestId('tenant-switch-2').click();
  await expect(page.getByTestId('tenant-error')).toHaveCount(1);
  await expect(page.getByTestId('tenant-error')).toContainText('切换租户失败');
  expect(await toastCount(page)).toBe(0);
  await expectNoReload(page);
  expect(await oldTenantCode(page)).toBe(STALE_TENANT_CODE);
  expect(switchCalls).toHaveLength(1);
});

for (const status of [400, 403, 500]) {
  test(`加载失败 HTTP ${status}：页面内显示后端真实 message，只提示一次，可重试`, async ({ page }) => {
    let fail = true;
    world = newWorld({ tenantsReply: () => (fail ? json({ code: status, message: `加载被拒 ${status}` }, status) : json(ok({ enableTenant: true, currentTenantId: 1, isSystemAdmin: false, items: [] }))) });
    await page.goto(`${baseURL}/account/tenants`);
    await expect(page.getByTestId('tenant-error')).toHaveCount(1);
    await expect(page.getByTestId('tenant-error')).toContainText(`加载被拒 ${status}`);
    expect(await toastCount(page)).toBe(0);
    expect(tenantsCalls).toHaveLength(1);

    fail = false;
    await page.getByTestId('tenant-retry').click();
    await expect(page.getByTestId('tenant-error')).toHaveCount(0);
    await expect(page.getByTestId('tenant-empty')).toBeVisible();
  });
}

test('加载失败：网络错误显示通用文案且只提示一次', async ({ page }) => {
  world = newWorld({ tenantsReply: () => 'abort' });
  await page.goto(`${baseURL}/account/tenants`);
  await expect(page.getByTestId('tenant-error')).toHaveCount(1);
  await expect(page.getByTestId('tenant-error')).toContainText('租户信息加载失败');
  expect(await toastCount(page)).toBe(0);
});

test('未开启多租户：友好提示，无列表与用户菜单入口', async ({ page }) => {
  world = newWorld({ enableTenant: false, members: [] });
  await openTenants(page);
  await expect(page.getByTestId('tenant-not-enabled')).toContainText('未开启多租户');
  await expect(page.getByTestId('tenant-table')).toHaveCount(0);
  await expect(page.getByTestId('tenant-error')).toHaveCount(0);

  await page.locator('.user-entry').click();
  await expect(page.locator('.arco-dropdown-option', { hasText: '安全设置' })).toBeVisible();
  await expect(page.locator('.arco-dropdown-option', { hasText: '我的租户' })).toHaveCount(0);

  await page.goto(`${baseURL}/account/profile`);
  await expect(page.getByText('E2E 用户').first()).toBeVisible();
  await expect(page.getByTestId('tenant-summary')).toHaveCount(0);
});

test('401 保持现有全局行为：清除令牌并回到登录页，页面内不再提示', async ({ page }) => {
  world = newWorld({ tenantsReply: () => json({ code: 401, message: '未登录' }, 401) });
  await page.goto(`${baseURL}/account/tenants`);
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByTestId('tenant-error')).toHaveCount(0);
  await expect.poll(async () => (await page.context().cookies()).some((item) => item.name === 'token')).toBe(false);
});

test('字符串形式的业务码（如 "401"）不当作未授权：页内显示后端 message，不跳登录', async ({ page }) => {
  world = newWorld({ tenantsReply: () => json({ code: '401', message: '字符串码错误' }) });
  await page.goto(`${baseURL}/account/tenants`);
  await expect(page.getByTestId('tenant-error')).toContainText('字符串码错误');
  await expect(page).toHaveURL(/\/account\/tenants$/);
  expect((await page.context().cookies()).some((item) => item.name === 'token')).toBe(true);
});

test('切换响应为字符串业务码：页内显示后端 message，不静默', async ({ page }) => {
  world = newWorld({ switchReply: () => json({ code: '4001', message: '字符串码切换失败' }) });
  await openTenants(page);
  await page.getByTestId('tenant-switch-2').click();
  await expect(page.getByTestId('tenant-error')).toContainText('字符串码切换失败');
  await expect(page).toHaveURL(/\/account\/tenants$/);
});

test('用户菜单可进入我的租户', async ({ page }) => {
  await page.goto(`${baseURL}/account/profile`);
  await expect(page.getByTestId('tenant-summary')).toBeVisible();
  await page.locator('.user-entry').click();
  await page.locator('.arco-dropdown-option', { hasText: '我的租户' }).click();
  await expect(page).toHaveURL(/\/account\/tenants$/);
  await expect(page.getByTestId('tenant-table')).toBeVisible();
});

test('个人资料摘要：当前租户、全部成员标签与查看全部入口', async ({ page }) => {
  const members = Array.from({ length: 12 }, (_, index) => member(index + 1));
  members[3] = member(4, { enable: false, canSwitch: false });
  world = newWorld({ members, initialTenantId: 2 });
  await seedStaleTenantCode(page, '');
  await page.goto(`${baseURL}/account/profile`);

  await expect(page.getByTestId('tenant-summary-current')).toHaveText('租户02');
  await expect(page.locator('[data-testid^="tenant-tag-"]')).toHaveCount(12);
  await expect(page.getByTestId('tenant-summary-error')).toHaveCount(0);

  await page.getByTestId('tenant-view-all').click();
  await expect(page).toHaveURL(/\/account\/tenants$/);
  await expect(page.locator('[data-testid^="tenant-name-"]')).toHaveCount(12);
});

test('个人资料摘要全部成员关系不可切换：仍显示成员标签，不误报“尚未加入任何租户”', async ({ page }) => {
  world = newWorld({
    members: [member(1, { enable: false, canSwitch: false }), member(2, { tenantEnable: false, canSwitch: false })],
    initialTenantId: 0,
  });
  await page.goto(`${baseURL}/account/profile`);
  await expect(page.locator('[data-testid^="tenant-tag-"]')).toHaveCount(2);
  await expect(page.getByTestId('tenant-summary-empty')).toHaveCount(0);
  // /Auth/Info.tenants 此时为空（后端只含可切换租户），不能据此判空
  expect(infoCalls.length).toBeGreaterThan(0);
});

test('个人资料摘要：/Auth/Tenants 未返回时只显示加载态，返回后才出现标签', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  world = newWorld({
    tenantsReply: async () => {
      await gate;
      return json(ok({ enableTenant: true, currentTenantId: 1, isSystemAdmin: false, items: [member(1), member(2)] }));
    },
  });
  await page.goto(`${baseURL}/account/profile`);
  await expect(page.getByTestId('tenant-summary-loading')).toBeVisible();
  // 加载中不使用 /Auth/Info.tenants 填充标签，也不显示“尚未加入”
  await expect(page.locator('[data-testid^="tenant-tag-"]')).toHaveCount(0);
  await expect(page.getByTestId('tenant-summary-empty')).toHaveCount(0);
  await expect(page.getByTestId('tenant-summary-error')).toHaveCount(0);

  release();
  await expect(page.getByTestId('tenant-summary-loading')).toHaveCount(0);
  await expect(page.locator('[data-testid^="tenant-tag-"]')).toHaveCount(2);
});

test('个人资料摘要加载失败：只显示错误，不回退标签，资料编辑不受影响', async ({ page }) => {
  world = newWorld({ tenantsReply: () => json({ code: 500, message: '摘要后端异常' }, 500) });
  await page.goto(`${baseURL}/account/profile`);
  await expect(page.getByTestId('tenant-summary-error')).toHaveCount(1);
  await expect(page.getByTestId('tenant-summary-error')).toContainText('摘要后端异常');
  // /Auth/Info.tenants 有 3 个可切换租户，但摘要失败时不得用它们并列显示
  await expect(page.locator('[data-testid^="tenant-tag-"]')).toHaveCount(0);
  await expect(page.getByTestId('tenant-summary-current')).toHaveCount(0);
  await expect(page.getByTestId('tenant-summary-empty')).toHaveCount(0);
  await expect(page.getByTestId('tenant-summary-loading')).toHaveCount(0);
  expect(await toastCount(page)).toBe(0);
  await expect(page.getByRole('button', { name: '保存' })).toBeVisible();
});

async function openTenantPicker(page: Page) {
  await page.goto(`${baseURL}/account/profile`);
  await page.locator('.user-entry').click();
  await page.locator('.arco-dropdown-option', { hasText: /切换租户|Switch tenant/ }).click();
}

test('顶栏租户切换弹窗：只列出可切换租户，并使用同一安全切换请求', async ({ page }) => {
  world = newWorld({ members: [member(1), member(2), member(3, { enable: false, canSwitch: false })] });
  await openTenantPicker(page);

  const modal = page.locator('.arco-modal');
  await expect(modal.getByText('租户02')).toBeVisible();
  await expect(modal.getByText('租户03')).toHaveCount(0);
  await modal.getByRole('button', { name: '切换' }).click();

  await expect.poll(() => switchCalls.length).toBe(1);
  expectSafeSwitch(switchCalls[0], 2);
  await expect.poll(() => infoCalls[infoCalls.length - 1].headers.cookie ?? '').toContain(`${TENANT_COOKIE}=2`);
  expect(await oldTenantCode(page)).toBeNull();
});

test('顶栏租户切换弹窗：HTTP 失败只提示一次后端 message，不刷新', async ({ page }) => {
  world = newWorld({ switchReply: () => json({ code: 403, message: '无权切换' }, 403) });
  await openTenantPicker(page);
  await markNoReload(page);
  await page.locator('.arco-modal').getByRole('button', { name: '切换' }).first().click();
  await expect(page.locator('.arco-message')).toContainText('无权切换');
  expect(await toastCount(page)).toBe(1);
  await expectNoReload(page);
  expect(await oldTenantCode(page)).toBe(STALE_TENANT_CODE);
  expect(switchCalls).toHaveLength(1);
});

for (const body of invalidSwitchBodies) {
  test(`顶栏租户切换弹窗：响应无效（${body.name}）只提示一次，不清旧编码也不刷新`, async ({ page }) => {
    world = newWorld({ switchReply: body.reply });
    await openTenantPicker(page);
    await markNoReload(page);
    await page.locator('.arco-modal').getByRole('button', { name: '切换' }).first().click();
    await expect(page.locator('.arco-message')).toContainText(body.message ?? '切换租户失败');
    expect(await toastCount(page)).toBe(1);
    await expectNoReload(page);
    expect(await oldTenantCode(page)).toBe(STALE_TENANT_CODE);
    expect(switchCalls).toHaveLength(1);
    // 弹窗保持打开，当前租户不变
    await expect(page.locator('.arco-modal')).toBeVisible();
    expect(infoCalls).toHaveLength(1);
  });
}

test('顶栏租户切换弹窗：英文界面标题与空态走词表', async ({ page }) => {
  await page.context().addInitScript(() => localStorage.setItem('cube.arco.lang', 'en-US'));
  world = newWorld({ members: [member(1), member(2)] });
  await openTenantPicker(page);
  const modal = page.locator('.arco-modal');
  await expect(modal.locator('.arco-modal-title')).toHaveText('Switch tenant');
  await expect(modal.getByRole('button', { name: 'Current' })).toBeDisabled();
  await expect(modal.getByText('切换租户')).toHaveCount(0);
});

// ── 切换锁：页内与顶栏共用 ──

/** 同一事件循环内连点两次：第二次发生在 Vue 把按钮置灰之前，只能由切换锁拒绝 */
async function doubleClickSync(page: Page, testId: string) {
  await page.evaluate((id) => {
    const button = document.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
    if (!button) throw new Error(`missing ${id}`);
    button.click();
    button.click();
  }, testId);
}

function gate() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => (release = resolve));
  return { promise, release };
}

test('页内连续点击：只发一个请求，进行中页内与顶栏所有切换入口禁用，失败后一并释放', async ({ page }) => {
  const pending = gate();
  world = newWorld({
    isSystemAdmin: true,
    switchReply: async () => {
      await pending.promise;
      return json({ code: 403, message: '无权切换' }, 403);
    },
  });
  await openTenants(page);
  await doubleClickSync(page, 'tenant-switch-2');
  await expect.poll(() => switchCalls.length).toBe(1);
  // 被锁拒绝的第二次点击必须静默：没有错误提示，也没有未捕获异常（afterEach 统一断言 pageerror）
  await expect(page.getByTestId('tenant-error')).toHaveCount(0);
  expect(await toastCount(page)).toBe(0);

  for (const id of ['tenant-switch-2', 'tenant-switch-3', 'tenant-back-admin']) {
    await expect(page.getByTestId(id)).toBeDisabled();
  }
  // 顶栏弹窗里的入口同样被同一把锁禁用
  await page.locator('.user-entry').click();
  await page.locator('.arco-dropdown-option', { hasText: '切换租户' }).click();
  for (const id of ['header-tenant-switch-0', 'header-tenant-switch-2', 'header-tenant-switch-3']) {
    await expect(page.getByTestId(id)).toBeDisabled();
  }
  await page.keyboard.press('Escape');
  expect(switchCalls).toHaveLength(1);

  pending.release();
  await expect(page.getByTestId('tenant-error')).toContainText('无权切换');
  await expect(page.getByTestId('tenant-error')).toHaveCount(1);
  for (const id of ['tenant-switch-2', 'tenant-switch-3', 'tenant-back-admin']) {
    await expect(page.getByTestId(id)).toBeEnabled();
  }
  expect(await toastCount(page)).toBe(0);

  // 失败已释放锁：再次切换可以成功
  world.switchReply = undefined;
  await page.getByTestId('tenant-switch-3').click();
  await expect(page.getByTestId('tenant-current-name')).toHaveText('租户03');
  expect(switchCalls).toHaveLength(2);
  expectSafeSwitch(switchCalls[1], 3);
});

test('顶栏连续点击后进入「我的租户」页：页内入口同样被锁住，失败后全部释放', async ({ page }) => {
  const pending = gate();
  world = newWorld({
    switchReply: async () => {
      await pending.promise;
      return json({ code: 403, message: '无权切换' }, 403);
    },
  });
  await openTenantPicker(page);
  await doubleClickSync(page, 'header-tenant-switch-2');
  await expect.poll(() => switchCalls.length).toBe(1);
  expect(await toastCount(page)).toBe(0);
  await expect(page.getByTestId('header-tenant-switch-3')).toBeDisabled();

  // 切换尚未返回时从用户菜单进入我的租户（SPA 内跳转，不刷新）：页内入口被同一把锁禁用
  await page.keyboard.press('Escape');
  await page.locator('.user-entry').click();
  await page.locator('.arco-dropdown-option', { hasText: '我的租户' }).click();
  await expect(page.getByTestId('tenant-table')).toBeVisible();
  for (const id of ['tenant-switch-2', 'tenant-switch-3']) {
    await expect(page.getByTestId(id)).toBeDisabled();
  }
  expect(switchCalls).toHaveLength(1);

  pending.release();
  await expect(page.locator('.arco-message')).toContainText('无权切换');
  for (const id of ['tenant-switch-2', 'tenant-switch-3']) {
    await expect(page.getByTestId(id)).toBeEnabled();
  }
  expect(await toastCount(page)).toBe(1);
  expect(switchCalls).toHaveLength(1);
});

// ── /Auth/Tenants 响应无效：一律是加载失败，不得误报“未开启多租户”或“尚未加入” ──
const validTenantsReply = () => json(ok({ enableTenant: true, currentTenantId: 1, isSystemAdmin: false, items: [member(1), member(2)] }));
const invalidTenantsBodies: { name: string; reply: () => MockReply }[] = [
  { name: '204 无内容', reply: () => ({ status: 204, body: '' }) },
  { name: 'HTML 页面', reply: () => ({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><html><body>login</body></html>' }) },
  { name: '200 空体', reply: () => ({ status: 200, contentType: 'application/json', body: '' }) },
  { name: 'data 为空对象', reply: () => json(ok({})) },
  { name: '缺 enableTenant', reply: () => json(ok({ currentTenantId: 1, isSystemAdmin: false, items: [] })) },
  { name: '缺 currentTenantId', reply: () => json(ok({ enableTenant: true, isSystemAdmin: false, items: [member(1)] })) },
  { name: '缺 isSystemAdmin', reply: () => json(ok({ enableTenant: true, currentTenantId: 1, items: [member(1)] })) },
  { name: '未开启多租户但缺必需字段', reply: () => json(ok({ enableTenant: false, items: [] })) },
  { name: 'enableTenant=true 缺 items', reply: () => json(ok({ enableTenant: true, currentTenantId: 1, isSystemAdmin: false })) },
  { name: 'items 不是数组', reply: () => json(ok({ enableTenant: true, currentTenantId: 1, isSystemAdmin: false, items: {} })) },
  { name: '成员条目缺 canSwitch', reply: () => json(ok({ enableTenant: true, currentTenantId: 1, isSystemAdmin: false, items: [{ ...member(1), canSwitch: undefined }] })) },
];

for (const body of invalidTenantsBodies) {
  test(`租户列表响应无效（${body.name}）：显示加载失败并可重试，不误报未开启或未加入`, async ({ page }) => {
    let valid = false;
    world = newWorld({ tenantsReply: () => (valid ? validTenantsReply() : body.reply()) });
    await page.goto(`${baseURL}/account/tenants`);
    await expect(page.getByTestId('tenant-error')).toContainText('租户信息加载失败');
    await expect(page.getByTestId('tenant-not-enabled')).toHaveCount(0);
    await expect(page.getByTestId('tenant-empty')).toHaveCount(0);
    await expect(page.getByTestId('tenant-table')).toHaveCount(0);
    expect(await toastCount(page)).toBe(0);

    valid = true;
    await page.getByTestId('tenant-retry').click();
    await expect(page.getByTestId('tenant-table')).toBeVisible();
    await expect(page.getByTestId('tenant-error')).toHaveCount(0);
  });

  test(`个人资料摘要响应无效（${body.name}）：只显示错误，不显示“尚未加入”或标签`, async ({ page }) => {
    world = newWorld({ tenantsReply: body.reply });
    await page.goto(`${baseURL}/account/profile`);
    await expect(page.getByTestId('tenant-summary-error')).toContainText('租户信息加载失败');
    await expect(page.getByTestId('tenant-summary-empty')).toHaveCount(0);
    await expect(page.locator('[data-testid^="tenant-tag-"]')).toHaveCount(0);
    await expect(page.getByTestId('tenant-summary-current')).toHaveCount(0);
  });
}

test('个人资料摘要：/Auth/Info 未返回且租户请求仍在加载时显示加载态，而不是隐藏', async ({ page }) => {
  const info = gate();
  const tenants = gate();
  world = newWorld({
    infoGate: info.promise,
    tenantsReply: async () => {
      await tenants.promise;
      return validTenantsReply();
    },
  });
  await page.goto(`${baseURL}/account/profile`);
  await expect.poll(() => infoCalls.length).toBeGreaterThan(0);
  await expect(page.getByTestId('tenant-summary-loading')).toBeVisible();
  await expect(page.locator('[data-testid^="tenant-tag-"]')).toHaveCount(0);
  await expect(page.getByTestId('tenant-summary-empty')).toHaveCount(0);

  tenants.release();
  await expect(page.locator('[data-testid^="tenant-tag-"]')).toHaveCount(2);
  info.release();
  await expect(page.getByTestId('tenant-summary')).toBeVisible();
});

test('个人资料摘要：/Auth/Info 未返回且租户请求失败时显示错误，而不是隐藏', async ({ page }) => {
  const info = gate();
  world = newWorld({ infoGate: info.promise, tenantsReply: () => json({ code: 500, message: '摘要后端异常' }, 500) });
  await page.goto(`${baseURL}/account/profile`);
  await expect(page.getByTestId('tenant-summary-error')).toContainText('摘要后端异常');
  expect(infoCalls.length).toBeGreaterThan(0);
  info.release();
  await expect(page.getByTestId('tenant-summary-error')).toContainText('摘要后端异常');
});

// ── 顶栏切换器：没有可用操作时不显示 ──
test('普通用户只有当前租户时不显示切换器，仍可从“我的租户”进入', async ({ page }) => {
  world = newWorld({ members: [member(1)] });
  await page.goto(`${baseURL}/account/profile`);
  await page.locator('.user-entry').click();
  await expect(page.locator('.arco-dropdown-option', { hasText: '我的租户' })).toBeVisible();
  await expect(page.locator('.arco-dropdown-option', { hasText: '切换租户' })).toHaveCount(0);
});

test('系统管理员在租户内即使只有当前租户也显示切换器，用于返回管理后台', async ({ page }) => {
  world = newWorld({ isSystemAdmin: true, members: [member(1)] });
  await openTenantPicker(page);
  const modal = page.locator('.arco-modal');
  await expect(modal.getByText('管理后台')).toBeVisible();
  await modal.getByTestId('header-tenant-switch-0').click();
  await expect.poll(() => switchCalls.length).toBe(1);
  expectSafeSwitch(switchCalls[0], 0);
});

test('系统管理员已在管理后台且没有可切换租户时不显示切换器', async ({ page }) => {
  world = newWorld({ isSystemAdmin: true, initialTenantId: 0, members: [] });
  await seedStaleTenantCode(page, '');
  await page.goto(`${baseURL}/account/profile`);
  await page.locator('.user-entry').click();
  await expect(page.locator('.arco-dropdown-option', { hasText: '我的租户' })).toBeVisible();
  await expect(page.locator('.arco-dropdown-option', { hasText: '切换租户' })).toHaveCount(0);
});
