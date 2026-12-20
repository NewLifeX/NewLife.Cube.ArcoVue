import { expect, test } from '@playwright/test';

test.describe('多标签右键菜单', () => {
  test('目标标签刷新、固定首页保护、键盘打开与关闭全部', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.arco-table')).toBeVisible();
    await page.goto('/Admin/Role');
    await expect(page.locator('.arco-table')).toBeVisible();
    await page.goto('/Admin/User');
    await expect(page.locator('.arco-table')).toBeVisible();
    await expect(page.locator('.tab-strip')).toBeVisible();

    const tabs = page.locator('.tab-strip .arco-tag');
    const roleTab = tabs.filter({ hasText: '角色' }).first();
    await expect(roleTab).toBeVisible();
    await roleTab.click({ button: 'right' });
    const menu = page.locator('.tab-context-menu');
    await expect(menu).toBeVisible();
    await expect(menu.locator('.tab-context-item')).toHaveText(['刷新当前', '关闭当前', '关闭其它', '关闭全部']);
    await expect(menu.locator('[data-action="close"]')).toBeEnabled();

    // 刷新非激活标签：先切换到目标再重建目标页面并重新请求列表
    const requestPromise = page.waitForRequest(
      (request) => new URL(request.url()).pathname === '/api/Admin/Role' && request.method() === 'GET',
      { timeout: 20_000 },
    );
    await menu.locator('[data-action="refresh"]').click();
    await page.waitForURL('**/Admin/Role');
    await requestPromise;
    await expect(page.locator('.tab-context-menu')).toHaveCount(0);

    // 固定首页：关闭当前置灰，关闭其他/全部可用；Esc 关闭
    const homeTab = tabs.filter({ hasText: '首页' }).first();
    await homeTab.click({ button: 'right' });
    await expect(menu).toBeVisible();
    await expect(menu.locator('[data-action="close"]')).toBeDisabled();
    await expect(menu.locator('[data-action="close-others"]')).toBeEnabled();
    await expect(menu.locator('[data-action="close-all"]')).toBeEnabled();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);

    // 键盘打开同一份菜单
    await roleTab.focus();
    await page.keyboard.press('Shift+F10');
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);

    // 对非激活标签执行关闭其他：保留首页与目标，并切换到目标
    await roleTab.click({ button: 'right' });
    await menu.locator('[data-action="close-others"]').click();
    await page.waitForURL('**/Admin/Role');
    await expect(tabs).toHaveCount(2);
    await expect(tabs.filter({ hasText: '用户' })).toHaveCount(0);

    // 关闭全部：只保留首页并回到首页
    await homeTab.click({ button: 'right' });
    await menu.locator('[data-action="close-all"]').click();
    await page.waitForURL('**/home');
    await expect(page.locator('.tab-strip')).toHaveCount(0);
  });

  test('关闭非激活标签不切换当前页面，关闭当前激活标签回到其他标签', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.arco-table')).toBeVisible();
    await page.goto('/Admin/Role');
    await expect(page.locator('.arco-table')).toBeVisible();
    await page.goto('/Admin/User');
    await expect(page.locator('.arco-table')).toBeVisible();

    const tabs = page.locator('.tab-strip .arco-tag');
    const roleTab = tabs.filter({ hasText: '角色' }).first();
    await roleTab.click({ button: 'right' });
    await page.locator('.tab-context-menu [data-action="close"]').click();
    await expect(page).toHaveURL(/\/Admin\/User$/);
    await expect(tabs.filter({ hasText: '角色' })).toHaveCount(0);

    const userTab = tabs.filter({ hasText: '用户' }).first();
    await userTab.click({ button: 'right' });
    await page.locator('.tab-context-menu [data-action="close"]').click();
    await page.waitForURL('**/home');
    await expect(page.locator('.tab-strip')).toHaveCount(0);
  });
});
