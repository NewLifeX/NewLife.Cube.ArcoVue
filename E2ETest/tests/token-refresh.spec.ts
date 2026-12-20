import { expect, test, type Page } from '@playwright/test';

async function loginByPassword(page: Page, remember: boolean) {
  await page.goto('/login');
  await page.getByPlaceholder('请输入用户名').fill('admin');
  await page.getByPlaceholder('请输入密码').fill('admin');
  if (remember) await page.locator('.arco-checkbox').filter({ hasText: '记住登录状态' }).click();
  await page.locator('.login-card button[type="submit"]').click();
  await page.waitForURL('**/home', { timeout: 30_000 });
}

async function refreshStorage(page: Page): Promise<Record<string, string>> {
  return page.evaluate(() => {
    const result: Record<string, string> = {};
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key && key.startsWith('cube.arco.')) result[key] = localStorage.getItem(key) ?? '';
    }
    return result;
  });
}

test.describe('记住登录与访问令牌自动续期', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('记住登录后 401 自动刷新并重放原请求；退出后撤销刷新凭据', async ({ page }) => {
    await loginByPassword(page, true);
    const before = await refreshStorage(page);
    expect(before['cube.arco.tokenRefreshEligible']).toBe('true');
    expect(before['cube.arco.tokenRefreshEligible'] ?? '').not.toBe('');
    expect(before['cube.arco.refreshToken']).toBeTruthy();

    let hits = 0;
    let firstAuth = '';
    let secondAuth = '';
    await page.route('**/api/Admin/Parameter*', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.pathname !== '/api/Admin/Parameter' || request.method() !== 'GET') {
        await route.continue();
        return;
      }
      hits += 1;
      if (hits === 1) {
        firstAuth = request.headers()['authorization'] ?? '';
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ code: 401, message: 'expired' }),
        });
        return;
      }
      secondAuth = request.headers()['authorization'] ?? '';
      await route.continue();
    });

    const refreshRequest = page.waitForRequest(
      (request) => request.url().endsWith('/Auth/Refresh') && request.method() === 'POST',
      { timeout: 20_000 },
    );
    await page.goto('/Admin/Parameter');
    const refresh = await refreshRequest;
    expect(refresh.postDataJSON()).toMatchObject({ userName: 'admin', refreshToken: expect.any(String) });
    await expect(page.locator('.arco-table-element tbody tr').first()).toBeVisible({ timeout: 30_000 });
    expect(hits).toBeGreaterThanOrEqual(2);
    expect(firstAuth.length).toBeGreaterThan(20);
    expect(secondAuth.length).toBeGreaterThan(20);
    expect(secondAuth).not.toBe(firstAuth);
    await expect(page).toHaveURL(/\/Admin\/Parameter$/);

    await page.locator('.user-entry').click();
    await page.locator('.arco-dropdown:visible').getByText('退出登录', { exact: true }).click();
    await page.waitForURL('**/login');
    const after = await refreshStorage(page);
    expect(after['cube.arco.refreshToken']).toBeUndefined();
    expect(after['cube.arco.tokenRefreshEligible']).toBeUndefined();
  });

  test('SSO 回跳携带刷新令牌与用户名时建立续期会话并按新访问令牌重放', async ({ page }) => {
    await loginByPassword(page, true);
    const accessToken = await page.evaluate(() => {
      const match = document.cookie.match(/(?:^|;\s*)token=([^;]*)/);
      return match ? decodeURIComponent(match[1]) : '';
    });
    const refreshToken = await page.evaluate(() => localStorage.getItem('cube.arco.refreshToken') ?? '');
    expect(accessToken.length, '登录应返回访问令牌').toBeGreaterThan(20);
    expect(refreshToken, '记住登录时应返回刷新令牌').toBeTruthy();
    await page.context().clearCookies();
    await page.evaluate(() => localStorage.clear());
    await page.goto(
      `/#token=${encodeURIComponent(accessToken)}&refresh_token=${encodeURIComponent(refreshToken)}&u=${encodeURIComponent('admin')}`,
    );
    await page.waitForURL((url) => !url.hash.includes('token='), { timeout: 30_000 });
    const stored = await refreshStorage(page);
    expect(stored['cube.arco.tokenRefreshEligible']).toBe('true');
    expect(stored['cube.arco.refreshToken']).toBe(refreshToken);
    expect(stored['cube.arco.tokenRefreshUser']).toBe('admin');

    let hits = 0;
    await page.route('**/api/Admin/Role*', async (route) => {
      const request = route.request();
      if (new URL(request.url()).pathname !== '/api/Admin/Role' || request.method() !== 'GET') {
        await route.continue();
        return;
      }
      hits += 1;
      if (hits === 1) {
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ code: 401, message: 'expired' }),
        });
        return;
      }
      await route.continue();
    });
    const refreshRequest = page.waitForRequest(
      (request) => request.url().endsWith('/Auth/Refresh') && request.method() === 'POST',
      { timeout: 20_000 },
    );
    await page.goto('/Admin/Role');
    const refresh = await refreshRequest;
    expect(refresh.postDataJSON()).toMatchObject({ userName: 'admin', refreshToken });
    await expect(page.locator('.arco-table-element tbody tr').first()).toBeVisible({ timeout: 30_000 });
    expect(hits).toBeGreaterThanOrEqual(2);
  });

  test('未勾选记住登录时 401 不续期，清理登录态并回到登录页', async ({ page }) => {
    await loginByPassword(page, false);
    const stored = await refreshStorage(page);
    expect(stored['cube.arco.tokenRefreshEligible']).toBeUndefined();

    const refreshRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().endsWith('/Auth/Refresh')) refreshRequests.push(request.url());
    });
    let denied = false;
    await page.route('**/api/Admin/Parameter*', async (route) => {
      const request = route.request();
      if (new URL(request.url()).pathname !== '/api/Admin/Parameter' || request.method() !== 'GET') {
        await route.continue();
        return;
      }
      denied = true;
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ code: 401, message: 'expired' }),
      });
    });

    await page.goto('/Admin/Parameter');
    await page.waitForURL('**/login**', { timeout: 30_000 });
    expect(denied).toBe(true);
    expect(refreshRequests).toEqual([]);
  });
});
