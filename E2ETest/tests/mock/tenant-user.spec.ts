import { expect, test, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, '../../../NewLife.Cube.ArcoVue/web');

const userInfo = {
  id: 1,
  name: 'e2e',
  displayName: 'E2E 管理员',
  roleName: '系统管理员',
  // 故意不给前端授权信息：租户隔离不能依赖按钮隐藏或权限位
  isSystemAdmin: false,
  permission: '0',
  enableTenant: false,
};

const menuTree = [
  { id: 1, name: 'TenantUserA', displayName: '租户A成员', parentId: 0, url: '/Admin/TenantUser?tenantId=101', visible: true, children: [] },
  { id: 2, name: 'TenantUserB', displayName: '租户B成员', parentId: 0, url: '/Admin/TenantUser?tenantId=202', visible: true, children: [] },
  { id: 3, name: 'Home', displayName: '工作台', parentId: 0, url: '/home', visible: true, children: [] },
];

const pageMeta = {
  entity: { name: 'TenantUser', displayName: '租户成员', primaryKey: 'id' },
  setting: { enableNavbar: true, enableAdd: true, enableSelect: true, isReadOnly: false },
  list: [
    { name: 'id', displayName: '编号', header: '编号', typeName: 'Int32', primaryKey: true, visible: true, width: 100 },
    { name: 'userName', displayName: '用户', header: '用户', typeName: 'String', visible: true, width: 160 },
    { name: 'tenantName', displayName: '租户', header: '租户', typeName: 'String', visible: true, width: 160 },
    { name: 'enable', displayName: '启用', header: '启用', typeName: 'Boolean', visible: true, width: 100 },
  ],
  form: [
    { name: 'id', displayName: '编号', typeName: 'Int32', primaryKey: true },
    { name: 'userName', displayName: '用户', typeName: 'String' },
  ],
  detail: [
    { name: 'id', displayName: '编号', typeName: 'Int32', primaryKey: true },
    { name: 'userName', displayName: '用户', typeName: 'String' },
  ],
  // 真实后端 /meta 会下发 TenantId 搜索字段（大写 T），用于验证冲突值清理
  search: [
    { name: 'q', displayName: '关键字', typeName: 'String', kind: 'keyword' },
    // 真实后端 TenantId 为 Int32，按 SPA-20r 不会渲染搜索项；这里以文本下发用于验证冲突参数清理
    { name: 'TenantId', displayName: '租户编号', typeName: 'String' },
  ],
  toolbar: [],
};

interface ListCall {
  tenantId: string | null;
  q: string | null;
  pageIndex: string | null;
  sort: string | null;
  desc: string | null;
  search: string;
}

let vite: ChildProcess | undefined;
let baseURL = '';
let unknown: string[] = [];
let listCalls: ListCall[] = [];
let detailCalls: string[] = [];
let deleteCalls: string[] = [];
let batchDeleteCalls: string[] = [];
let deleteAllCalls: string[] = [];
let putCalls: string[] = [];
let exportCalls: string[] = [];
const indexHtml = readFileSync(path.join(webRoot, 'index.html'), 'utf8');

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function ok(data: unknown) {
  return { code: 0, data };
}

function json(body: unknown) {
  return { status: 200, contentType: 'application/json', body: JSON.stringify(body) };
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => (port ? resolve(port) : reject(new Error('无法分配随机端口'))));
    });
  });
}

async function waitForServer(url: string, timeout = 30_000) {
  const deadline = Date.now() + timeout;
  let lastError = '';
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
      lastError = `HTTP ${res.status}`;
    } catch (ex) {
      lastError = ex instanceof Error ? ex.message : String(ex);
    }
    await sleep(200);
  }
  throw new Error(`Vite 未在 ${timeout}ms 内就绪：${lastError}`);
}

