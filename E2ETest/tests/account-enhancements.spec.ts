import fs from 'node:fs';
import { expect, test } from '@playwright/test';

test.describe('账号中心增强', () => {
  test('个人中心导出当前用户数据', async ({ page }) => {
    await page.goto('/account/profile');
    const button = page.getByTestId('export-personal');
    await expect(button).toBeVisible({ timeout: 20_000 });
    await expect
      .poll(async () =>
        page.locator('input').evaluateAll((inputs) => inputs.some((input) => (input as HTMLInputElement).value === 'admin')),
      )
      .toBe(true);

    const downloadPromise = page.waitForEvent('download', { timeout: 30_000 });
    await button.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('personal-data.json');
    const file = await download.path();
    const text = fs.readFileSync(file, 'utf8');
    expect(text.length).toBeGreaterThan(20);
    const data = JSON.parse(text);
    expect(JSON.stringify(data)).toContain('admin');
  });

  test('改密策略无需旧密码时隐藏旧密码框，提交不带 oldPassword', async ({ page }) => {
    let submitted: Record<string, unknown> | null = null;
    // 先注册宽泛路由，再注册精确策略路由（Playwright 后注册者优先）
    await page.route('**/Admin/User/ChangePassword*', async (route) => {
      const request = route.request();
      if (new URL(request.url()).pathname.endsWith('/Admin/User/ChangePassword') && request.method() === 'POST') {
        submitted = request.postDataJSON();
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 0, data: true }) });
        return;
      }
      await route.continue();
    });
    await page.route(/\/Admin\/User\/ChangePasswordPolicy(?:\?|$)/, async (route) => {
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ code: 0, data: { requireOldPass: false } }),
      });
    });

    await page.goto('/account/security');
    await expect(page.getByText('当前登录方式无需原密码', { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByPlaceholder('请输入原密码')).toHaveCount(0);

    const passwordInputs = page
      .locator('.arco-card')
      .filter({ hasText: '修改密码' })
      .locator('input[type="password"]');
    await passwordInputs.nth(0).fill('Admin@123456!');
    await passwordInputs.nth(1).fill('Admin@123456!');
    await page.getByRole('button', { name: '修改密码', exact: true }).click();

    await expect.poll(() => submitted).not.toBeNull();
    expect(submitted).toBeTruthy();
    expect(submitted).not.toHaveProperty('oldPassword');
    await expect(page.locator('.arco-message').filter({ hasText: '密码修改成功' })).toBeVisible();
  });
});
