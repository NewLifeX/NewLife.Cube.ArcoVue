import { expect, test, type Page } from '@playwright/test';
import { installMockRoutes, json, ok, parseMockBaseUrl, readIndexHtml, waitForServer } from './support/mock-env';

/**
 * 菜单搜索 searchable 规则 mock 验收（不启动后端）：
 * 显式 searchable=false 的菜单不进入搜索结果与快捷入口，但仍用于侧栏、路由与列表页头菜单匹配；
 * 未标记的菜单（含隐藏菜单）保持既有行为。
 */
const baseURL = parseMockBaseUrl(process.env.E2E_MOCK_BASE_URL);
const indexHtml = readIndexHtml();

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
      { id: 2, name: 'User', displayName: '用户管理', parentId: 1, url: '/Admin/User', visible: true, children: [] },
      { id: 3, name: 'NoSearch', displayName: '禁搜可见页', parentId: 1, url: '/Admin/NoSearch', visible: true, searchable: false, children: [] },
      {
        id: 4,
        name: 'TenantUser',
        displayName: '租户成员',
        parentId: 1,
        url: '/Admin/TenantUser',
        visible: false,
        searchable: false,
        remark: '仅从租户列表进入',
        children: [],
      },
      { id: 5, name: 'LegacyHidden', displayName: '隐藏未标记', parentId: 1, url: '/Admin/LegacyHidden', visible: false, children: [] },
      { id: 6, name: 'Explicit', displayName: '显式可搜', parentId: 1, url: '/Admin/Explicit', visible: true, searchable: true, children: [] },
    ],
  },
  { id: 10, name: 'RootOff', displayName: '禁搜根菜单', parentId: 0, url: '/Root/Off', visible: true, searchable: false, children: [] },
];

const pageMeta = {
  entity: { name: 'User', displayName: '用户', primaryKey: 'id' },
  setting: { enableNavbar: true, enableAdd: true, enableSelect: true, isReadOnly: false },
  list: [
    { name: 'id', displayName: '编号', header: '编号', typeName: 'Int32', primaryKey: true, visible: true, width: 100 },
    { name: 'name', displayName: '名称', header: '名称', typeName: 'String', visible: true, width: 160 },
  ],
  form: [{ name: 'id', displayName: '编号', typeName: 'Int32', primaryKey: true }],
  search: [{ name: 'q', displayName: '关键字', typeName: 'String', itemType: 'search' }],
  toolbar: [],
};

let unknown: string[] = [];

test.beforeAll(async () => {
  await waitForServer(baseURL);
});

test.beforeEach(async ({ page }) => {
  unknown = [];
  await page.context().addCookies([{ name: 'token', value: 'e2e-token', url: baseURL }]);
  await installMockRoutes(page, baseURL, indexHtml, unknown, (request, url) => {
    const method = request.method();
    const pathname = url.pathname;
    if (method === 'GET' && pathname === '/Auth/Info') return json(ok(userInfo));
    if (method === 'GET' && pathname === '/Cube/MenuTree') return json(ok(menuTree));
    if (method === 'GET' && pathname === '/Cube/Site') return json(ok({ name: 'E2E Arco', features: { menuSearch: true } }));
    if (method === 'GET' && pathname === '/Notify/Count') return json(ok({ count: 0 }));
    if (method === 'GET' && pathname === '/Notify/Recent') return json(ok([]));
    if (method === 'POST' && pathname === '/Notify/StreamTicket') return json(ok({ ticket: '' }));

    const entity = /^\/api\/Admin\/(User|NoSearch|TenantUser|LegacyHidden|Explicit)(?:\/(meta|charts))?$/.exec(pathname);
    if (entity && method === 'GET') {
      if (entity[2] === 'meta') return json(ok(pageMeta));
      if (entity[2] === 'charts') return json(ok([]));
      return json({ ...ok([{ id: 1, name: 'E2E 记录' }]), page: { pageIndex: 1, pageSize: 20, totalCount: 1 } });
    }
    return undefined;
  });
});

test.afterEach(() => {
  expect(unknown, `出现未登记的请求：${unknown.join(', ')}`).toEqual([]);
});

async function openSearch(page: Page) {
  await page.goto(`${baseURL}/Admin/User`);
  await expect(page.locator('.page-head .page-title')).toHaveText('用户管理');
  const input = page.locator('.arco-layout-sider').getByPlaceholder('搜索菜单（支持拼音/首字母）');
  await input.click();
  return input;
}

const results = (page: Page) => page.locator('.menu-search-panel .panel-item');

test('菜单搜索结果不含 searchable=false，显式 true 与未标记照常命中', async ({ page }) => {
  const input = await openSearch(page);
  await input.fill('/Admin');
  await expect(results(page).filter({ hasText: '用户管理' })).toHaveCount(1);
  await expect(results(page).filter({ hasText: '显式可搜' })).toHaveCount(1);
  await expect(results(page).filter({ hasText: '禁搜可见页' })).toHaveCount(0);
  await expect(results(page).filter({ hasText: '租户成员' })).toHaveCount(0);
  // 隐藏但未标记的菜单与改动前一致：不在侧栏菜单树里，也就不在搜索结果里
  await expect(results(page).filter({ hasText: '隐藏未标记' })).toHaveCount(0);

  await input.fill('禁搜');
  await expect(page.locator('.menu-search-panel .arco-empty')).toBeVisible();
  await expect(results(page)).toHaveCount(0);
  await input.fill('NoSearch');
  await expect(results(page)).toHaveCount(0);
});

test('快捷入口不含 searchable=false 的根菜单', async ({ page }) => {
  await openSearch(page);
  await expect(page.locator('.menu-search-panel .panel-title')).toHaveText('快捷入口');
  await expect(results(page).filter({ hasText: '系统管理' })).toHaveCount(1);
  await expect(results(page).filter({ hasText: '禁搜根菜单' })).toHaveCount(0);
});

test('未被排除的结果仍可回车跳转', async ({ page }) => {
  const input = await openSearch(page);
  await input.fill('显式可搜');
  await expect(results(page)).toHaveCount(1);
  await input.press('Enter');
  await expect(page).toHaveURL(/\/Admin\/Explicit$/);
  await expect(page.locator('.page-head .page-title')).toHaveText('显式可搜');
});

test('searchable=false 的菜单仍用于侧栏路由与列表页头匹配', async ({ page }) => {
  await page.goto(`${baseURL}/Admin/User`);
  const sider = page.locator('.arco-layout-sider');
  // 可见但禁搜：侧栏仍展示并可进入
  await sider.getByText('禁搜可见页', { exact: true }).click();
  await expect(page).toHaveURL(/\/Admin\/NoSearch$/);
  await expect(page.locator('.page-head .page-title')).toHaveText('禁搜可见页');

  // 隐藏且禁搜（租户成员）：直达路由时页头仍取菜单名与 remark
  await page.goto(`${baseURL}/Admin/TenantUser?tenantId=1`);
  await expect(page.locator('.page-head .page-title')).toHaveText('租户成员');
  await expect(page.locator('.page-head .page-desc')).toHaveText('仅从租户列表进入');

  // 隐藏未标记：页头匹配行为不变
  await page.goto(`${baseURL}/Admin/LegacyHidden`);
  await expect(page.locator('.page-head .page-title')).toHaveText('隐藏未标记');
});
