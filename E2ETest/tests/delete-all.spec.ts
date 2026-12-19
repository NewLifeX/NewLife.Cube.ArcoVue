import { expect, test, type APIRequestContext } from '@playwright/test';
import { apiCreate, apiDelete, apiList } from './helpers';

const prefix = `e2e6-${Date.now()}`;
let ctx: APIRequestContext;
const createdIds: Array<string | number> = [];

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
  for (const suffix of ['a', 'b']) {
    const item = await apiCreate(ctx, '/api/Admin/Parameter', {
      Name: `${prefix}-${suffix}`,
      Category: prefix,
      Value: 'delete-all',
      Kind: 0,
      Ex1: 0,
      Ex2: 0,
      Ex3: 0,
      Enable: true,
    });
    createdIds.push(item.id);
  }
});

test.afterAll(async () => {
  for (const id of createdIds) await apiDelete(ctx, `/api/Admin/Parameter/${id}`);
  await ctx.dispose();
});

test.describe('按查询条件删除全部', () => {
  test('无条件时禁用，带条件时展示确认文案并校验确认词', async ({ page }) => {
    await page.goto('/Admin/Parameter');
    await expect(page.locator('.arco-table')).toBeVisible();

    const deleteAll = page.getByRole('button', { name: '删除全部' });
    await expect(deleteAll).toBeDisabled();

    // 新元数据不再下发关键字搜索：用唯一的类别条件筛选两条测试参数
    await page.getByPlaceholder('请输入类别').fill(prefix);
    await page.getByRole('button', { name: '搜索' }).click();
    await expect(page.locator('.arco-table-element tbody tr')).toHaveCount(2);
    await expect(deleteAll).toBeEnabled();

    await deleteAll.click();
    const modal = page.locator('.arco-modal:visible').filter({ hasText: '删除全部匹配记录' });
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('将删除满足当前查询条件的全部记录，且不可恢复。请输入「删除全部」确认。');
    await expect(modal).toContainText(`当前条件：类别=${prefix}`);
    await expect(modal).toContainText('影响行数：2');

    const confirm = modal.getByRole('button', { name: '删除全部' });
    await confirm.click();
    await expect(page.locator('.arco-message').filter({ hasText: '请输入「删除全部」确认' })).toBeVisible();
    await expect(modal).toBeVisible();
    await modal.locator('input').fill('删除全部');
    await modal.getByRole('button', { name: '取消' }).click();
    await expect(modal).toBeHidden();
    await expect(page.locator('.arco-table-element tbody tr')).toHaveCount(2);
  });

  test('后端拒绝无条件删除全部', async () => {
    const res = await ctx.delete('/api/Admin/Parameter');
    const json = await res.json();
    expect(res.ok()).toBeTruthy();
    expect(json.code).not.toBe(0);
    expect(String(json.message)).toContain('未指定删除条件');
    const list = await apiList(ctx, '/api/Admin/Parameter', { q: prefix });
    expect(list.data).toHaveLength(2);
  });
});