test.beforeAll(async () => {
  const port = await freePort();
  baseURL = `http://127.0.0.1:${port}`;
  const viteBin = path.join(webRoot, 'node_modules', 'vite', 'bin', 'vite.js');
  let output = '';
  vite = spawn(process.execPath, [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: webRoot,
    env: { ...process.env, BROWSER: 'none' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  vite.stdout?.on('data', (chunk) => (output += String(chunk)));
  vite.stderr?.on('data', (chunk) => (output += String(chunk)));
  try {
    await waitForServer(baseURL);
  } catch (ex) {
    throw new Error(`${ex instanceof Error ? ex.message : ex}\n${output}`);
  }
});

test.afterAll(async () => {
  if (!vite || vite.killed) return;
  const exited = new Promise<void>((resolve) => vite!.once('exit', () => resolve()));
  vite.kill();
  await Promise.race([exited, sleep(5_000)]);
});

function isViteAsset(pathname: string) {
  return (
    pathname === '/' ||
    pathname === '/index.html' ||
    pathname === '/favicon.ico' ||
    pathname.startsWith('/src/') ||
    pathname.startsWith('/@') ||
    pathname.startsWith('/node_modules/')
  );
}

function rowsFor(tenantId: number, q: string) {
  if (tenantId === 202) return [{ id: 2021, userName: 'B-成员', tenantName: '租户B', enable: true }];
  const rows = [
    { id: 1011, userName: 'A-成员一', tenantName: '租户A', enable: true },
    { id: 1012, userName: 'A-成员二', tenantName: '租户A', enable: true },
    { id: 1013, userName: 'A-成员三', tenantName: '租户A', enable: true },
  ];
  return q ? rows.map((row) => ({ ...row, userName: `A-${q}` })) : rows;
}

async function mockAllApi(page: Page) {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) {
      unknown.push(`${request.method()} ${url.href}`);
      return route.fulfill({ status: 500, contentType: 'application/json', body: '{"code":500,"message":"unmocked origin"}' });
    }
    if (request.resourceType() === 'document') {
      if (url.pathname === '/' || url.pathname === '/index.html') return route.continue();
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: indexHtml });
    }
    if (isViteAsset(url.pathname)) return route.continue();

    const method = request.method();
    const pathname = url.pathname;

    if (method === 'GET' && pathname === '/Auth/Info') return route.fulfill(json(ok(userInfo)));
    if (method === 'GET' && pathname === '/Cube/MenuTree') return route.fulfill(json(ok(menuTree)));
    if (method === 'GET' && pathname === '/Cube/Site') return route.fulfill(json(ok({ name: 'E2E Arco', features: { menuSearch: false } })));
    if (method === 'GET' && pathname === '/Notify/Count') return route.fulfill(json(ok({ count: 0 })));
    if (method === 'GET' && pathname === '/Notify/Recent') return route.fulfill(json(ok([])));
    if (method === 'POST' && pathname === '/Notify/StreamTicket') return route.fulfill(json(ok({ ticket: '' })));

    if (method === 'GET' && pathname === '/api/Admin/TenantUser/meta') return route.fulfill(json(ok(pageMeta)));
    if (method === 'GET' && pathname === '/api/Admin/TenantUser/charts') return route.fulfill(json(ok([])));

    if (method === 'GET' && pathname === '/api/Admin/TenantUser') {
      const call: ListCall = {
        tenantId: url.searchParams.get('tenantId'),
        q: url.searchParams.get('q'),
        pageIndex: url.searchParams.get('pageIndex'),
        sort: url.searchParams.get('sort'),
        desc: url.searchParams.get('desc'),
        search: url.search,
      };
      listCalls.push(call);
      if (call.q === 'slow') await sleep(1_200);
      const tenantId = Number(call.tenantId ?? 0);
      const pageIndex = Number(call.pageIndex ?? 1);
      const pageSize = Number(url.searchParams.get('pageSize') ?? 20);
      return route.fulfill(
        json({
          ...ok(rowsFor(tenantId, call.q ?? '')),
          page: { pageIndex, pageSize, totalCount: tenantId === 202 ? 1 : 45 },
        }),
      );
    }

    const detail = /^\/api\/Admin\/TenantUser\/(\d+)$/.exec(pathname);
    if (method === 'GET' && detail) {
      const id = Number(detail[1]);
      const tenantId = url.searchParams.get('tenantId');
      detailCalls.push(`${id}:${tenantId}`);
      if (id === 1011) await sleep(900);
      return route.fulfill(json(ok({ id, userName: id === 1011 ? 'STALE-DETAIL-A' : `DETAIL-${id}`, tenantId: Number(tenantId ?? 0) })));
    }

    if (method === 'DELETE' && pathname === '/api/Admin/TenantUser') {
      deleteCalls.push(`${url.searchParams.get('ids') ?? ''}:${url.searchParams.get('tenantId')}`);
      if (url.searchParams.get('ids')) batchDeleteCalls.push(url.search);
      else deleteAllCalls.push(url.search);
      return route.fulfill(json(ok(null)));
    }
    if (method === 'DELETE' && /^\/api\/Admin\/TenantUser\/\d+$/.test(pathname)) {
      deleteCalls.push(`${pathname}:${url.searchParams.get('tenantId')}`);
      return route.fulfill(json(ok(null)));
    }
    if (method === 'PUT' && /^\/api\/Admin\/TenantUser\/\d+$/.test(pathname)) {
      putCalls.push(`${pathname}:${url.searchParams.get('tenantId')}`);
      if (putCalls.length === 1) await sleep(700);
      return route.fulfill(json(ok(null)));
    }
    if (method === 'POST' && /^\/api\/Admin\/TenantUser\/(enable|disable)Select$/.test(pathname)) {
      putCalls.push(`${pathname}:${url.searchParams.get('tenantId')}`);
      if (putCalls.length === 1) await sleep(700);
      return route.fulfill(json(ok(null)));
    }
    if (method === 'GET' && pathname.endsWith('/TenantUser/export')) {
      exportCalls.push(url.search);
      return route.fulfill({
        status: 200,
        headers: {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': 'attachment; filename="members.csv"',
        },
        body: 'id,userName\r\n1011,A',
      });
    }

    unknown.push(`${method} ${pathname}${url.search}`);
    return route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ code: 500, message: `unmocked request: ${method} ${pathname}` }),
    });
  });
}

