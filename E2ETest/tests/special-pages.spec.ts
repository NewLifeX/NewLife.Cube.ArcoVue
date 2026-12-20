import { expect, test } from '@playwright/test';
import { collectPageErrors } from './helpers';

/**
 * H-07：无 `/meta` 的接口型控制器显示说明页，不白屏/404。
 * H-05/H-06：文件、数据库、值集、通知发送、工作台部件已由皮肤实现，直接验证专用页。
 */
const unsupportedPages = [{ path: '/Demo/Unsupported', name: '未匹配元数据的普通控制器' }];

test.describe('专用页优雅降级', () => {
  test('组件库内置文案跟随界面语言（J-01）', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cube.arco.lang', 'en-US'));
    await page.goto('/Admin/Lov');
    await expect(page.getByRole('heading', { name: 'Value sets', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ok', exact: true })).toBeVisible();
  });

  for (const item of unsupportedPages) {
    test(`${item.name} ${item.path} 显示不支持提示`, async ({ page }) => {
      const errors = collectPageErrors(page);
      await page.goto(item.path);
      await expect(page.getByText('页面暂不支持')).toBeVisible();
      await expect(page.locator('.arco-table')).toHaveCount(0);
      expect(errors, errors.join('\n')).toEqual([]);
    });
  }

  test('文件管理 /Admin/File 打开专用页（H-05）', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/Admin/File');
    await expect(page.getByText('文件管理', { exact: true })).toBeVisible();
    await expect(page.getByText('页面暂不支持')).toHaveCount(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('数据库管理 /Admin/Db 渲染数据库概览与备份入口（H-06）', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/Admin/Db');
    await expect(page.getByRole('heading', { name: '数据库', exact: true })).toBeVisible();
    const firstRow = page.locator('.arco-table-element tbody tr').first();
    await expect(firstRow).toBeVisible({ timeout: 20_000 });
    await expect(firstRow.getByRole('button', { name: '备份数据', exact: true })).toBeVisible();
    await expect(firstRow.getByRole('button', { name: '压缩', exact: true })).toBeVisible();
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('值集管理 /Admin/Lov 渲染值集列表（H-06）', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/Admin/Lov');
    await expect(page.getByRole('heading', { name: '值集', exact: true })).toBeVisible();
    await expect(page.locator('.arco-table')).toBeVisible();
    await expect(page.getByText('页面暂不支持')).toHaveCount(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('工作台部件 /Cube/Widget 打开专用页（H-06）', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/Cube/Widget');
    await expect(page.getByRole('heading', { name: '工作台部件', exact: true })).toBeVisible();
    await expect(page.getByText('页面暂不支持')).toHaveCount(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('发送通知 /Admin/NotificationSend 打开专用页（H-06）', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/Admin/NotificationSend');
    await expect(page.getByRole('heading', { name: '通知发送', exact: true })).toBeVisible();
    await expect(page.getByText('页面暂不支持')).toHaveCount(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('菜单首页 /Admin/Index 跳转到工作台', async ({ page }) => {
    await page.goto('/Admin/Index');
    await page.waitForURL('**/home');
    await expect(page.getByText('用户总数')).toBeVisible();
  });
});
