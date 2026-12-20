import { expect, test } from '@playwright/test';
import { collectPageErrors } from './helpers';

test.describe('列表限时分享', () => {
  test('生成只读分享链接、匿名打开与撤销后失效', async ({ page, browser }) => {
    const errors = collectPageErrors(page);
    await page.goto('/Admin/Parameter');
    await expect(page.locator('.arco-table-element tbody tr').first()).toBeVisible({ timeout: 30_000 });

    await page.getByRole('button', { name: '高级' }).click();
    await page
      .locator('.arco-dropdown:visible .arco-dropdown-option')
      .filter({ hasText: '分享当前查询' })
      .click();
    const modal = page.locator('.arco-modal:visible').filter({ hasText: '分享当前查询' });
    await expect(modal).toBeVisible();
    const input = modal.locator('input').first();
    await expect(input).toHaveValue(/\/Admin\/Parameter\?.*token=/, { timeout: 20_000 });
    const url = await input.inputValue();
    const parsed = new URL(url);
    expect(parsed.origin).toBe(new URL(page.url()).origin);
    expect(parsed.pathname).toBe('/Admin/Parameter');
    expect(parsed.searchParams.get('token')).toBeTruthy();
    expect(parsed.searchParams.has('access_token')).toBe(false);
    expect(parsed.searchParams.has('refresh_token')).toBe(false);
    expect(modal.getByText(/链接有效期至：/)).toBeVisible();

    // 匿名接收者：只读，无新增、无搜索区；列表数据由 X-Share 请求头取回
    const anon = await browser.newContext({
      locale: 'zh-CN',
      storageState: { cookies: [], origins: [] },
    });
    const receiver = await anon.newPage();
    try {
      await receiver.goto(url);
      await expect(receiver.locator('.share-shell')).toBeVisible({ timeout: 20_000 });
      await expect(receiver.locator('.share-shell').getByText('只读分享', { exact: true })).toBeVisible();
      await expect(receiver.locator('.arco-table-element tbody tr').first()).toBeVisible({ timeout: 30_000 });
      await expect(receiver.getByRole('button', { name: '新增', exact: true })).toHaveCount(0);
      await expect(receiver.locator('.search-bar')).toHaveCount(0);
    } finally {
      await anon.close();
    }

    // 撤销后同一链接再次打开应显示不可用说明，不能继续读取数据
    await modal.getByRole('button', { name: '撤销分享' }).click();
    await expect(modal).toBeHidden({ timeout: 15_000 });

    const revoked = await browser.newContext({
      locale: 'zh-CN',
      storageState: { cookies: [], origins: [] },
    });
    const after = await revoked.newPage();
    try {
      await after.goto(url);
      await expect(after.getByText('页面暂不支持')).toBeVisible({ timeout: 20_000 });
      await expect(after.locator('.share-shell')).toBeVisible();
      await expect(after.locator('.arco-table-element tbody tr')).toHaveCount(0);
    } finally {
      await revoked.close();
    }
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