test.beforeEach(async ({ page }) => {
  unknown = [];
  listCalls = [];
  detailCalls = [];
  deleteCalls = [];
  batchDeleteCalls = [];
  deleteAllCalls = [];
  putCalls = [];
  exportCalls = [];
  await page.context().addCookies([{ name: 'token', value: 'e2e-token', url: baseURL }]);
  await mockAllApi(page);
});

test.afterEach(() => {
  expect(unknown, `出现未登记的请求：${unknown.join(', ')}`).toEqual([]);
});

function lastList() {
  return listCalls[listCalls.length - 1];
}

/** 抓取 URL 中所有大小写不敏感的 tenantid 参数 */
function tenantEntries(search: string) {
  return [...new URLSearchParams(search).entries()].filter(([key]) => key.toLowerCase() === 'tenantid');
}

/** 断言只存在唯一的小写 tenantId，且值等于路由租户 */
function assertUniqueTenant(search: string, tenantId = 101) {
  expect(tenantEntries(search)).toEqual([['tenantId', String(tenantId)]]);
}

async function waitList(predicate: (call: ListCall) => boolean) {
  await expect.poll(() => listCalls.some(predicate), { timeout: 10_000 }).toBe(true);
}

async function waitRows(page: Page, text: string) {
  await expect(page.locator('.arco-table-element tbody tr').filter({ hasText: text }).first()).toBeVisible();
}

async function switchTenant(page: Page, label: string, tenantId: number) {
  await page.locator('.arco-layout-sider').getByText(label, { exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`tenantId=${tenantId}`));
}

/** 弹窗打开时侧栏被遮罩挡住，通过历史路由模拟同路由换租户（组件复用） */
async function switchTenantByRoute(page: Page, tenantId: number) {
  await page.evaluate((id) => {
    window.history.pushState({}, '', `/Admin/TenantUser?tenantId=${id}`);
    window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
  }, tenantId);
  await expect(page).toHaveURL(new RegExp(`tenantId=${tenantId}`));
}

async function selectRows(page: Page, count: number) {
  const rows = page.locator('.arco-table-element tbody tr');
  for (let index = 0; index < count; index += 1) {
    await rows.nth(index).locator('.arco-checkbox').click();
  }
}

