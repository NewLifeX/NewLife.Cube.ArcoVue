import { expect, test, type APIRequestContext } from '@playwright/test';
import { apiCreate, apiDelete, apiList } from './helpers';

const prefix = `e2e6-${Date.now()}`;
let ctx: APIRequestContext;
const created: Array<{ path: string; id: string | number }> = [];

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
});

test.afterAll(async () => {
  for (const item of created.reverse()) await apiDelete(ctx, `${item.path}/${item.id}`);
  await ctx.dispose();
});

test.describe('列表 ItemType 渲染', () => {
  test('数值列右对齐并输出千分位', async ({ page }) => {
    const rule = await apiCreate(ctx, '/api/Admin/AccessRule', {
      Name: `${prefix}-rule`,
      Enable: false,
      Priority: 1234567,
      ActionKind: 2,
      BlockCode: 404,
      LimitDimension: 1,
      LimitCycle: 60,
      LimitTimes: 10,
    });
    created.push({ path: '/api/Admin/AccessRule', id: rule.id });

    await page.goto('/Admin/AccessRule');
    await expect(page.locator('.arco-table')).toBeVisible();
    await page.getByPlaceholder('请输入关键字').fill(`${prefix}-rule`);
    await page.getByRole('button', { name: '搜索' }).click();

    const row = page.locator('.arco-table-element tbody tr').filter({ hasText: `${prefix}-rule` });
    await expect(row).toHaveCount(1);
    const cell = row.locator('td').filter({ hasText: '1,234,567' });
    await expect(cell).toHaveCount(1);
    const header = page.locator('.arco-table-th').filter({ hasText: '优先级' });
    await expect(header.locator('.arco-table-cell-align-right')).toHaveCount(1);
  });

  test('图片字段渲染缩略图', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.arco-table')).toBeVisible();
    await page.getByPlaceholder('请输入关键字').fill('admin');
    await page.getByRole('button', { name: '搜索' }).click();

    const row = page.locator('.arco-table-element tbody tr').first();
    await expect(row).toBeVisible();
    const image = row.locator('img.cell-image');
    await expect(image).toBeVisible();
    const src = await image.getAttribute('src');
    expect(src).toMatch(/\/(Sso|Cube)\/Avatar\?id=\d+/);
  });

  test('HTML 字段只读渲染：标签被清理', async ({ page }) => {
    const name = `${prefix}-html`;
    const user = await apiCreate(ctx, '/api/Admin/User', {
      Name: name,
      DisplayName: '<b>BOLD_MARK</b>',
      Password: 'e2e6Pass!',
      Enable: false,
      RoleId: 4,
    });
    created.push({ path: '/api/Admin/User', id: user.id });

    await expect
      .poll(
        async () => {
          const logs = await apiList(ctx, '/api/Admin/Log', { pageSize: 20 });
          return (logs.data ?? []).some((item: { remark?: string }) => String(item.remark ?? '').includes(name));
        },
        { timeout: 15_000 },
      )
      .toBe(true);

    await page.goto('/Admin/Log');
    await expect(page.locator('.arco-table')).toBeVisible();
    const row = page.locator('.arco-table-element tbody tr').filter({ hasText: name }).first();
    await expect(row).toBeVisible();
    const remark = row.locator('td').filter({ hasText: '昵称=BOLD_MARK' });
    await expect(remark).toHaveCount(1);
    await expect(remark).not.toContainText('<b>');
  });

  test('超链接与虚拟列：定时作业日志链接可跳转', async ({ page }) => {
    await page.goto('/Cube/CronJob');
    await expect(page.locator('.arco-table')).toBeVisible();

    const firstRow = page.locator('.arco-table-element tbody tr').first();
    const link = firstRow.locator('a.cell-link').filter({ hasText: '/Admin/Log?category=CronJob' }).first();
    await expect(link).toBeVisible();
    const href = await link.evaluate((element) => (element as HTMLAnchorElement).href);
    const url = new URL(href);
    expect(url.pathname).toBe('/Admin/Log');
    expect(url.searchParams.get('category')).toBe('CronJob');
    expect(Number(url.searchParams.get('linkId'))).toBeGreaterThan(0);

    await link.click();
    await page.waitForURL((target) => target.pathname === '/Admin/Log' && target.searchParams.get('category') === 'CronJob');
    await expect(page.locator('.arco-table')).toBeVisible();
  });
});
