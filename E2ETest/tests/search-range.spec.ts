import { expect, test, type APIRequestContext } from '@playwright/test';
import { apiCreate, apiDelete } from './helpers';

const prefix = `e2e6-${Date.now()}`;
let ctx: APIRequestContext;
let createdId: string | number;

function day(offset: number) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
  const item = await apiCreate(ctx, '/api/Admin/Parameter', {
    Name: prefix,
    Category: prefix,
    Value: 'date-range',
    Kind: 0,
    Ex1: 0,
    Ex2: 0,
    Ex3: 0,
    Enable: true,
  });
  createdId = item.id;
});

test.afterAll(async () => {
  if (createdId) await apiDelete(ctx, `/api/Admin/Parameter/${createdId}`);
  await ctx.dispose();
});

test.describe('搜索区间控件', () => {
  test('日期区间按开始与结束筛选，数值字段不误用区间控件', async ({ page }) => {
    await page.goto('/Admin/Parameter');
    await expect(page.locator('.arco-table')).toBeVisible();

    const start = page.getByPlaceholder('开始日期');
    const end = page.getByPlaceholder('结束日期');
    await expect(start).toHaveCount(1);
    await expect(end).toHaveCount(1);
    // UserId 是单值数值字段，不能渲染成“开始/结束”区间
    await expect(page.getByPlaceholder('开始', { exact: true })).toHaveCount(0);
    await expect(page.getByPlaceholder('结束', { exact: true })).toHaveCount(0);
    await expect(page.getByPlaceholder('请输入用户')).toHaveCount(1);

    await start.click();
    await start.fill(`${day(0)} 00:00:00`);
    await page.keyboard.press('Enter');
    await end.click();
    await end.fill(`${day(0)} 23:59:59`);
    await page.keyboard.press('Enter');
    await page.mouse.click(1300, 120);
    await expect(page.locator('.arco-trigger-popup:visible')).toHaveCount(0);
    await expect(start).toHaveValue(`${day(0)} 00:00:00`);
    await expect(end).toHaveValue(`${day(0)} 23:59:59`);
    // 新元数据不再下发关键字搜索：用唯一类别 + 日期区间一起筛选
    await page.getByPlaceholder('请输入类别').fill(prefix);
    const todayRequest = page.waitForRequest(
      (request) => request.url().includes('/api/Admin/Parameter?') && request.url().includes('dtStart'),
      { timeout: 10_000 },
    );
    await page.getByRole('button', { name: '搜索' }).click();
    const url = new URL((await todayRequest).url());
    expect(url.searchParams.get('dtStart')).toBe(`${day(0)} 00:00:00`);
    expect(url.searchParams.get('dtEnd')).toBe(`${day(0)} 23:59:59`);
    await expect(page.locator('.arco-table-element tbody tr')).toHaveCount(1);
    await expect(page.locator('.arco-table')).toContainText(prefix);

    await start.click();
    await start.fill(`${day(1)} 00:00:00`);
    await page.keyboard.press('Enter');
    await end.click();
    await end.fill(`${day(1)} 23:59:59`);
    await page.keyboard.press('Enter');
    await page.mouse.click(1300, 120);
    await expect(page.locator('.arco-trigger-popup:visible')).toHaveCount(0);
    await page.getByRole('button', { name: '搜索' }).click();
    await expect(page.locator('.arco-table')).toContainText('暂无数据');
  });
});
