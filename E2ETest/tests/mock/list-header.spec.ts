import { expect, test, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, '../../../NewLife.Cube.ArcoVue/web');
const longTitle = '审计日志（超长菜单名称用于窄屏省略测试，不应把页面撑出横向滚动）';
const longRemark =
  '审计日志记录所有登录、数据变更与权限调整操作，备注同样很长；窄屏下应省略显示且不能撑破页面容器，悬停仍可查看完整内容。';

const userInfo = {
  id: 1,
  name: 'e2e',
  displayName: 'E2E 管理员',
  roleName: '系统管理员',
  isSystemAdmin: true,
  permission: '-1',
  enableTenant: false,
};

const menuTree = [
  {
    id: 1,
    name: 'Admin',
    displayName: '系统管理',
    parentId: 0,
    url: '/Admin',
    visible: true,
    children: [
      {
        id: 2,
        name: 'User',
        displayName: '用户管理（精确匹配）',
        parentId: 1,
        url: '/Admin/User',
        visible: true,
        remark: '  用户与账号信息，包含登录、角色和状态维护。  ',
        children: [],
      },
      {
        id: 3,
        name: 'Role',
        displayName: '角色管理',
        parentId: 1,
        url: '/Admin/Role',
        visible: true,
        remark: '   ',
        children: [],
      },
      {
        id: 4,
        name: 'Audit',
        displayName: longTitle,
        parentId: 1,
        url: '/Admin/Audit',
        visible: true,
        remark: longRemark,
        children: [],
      },
      {
        id: 5,
        name: 'WhitespaceName',
        displayName: '   ',
        parentId: 1,
        url: '/Admin/Whitespace',
        visible: true,
        children: [],
      },
    ],
  },
  // 与 /Admin/User 共存的短路径菜单：页头必须选择精确匹配项
  { id: 10, name: 'User', displayName: '短路径用户', parentId: 0, url: '/User', visible: true, children: [] },
];

const pageMeta = {
  entity: { name: 'User', displayName: '用户', primaryKey: 'id' },
  setting: { enableNavbar: true, enableAdd: true, enableSelect: true, isReadOnly: false },
  list: [
    { name: 'id', displayName: '编号', header: '编号', typeName: 'Int32', primaryKey: true, visible: true, width: 100 },
    { name: 'name', displayName: '名称', header: '名称', typeName: 'String', visible: true, width: 160 },
    { name: 'enable', displayName: '启用', header: '启用', typeName: 'Boolean', visible: true, width: 100 },
  ],
  form: [
    { name: 'id', displayName: '编号', typeName: 'Int32', primaryKey: true },
    { name: 'name', displayName: '名称', typeName: 'String', required: true },
    { name: 'enable', displayName: '启用', typeName: 'Boolean' },
  ],
  search: [{ name: 'q', displayName: '关键字', typeName: 'String', itemType: 'search' }],
  toolbar: [],
};

let vite: ChildProcess | undefined;
let baseURL = '';
const indexHtml = readFileSync(path.join(webRoot, 'index.html'), 'utf8');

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
    await new Promise((resolve) => setTimeout(resolve, 200));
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
  await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5_000))]);
});

let unknown: string[] = [];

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

function ok(data: unknown) {
  return { code: 0, data };
}

function apiResponse(method: string, pathname: string): unknown {
  if (method === 'GET' && pathname === '/Auth/Info') return ok(userInfo);
  if (method === 'GET' && pathname === '/Cube/MenuTree') return ok(menuTree);
  if (method === 'GET' && pathname === '/Cube/Site') return ok({ name: 'E2E Arco', features: { menuSearch: false } });
  if (method === 'GET' && pathname === '/Notify/Count') return ok({ count: 0 });
  if (method === 'GET' && pathname === '/Notify/Recent') return ok([]);
  if (method === 'POST' && pathname === '/Notify/StreamTicket') return ok({ ticket: '' });

  const entity = /^\/api\/Admin\/(User|Role|Audit|Ghost|Whitespace)(?:\/(meta|charts))?$/.exec(pathname);
  if (entity && method === 'GET') {
    if (entity[2] === 'meta') return ok(pageMeta);
    if (entity[2] === 'charts') return ok([]);
    return {
      ...ok([{ id: 1, name: 'E2E 记录', enable: true }]),
      page: { pageIndex: 1, pageSize: 20, totalCount: 1 },
    };
  }
  return undefined;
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
    // 直达 history 路由时模拟 Vite 的 SPA fallback，避免 /Admin 被开发代理转发到后端
    if (request.resourceType() === 'document') {
      if (url.pathname === '/' || url.pathname === '/index.html') return route.continue();
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: indexHtml });
    }
    if (isViteAsset(url.pathname)) return route.continue();

    const body = apiResponse(request.method(), url.pathname);
    if (body === undefined) {
      unknown.push(`${request.method()} ${url.pathname}${url.search}`);
      return route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ code: 500, message: `unmocked request: ${request.method()} ${url.pathname}` }),
      });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
}

