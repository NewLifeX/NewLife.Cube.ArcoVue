import fs from 'node:fs';
import { expect, test, type APIRequestContext, type Browser } from '@playwright/test';
import {
  apiDelete,
  apiDetail,
  cleanupNotifications,
  createUser,
  loginAndSaveState,
  sendNotification,
} from './helpers';

const STATE_PATH = '.auth/e2e6-notify.json';
const prefix = `e2e6-${Date.now()}`;

let adminCtx: APIRequestContext;
let browserRef: Browser;
let userId = 0;
let menuPermission: string | null = null;
let grantedPermission = false;

test.beforeAll(async ({ browser, playwright, baseURL }) => {
  browserRef = browser;
  adminCtx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });

  const menu = await apiDetail(adminCtx, '/api/Admin/Menu/29');
  menuPermission = menu.permission ?? null;
  if (!String(menuPermission ?? '').includes('2#')) {
    const res = await adminCtx.put('/api/Admin/Menu/29', { data: { id: 29, permission: '2#添加' } });
    expect(res.ok()).toBeTruthy();
    grantedPermission = true;
  }

  const userName = `${prefix}-user`;
  const user = await createUser(adminCtx, userName, 'E2E Notify', { RoleId: 4 });
  userId = Number(user.id);
  await loginAndSaveState(browser, userName, 'e2e12345', STATE_PATH);
});

test.afterAll(async () => {
  await cleanupNotifications(adminCtx, prefix).catch(() => undefined);
  if (userId) await apiDelete(adminCtx, `/api/Admin/User/${userId}`);
  if (grantedPermission) {
    await adminCtx.put('/api/Admin/Menu/29', { data: { id: 29, permission: menuPermission ?? '' } });
  }
  await adminCtx.dispose();
  fs.rmSync(STATE_PATH, { force: true });
});

test.afterEach(async () => {
  await cleanupNotifications(adminCtx, prefix);
});

test.describe('通知铃铛与消息中心', () => {
  test('铃铛显示未读数、展开最近消息并可进入消息中心', async ({ playwright, baseURL }) => {
    const context = await browserRef.newContext({ baseURL, storageState: STATE_PATH, locale: 'zh-CN' });
    const page = await context.newPage();
    await page.request.post('/Notify/ReadAll');

    const title = `${prefix}-最近消息`;
    await sendNotification(adminCtx, userId, title, '铃铛最近消息内容');
    await page.goto('/home');

    await expect(page.locator('.arco-badge-number')).toHaveText('1');
    const bell = page.locator('.arco-layout-header button[title="消息中心"]');
    await expect(bell).toBeVisible();
    await bell.click();

    const item = page.locator('.bell-panel .bell-item').filter({ hasText: title }).first();
    await expect(item).toBeVisible();
    await expect(item.locator('.bell-item-meta')).toContainText('业务');

    await page.locator('.bell-header').getByText('查看全部', { exact: true }).click();
    await page.waitForURL('**/notify');
    await expect(page.locator('.message-item').filter({ hasText: title })).toBeVisible();

    await context.close();
  });

  test('消息中心：关键字筛选、标记已读、全部已读与删除', async ({ playwright, baseURL }) => {
    const context = await browserRef.newContext({ baseURL, storageState: STATE_PATH, locale: 'zh-CN' });
    const page = await context.newPage();
    await page.request.post('/Notify/ReadAll');

    const titles = [`${prefix}-A`, `${prefix}-B`, `${prefix}-C`];
    for (const title of titles) await sendNotification(adminCtx, userId, title, `${title} 内容`);

    await page.goto('/notify');
    await page.getByPlaceholder('关键字').fill(prefix);
    await page.getByRole('button', { name: '搜索' }).click();
    const rows = page.locator('.message-item');
    await expect(rows).toHaveCount(3);

    const first = rows.filter({ hasText: titles[0] }).first();
    await expect(first).toHaveClass(/unread/);
    const readResp = page.waitForResponse(
      (r) => r.url().includes('/Notify/Read') && r.request().method() === 'POST',
      { timeout: 15_000 },
    );
    await first.locator('.message-meta').getByText('标记已读', { exact: true }).click();
    await readResp;
    await expect(first).not.toHaveClass(/unread/, { timeout: 15_000 });
    await expect(page.locator('.message-item.unread')).toHaveCount(2);

    const allRead = page.locator('.notify-head').getByRole('button', { name: '全部已读' });
    await allRead.click();
    await expect(page.locator('.message-item.unread')).toHaveCount(0, { timeout: 15_000 });

    const toDelete = rows.filter({ hasText: titles[1] });
    await toDelete.getByText('删除', { exact: true }).click();
    const confirm = page.locator('.arco-popconfirm').filter({ hasText: '确认删除该消息？' });
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: '确定' }).click();
    await expect(rows.filter({ hasText: titles[1] })).toHaveCount(0);
    await expect(rows).toHaveCount(2);

    await context.close();
  });
});