test('列表在搜索、重置、分页与排序中只带唯一 route tenantId，冲突字段不参与筛选', async ({ page }) => {
  await page.goto(`${baseURL}/Admin/TenantUser?tenantId=101`);
  await waitRows(page, 'A-成员一');
  assertUniqueTenant(lastList().search);
  // 前端没有授权信息，但列表按钮仍然可见：租户隔离不依赖前端授权
  await expect(page.getByRole('button', { name: '批量删除' }).first()).toBeVisible();
  // 只有路由 tenantId 时不算业务筛选，删除全部必须禁用
  await expect(page.getByRole('button', { name: '删除全部' })).toBeDisabled();

  // 用户输入冲突的 TenantId：请求仍只能保留唯一的小写 route tenantId
  let before = listCalls.length;
  await page.getByPlaceholder('请输入租户编号').fill('999');
  await page.getByRole('button', { name: '搜索' }).click();
  await expect.poll(() => listCalls.length > before).toBe(true);
  assertUniqueTenant(lastList().search);
  await expect(page.getByRole('button', { name: '删除全部' })).toBeDisabled();

  // 冲突字段仍留在表单时翻页，请求仍只能带唯一 route tenantId
  await page.locator('.arco-pagination-item-next').click();
  await waitList((call) => call.pageIndex === '2');
  assertUniqueTenant(listCalls.find((call) => call.pageIndex === '2')!.search);

  // 增加真实业务筛选后，删除全部才可用
  before = listCalls.length;
  await page.getByPlaceholder('请输入关键字').fill('Alice');
  await page.getByRole('button', { name: '搜索' }).click();
  await waitList((call) => call.q === 'Alice');
  const filtered = listCalls.find((call) => call.q === 'Alice');
  assertUniqueTenant(filtered!.search);
  await expect(page.getByRole('button', { name: '删除全部' })).toBeEnabled();

  // 重置：清空冲突字段与业务筛选，请求仍只带唯一 tenantId
  listCalls = [];
  await page.getByRole('button', { name: '重置' }).click();
  await expect.poll(() => listCalls.length > 0).toBe(true);
  expect(lastList().q).toBeNull();
  assertUniqueTenant(lastList().search);
  await expect(page.getByRole('button', { name: '删除全部' })).toBeDisabled();

  // 分页
  await page.locator('.arco-pagination-item-next').click();
  await waitList((call) => call.pageIndex === '2');
  assertUniqueTenant(listCalls.find((call) => call.pageIndex === '2')!.search);

  // 排序回到第一页并携带唯一 tenantId
  await page.locator('.arco-table-th').filter({ hasText: '用户' }).first().click();
  await waitList((call) => call.sort === 'userName');
  const sorted = listCalls.find((call) => call.sort === 'userName');
  assertUniqueTenant(sorted!.search);
  expect(sorted?.pageIndex).toBeNull();

  // 翻页保留排序
  await page.locator('.arco-pagination-item-next').click();
  await waitList((call) => call.pageIndex === '2' && call.sort === 'userName');
  assertUniqueTenant(listCalls.find((call) => call.pageIndex === '2' && call.sort === 'userName')!.search);

  // 取消排序：清空 sort/desc，且仍只带唯一 tenantId
  await page.locator('.arco-table-th').filter({ hasText: '用户' }).first().click();
  await waitList((call) => call.sort === 'userName' && call.desc === 'true');
  await page.locator('.arco-table-th').filter({ hasText: '用户' }).first().click();
  await waitList((call) => call.tenantId === '101' && call.sort === null && call.desc === null);
  assertUniqueTenant(lastList().search);
});

test('导出地址只带唯一 route tenantId 与当前筛选，冲突 TenantId 被剔除', async ({ page }) => {
  await page.goto(`${baseURL}/Admin/TenantUser?tenantId=101`);
  await waitRows(page, 'A-成员一');

  await page.getByPlaceholder('请输入租户编号').fill('999');
  await page.getByPlaceholder('请输入关键字').fill('Alice');
  await page.getByRole('button', { name: '搜索' }).click();
  await waitList((call) => call.q === 'Alice');
  assertUniqueTenant(listCalls.find((call) => call.q === 'Alice')!.search);

  const requestPromise = page.waitForRequest((request) => request.url().includes('/TenantUser/export'));
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '高级' }).click();
  await page.locator('.arco-dropdown-option:visible').filter({ hasText: '导出 CSV' }).first().click();
  const [request, download] = await Promise.all([requestPromise, downloadPromise]);

  const url = new URL(request.url());
  expect(url.searchParams.get('tenantId')).toBe('101');
  expect(url.searchParams.get('TenantId')).toBeNull();
  expect(url.searchParams.get('q')).toBe('Alice');
  assertUniqueTenant(url.search);
  expect(exportCalls.length).toBe(1);
  expect(download.suggestedFilename().toLowerCase()).toContain('.csv');
});

