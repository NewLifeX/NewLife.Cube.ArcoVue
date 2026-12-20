import { expect, test } from '@playwright/test';
import { collectPageErrors } from './helpers';

test.describe('列表与布局增强功能', () => {
  test('菜单搜索：按关键字过滤并跳转菜单', async ({ page }) => {
    await page.goto('/home');
    const sider = page.locator('.arco-layout-sider');
    await expect(sider.getByText('系统管理', { exact: true })).toBeVisible();

    const search = page.getByPlaceholder('搜索菜单').first();
    await search.click();
    await search.fill('用户');
    const panel = page.locator('.menu-search-panel');
    await expect(panel).toBeVisible();
    const target = panel.locator('.panel-item').filter({ hasText: '/Admin/User' }).first();
    await expect(target).toBeVisible();
    await target.click();
    await page.waitForURL('**/Admin/User');
    await expect(page.locator('.arco-table')).toBeVisible();
  });

  test('列设置：隐藏列、恢复默认并持久化', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/Admin/User');
    const headers = page.locator('.arco-table-th');
    await expect(headers.filter({ hasText: '名称' })).toBeVisible();

    await page.getByRole('button', { name: '列设置' }).click();
    const panel = page.locator('.column-setting');
    await expect(panel).toBeVisible();
    await panel.locator('.arco-checkbox').filter({ hasText: '名称' }).click();
    await expect(headers.filter({ hasText: /^名称$/ })).toHaveCount(0);

    await panel.getByText('恢复默认', { exact: true }).click();
    await expect(headers.filter({ hasText: /^名称$/ })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('树形表格：菜单实体可展开子节点', async ({ page }) => {
    await page.goto('/Admin/Menu');
    const rows = page.locator('.arco-table-element tbody tr');
    await expect(rows.first()).toBeVisible();
    const before = await rows.count();
    expect(before).toBeGreaterThan(0);
    // 树形页面数据一次加载完，不显示分页
    await expect(page.locator('.arco-pagination')).toHaveCount(0);

    const expander = page.locator('.arco-table-expand-btn').first();
    await expect(expander).toBeVisible();
    await expander.click();
    await expect.poll(async () => rows.count()).toBeGreaterThan(before);
  });

  test('高级操作：备份数据弹出确认框并取消', async ({ page }) => {
    await page.goto('/Admin/User');
    await page.getByRole('button', { name: '高级' }).click();
    await page.getByText('备份数据', { exact: true }).click();
    const dialog = page.locator('.arco-modal:visible').last();
    await expect(dialog).toContainText('确认执行「备份数据」？');
    await dialog.getByRole('button', { name: '取消' }).click();
    await expect(dialog).toBeHidden();
  });

  test('标签页：刷新后保持已打开标签', async ({ page }) => {
    await page.goto('/home');
    const sider = page.locator('.arco-layout-sider');
    await sider.getByText('系统管理', { exact: true }).click();
    await sider.getByText('用户', { exact: true }).click();
    await page.waitForURL('**/Admin/User');
    await expect(page.locator('.tab-strip')).toContainText('用户');

    await page.reload();
    await expect(page.locator('.tab-strip')).toContainText('用户');
    await expect(page.locator('.arco-table')).toBeVisible();
  });

  test('导出：下拉格式触发导出请求', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.arco-table')).toBeVisible();
    const popupOrDownload = Promise.race([
      page.waitForEvent('popup', { timeout: 10_000 }),
      page.waitForEvent('download', { timeout: 10_000 }),
    ]).catch(() => null);
    await page.getByRole('button', { name: '高级' }).click();
    await expect(page.getByText('导出 Excel', { exact: true })).toBeVisible();
    await page.getByText('导出 Excel', { exact: true }).click();
    const opened = await popupOrDownload;
    expect(opened, '导出应打开新窗口或触发下载').toBeTruthy();
    if (opened && 'url' in opened) {
      // 前端通过接口取文件后以 blob 打开，或直接请求后端导出地址
      expect(opened.url()).toMatch(/^(blob:|\/|https?:\/\/.*\/export)/);
    }
    if (opened && typeof (opened as { close?: () => Promise<void> }).close === 'function') {
      await (opened as { close: () => Promise<void> }).close();
    }
  });

  test('导入：点击导入打开文件选择', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.arco-table')).toBeVisible();
    await page.getByRole('button', { name: '高级' }).click();
    const chooser = page.waitForEvent('filechooser');
    await page.locator('.arco-dropdown-option:visible').filter({ hasText: /^导入$/ }).click();
    expect(await chooser).toBeTruthy();
  });

  test('语言切换：下拉列出可选语言', async ({ page }) => {
    await page.goto('/home');
    await page.locator('.language-switch').click();
    await expect(page.getByText('跟随系统', { exact: true })).toBeVisible();
    await expect(page.getByText('English', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
  });
});
