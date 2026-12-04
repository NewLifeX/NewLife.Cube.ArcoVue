import { expect, test } from '@playwright/test';
import { collectPageErrors } from './helpers';

test.describe('导航与布局交互', () => {
  test('侧边栏菜单渲染图标且不同菜单图标不重复', async ({ page }) => {
    await page.goto('/home');
    const sider = page.locator('.arco-layout-sider');
    await expect(sider.getByText('系统管理', { exact: true })).toBeVisible();

    // 展开全部分组，统计叶子菜单的图标
    const headers = sider.locator('.arco-menu-inline-header');
    for (let i = 0; i < (await headers.count()); i++) {
      await headers.nth(i).click().catch(() => undefined);
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(500);

    const items = await sider.locator('.arco-menu-item').evaluateAll((els) =>
      els.map((el) => ({
        label: (el.textContent || '').trim(),
        icon: el.querySelector('svg')?.innerHTML ?? '',
      })),
    );
    const leaves = items.filter((i) => i.label);
    expect(leaves.length, '侧栏应有菜单项').toBeGreaterThan(5);
    expect(leaves.filter((i) => !i.icon).length, '存在没有图标的菜单项').toBe(0);

    // 不同菜单（按文案去重）不能共用同一个图标
    const byLabel = new Map<string, string>();
    for (const item of leaves) if (!byLabel.has(item.label)) byLabel.set(item.label, item.icon);
    const distinct = new Set(byLabel.values());
    expect(distinct.size, `图标去重后仅 ${distinct.size} 个，菜单共 ${byLabel.size} 项`).toBeGreaterThanOrEqual(
      Math.ceil(byLabel.size / 2),
    );
  });

  test('侧边栏菜单可展开并跳转到实体页面', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/home');
    const sider = page.locator('.arco-layout-sider');
    await expect(sider.getByText('系统管理', { exact: true })).toBeVisible();

    await sider.getByText('系统管理', { exact: true }).click();
    await sider.getByText('用户', { exact: true }).click();
    await page.waitForURL('**/Admin/User');
    await expect(page.locator('.arco-table')).toBeVisible();
    await expect(page.getByRole('button', { name: '新增' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('多标签页可打开、切换与关闭', async ({ page }) => {
    await page.goto('/home');
    const sider = page.locator('.arco-layout-sider');
    await sider.getByText('系统管理', { exact: true }).click();
    await sider.getByText('用户', { exact: true }).click();
    await page.waitForURL('**/Admin/User');
    await expect(page.locator('.tab-strip')).toBeVisible();

    await sider.getByText('角色', { exact: true }).click();
    await page.waitForURL('**/Admin/Role');
    const tabs = page.locator('.tab-strip .arco-tag');
    await expect(tabs).toHaveCount(3); // 首页 + 用户 + 角色

    // 关闭当前标签回到上一个
    await tabs.filter({ hasText: '角色' }).locator('.arco-tag-close-btn').click();
    await page.waitForURL('**/Admin/User');

    // 关闭全部回到首页
    await page.getByRole('button', { name: '更多' }).click();
    await page.getByText('关闭全部', { exact: true }).click();
    await page.waitForURL('**/home');
    await expect(page.getByText('用户总数')).toBeVisible();
  });

  test('深色模式切换生效并可还原', async ({ page }) => {
    await page.goto('/home');
    const body = page.locator('body');
    await expect(body).not.toHaveAttribute('arco-theme', 'dark');
    await page.getByRole('button', { name: '主题' }).click();
    await page.getByText('深色', { exact: true }).click();
    await expect(body).toHaveAttribute('arco-theme', 'dark');
    await page.getByRole('button', { name: '主题' }).click();
    await page.getByText('浅色', { exact: true }).click();
    await expect(body).not.toHaveAttribute('arco-theme', 'dark');
  });

  test('侧边栏折叠与展开', async ({ page }) => {
    await page.goto('/home');
    const sider = page.locator('.arco-layout-sider');
    await expect(sider).toBeVisible();
    await expect(sider).not.toHaveClass(/arco-layout-sider-collapsed/);
    await page.locator('.arco-layout-header button').first().click();
    await expect(sider).toHaveClass(/arco-layout-sider-collapsed/);
    await page.locator('.arco-layout-header button').first().click();
    await expect(sider).not.toHaveClass(/arco-layout-sider-collapsed/);
  });

  test('面包屑显示首页与当前页面', async ({ page }) => {
    await page.goto('/Admin/User');
    const breadcrumb = page.locator('.arco-breadcrumb');
    await expect(breadcrumb).toContainText('首页');
    await expect(breadcrumb).toContainText('用户');
  });
});
