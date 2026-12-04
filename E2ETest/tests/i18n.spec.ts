import { expect, test } from '@playwright/test';

test.describe('多语言即时切换', () => {
  test('切换英文后 html lang、侧栏与列头同步变化', async ({ page }) => {
    await page.goto('/home');
    const sider = page.locator('.arco-layout-sider');
    await expect(sider.getByText('系统管理', { exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');

    await page.locator('.language-switch').click();
    const english = page.locator('.arco-dropdown-option:visible').filter({ hasText: 'English' }).first();
    await expect(english).toBeVisible();
    await english.click();
    await page.waitForURL('**/home');
    await expect(page.locator('.arco-layout-sider')).toBeVisible();

    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(sider.getByText('System', { exact: true })).toBeVisible();
    await sider.getByText('System', { exact: true }).click();
    await expect(sider.getByText('User', { exact: true })).toBeVisible();
    await expect(sider.getByText('系统管理', { exact: true })).toHaveCount(0);

    await page.goto('/Admin/User');
    await expect(page.locator('.arco-table')).toBeVisible();
    await expect(page.locator('.arco-table-th .arco-auto-tooltip-content').filter({ hasText: /^Name$/ })).toHaveCount(1);
    await expect(page.locator('.arco-table-th .arco-auto-tooltip-content').filter({ hasText: /^名称$/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Search' })).toBeVisible();
  });
});