test('批量删除与删除全部 payload 只保留唯一 route tenantId，冲突 TenantId 不进入条件', async ({ page }) => {
  await page.goto(`${baseURL}/Admin/TenantUser?tenantId=101`);
  await waitRows(page, 'A-成员一');

  let before = listCalls.length;
  await page.getByPlaceholder('请输入租户编号').fill('999');
  await page.getByRole('button', { name: '搜索' }).click();
  await expect.poll(() => listCalls.length > before).toBe(true);
  assertUniqueTenant(lastList().search);

  // 批量删除
  await selectRows(page, 1);
  before = listCalls.length;
  await page.getByRole('button', { name: '批量删除' }).first().click();
  const batchModal = page.locator('.arco-modal').filter({ hasText: '确认删除选中的 1 条记录' });
  await expect(batchModal).toBeVisible();
  await batchModal.locator('.arco-btn-primary').click();
  await expect.poll(() => batchDeleteCalls.length).toBe(1);
  const batchSearch = batchDeleteCalls[0];
  expect(new URLSearchParams(batchSearch).get('ids')).toBe('1011');
  expect(new URLSearchParams(batchSearch).get('TenantId')).toBeNull();
  assertUniqueTenant(batchSearch);
  await expect.poll(() => listCalls.length > before).toBe(true);

  // 删除全部：必须另有业务筛选，路由 tenantId 不算筛选
  before = listCalls.length;
  await page.getByPlaceholder('请输入关键字').fill('Alice');
  await page.getByRole('button', { name: '搜索' }).click();
  await waitList((call) => call.q === 'Alice');
  assertUniqueTenant(listCalls.find((call) => call.q === 'Alice')!.search);

  await page.getByRole('button', { name: '删除全部' }).click();
  const deleteAllModal = page.locator('.arco-modal').filter({ hasText: '删除全部匹配记录' });
  await expect(deleteAllModal).toBeVisible();
  await expect(deleteAllModal).not.toContainText('999');
  await deleteAllModal.getByPlaceholder('删除全部').fill('删除全部');
  await deleteAllModal.locator('.arco-btn-primary').click();
  await expect.poll(() => deleteAllCalls.length).toBe(1);
  const allSearch = deleteAllCalls[0];
  expect(new URLSearchParams(allSearch).get('q')).toBe('Alice');
  expect(new URLSearchParams(allSearch).get('TenantId')).toBeNull();
  assertUniqueTenant(allSearch);
});
test('同路由切换租户：延迟列表响应不覆盖当前租户', async ({ page }) => {
  await page.goto(`${baseURL}/Admin/TenantUser?tenantId=101`);
  await waitRows(page, 'A-成员一');

  await page.getByPlaceholder('请输入关键字').fill('slow');
  await page.getByRole('button', { name: '搜索' }).click();
  await waitList((call) => call.tenantId === '101' && call.q === 'slow');

  await switchTenant(page, '租户B成员', 202);
  await waitRows(page, 'B-成员');
  await page.waitForTimeout(1_500);

  await expect(page.locator('.arco-table-element tbody tr').filter({ hasText: 'B-成员' }).first()).toBeVisible();
  await expect(page.locator('.arco-table-element tbody')).not.toContainText('A-slow');
});

test('延迟详情在 A→B→A 后不回填，旧详情请求带 tenantId', async ({ page }) => {
  await page.goto(`${baseURL}/Admin/TenantUser?tenantId=101`);
  await waitRows(page, 'A-成员一');

  await page.locator('.arco-table-element tbody tr').first().getByRole('button', { name: '详情' }).click();
  await expect.poll(() => detailCalls.length).toBe(1);
  expect(detailCalls[0]).toBe('1011:101');

  await switchTenantByRoute(page, 202);
  await waitRows(page, 'B-成员');
  await switchTenantByRoute(page, 101);
  await waitRows(page, 'A-成员一');

  await page.waitForTimeout(1_200);
  await expect(page.getByText('STALE-DETAIL-A')).toBeHidden();
  await expect(page.locator('.arco-table-element tbody tr').filter({ hasText: 'A-成员一' }).first()).toBeVisible();
});

test('旧确认在切换租户后关闭，且不会发出 DELETE', async ({ page }) => {
  await page.goto(`${baseURL}/Admin/TenantUser?tenantId=101`);
  await waitRows(page, 'A-成员一');

  await selectRows(page, 2);
  await page.getByRole('button', { name: '批量删除' }).first().click();
  const modal = page.locator('.arco-modal').filter({ hasText: '确认删除选中的 2 条记录' });
  await expect(modal).toBeVisible();

  await switchTenantByRoute(page, 202);
  await expect(modal).toBeHidden();
  await page.waitForTimeout(500);

  expect(deleteCalls).toEqual([]);
  await expect(page.locator('.batch-bar')).toHaveCount(0);
});

test('批处理每次请求前校验租户：切换后剩余批次不再发送', async ({ page }) => {
  await page.goto(`${baseURL}/Admin/TenantUser?tenantId=101`);
  await waitRows(page, 'A-成员一');

  await page.locator('.arco-table-element thead .arco-checkbox').click();
  await expect(page.locator('.batch-bar')).toBeVisible();
  await page.getByRole('button', { name: '批量启用' }).click();

  const modal = page.locator('.arco-modal').filter({ hasText: '批量启用' });
  await expect(modal).toBeVisible();
  await modal.locator('.arco-btn-primary').click();
  await expect.poll(() => putCalls.length).toBe(1);
  expect(putCalls[0].endsWith(':101')).toBe(true);

  await switchTenantByRoute(page, 202);
  await page.waitForTimeout(1_000);

  expect(putCalls.length).toBe(1);
  await expect(page.locator('.batch-bar')).toHaveCount(0);
});