test.beforeEach(async ({ page }) => {
  unknown = [];
  await page.context().addCookies([{ name: 'token', value: 'e2e-token', url: baseURL }]);
  await mockAllApi(page);
});

test.afterEach(() => {
  expect(unknown, `出现未登记的请求：${unknown.join(', ')}`).toEqual([]);
});

test('从菜单进入列表页：页头左侧精确匹配菜单名，右侧显示 remark', async ({ page }) => {
  await page.goto(`${baseURL}/Admin/User`);
  await expect(page).toHaveURL(/\/Admin\/User$/);
  await expect(page.locator('.page-head .page-title')).toHaveText('用户管理（精确匹配）');
  await expect(page.locator('.page-head .page-desc')).toHaveText('用户与账号信息，包含登录、角色和状态维护。');
  await expect(page.locator('.page-head .page-title')).not.toContainText('短路径用户');
  await expect(page.getByRole('button', { name: '新增' })).toBeVisible();
  await expect(page.locator('.arco-table-element tbody tr').filter({ hasNotText: '暂无数据' }).first()).toBeVisible();

  // 真实页面导航：点击侧栏菜单切换到另一列表页，路由与页头同步更新
  const sider = page.locator('.arco-layout-sider');
  await expect(sider.getByText('系统管理', { exact: true })).toBeVisible();
  await sider.getByText('角色管理', { exact: true }).click();
  await expect(page).toHaveURL(/\/Admin\/Role$/);
  await expect(page.locator('.page-head .page-title')).toHaveText('角色管理');
});

test('菜单无 remark 时不渲染空白描述块', async ({ page }) => {
  await page.goto(`${baseURL}/Admin/Role`);
  await expect(page.locator('.page-head .page-title')).toHaveText('角色管理');
  await expect(page.locator('.page-head .page-desc')).toHaveCount(0);
});

test('菜单 displayName 纯空白时页头回退 name，不隐藏页头', async ({ page }) => {
  await page.goto(`${baseURL}/Admin/Whitespace`);
  await expect(page.locator('.page-head')).toBeVisible();
  await expect(page.locator('.page-head .page-title')).toHaveText('WhitespaceName');
  await expect(page.locator('.page-head .page-desc')).toHaveCount(0);
});

test('长菜单名与长 remark 在窄屏省略且不溢出', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`${baseURL}/Admin/Audit`);
  const head = page.locator('.page-head');
  await expect(head).toBeVisible();
  await expect(head.locator('.page-title')).toHaveText(longTitle);
  await expect(head.locator('.page-desc')).toHaveText(longRemark);
  await expect(head.locator('.page-title')).toHaveAttribute('title', longTitle);
  await expect(head.locator('.page-desc')).toHaveAttribute('title', longRemark);

  const sizes = await page.evaluate(() => ({
    documentClient: document.documentElement.clientWidth,
    documentScroll: document.documentElement.scrollWidth,
    bodyClient: document.body.clientWidth,
    bodyScroll: document.body.scrollWidth,
  }));
  expect(sizes.documentScroll).toBeLessThanOrEqual(sizes.documentClient);
  expect(sizes.bodyScroll).toBeLessThanOrEqual(sizes.bodyClient);

  const box = await head.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(360);
  await expect(head.locator('.page-title')).toHaveCSS('text-overflow', 'ellipsis');
});

test('MenuTree 无匹配菜单时不渲染页头', async ({ page }) => {
  await page.goto(`${baseURL}/Admin/Ghost`);
  await expect(page.locator('.arco-table')).toBeVisible();
  await expect(page.locator('.page-head')).toHaveCount(0);
});
