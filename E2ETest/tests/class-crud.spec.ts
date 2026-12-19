import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  apiDelete,
  apiList,
  createCronJob,
  expectMessage,
  openAddModal,
  submitModal,
  tableRows,
  uniqueName,
  visibleModal,
} from './helpers';

let ctx: APIRequestContext;
const createdJobIds: number[] = [];

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
});

test.afterAll(async () => {
  for (const id of createdJobIds) await apiDelete(ctx, `/api/Cube/CronJob/${id}`);
  await ctx.dispose();
});

/**
 * 薄宿主已移除 /School/Class 演示区域，改用真实实体 /Cube/CronJob 覆盖等价能力：
 * 自定义列（作业日志/日志/马上执行三个动态列）+ 操作列 + 完整 CRUD + 批量删除。
 * 关键字搜索走 CronJob.Search 的 q 参数（匹配显示名），因此用例用唯一显示名定位数据。
 */
test.describe('定时作业实体完整操作', () => {
  test('列表加载：自定义列与操作列存在', async ({ page }) => {
    const job = await createCronJob(ctx, uniqueName('E2E列作业'), uniqueName('E2E列显示'));
    createdJobIds.push(job.id);

    await page.goto('/Cube/CronJob');
    const headers = page.locator('.arco-table-th');
    await expect(headers.filter({ hasText: '编号' })).toBeVisible();
    await expect(headers.filter({ hasText: '名称' })).toBeVisible();
    await expect(headers.filter({ hasText: 'Cron表达式' })).toBeVisible();
    await expect(headers.filter({ hasText: '马上执行' })).toBeVisible();
    await expect(headers.filter({ hasText: /^操作$/ })).toBeVisible();

    // CronJobController 动态追加的三列均渲染为链接
    const table = page.locator('.arco-table-element');
    await expect(table.locator('tbody .cell-link[href*="/Admin/Log?category=CronJob"]').first()).toBeVisible();
    await expect(table.locator('tbody .cell-link[href*="/Admin/Log?category=JobService"]').first()).toBeVisible();
    await expect(table.locator(`tbody .cell-link[href*="/Cube/CronJob/ExecuteNow?id=${job.id}"]`)).toBeVisible();
  });

  test('新增、搜索、编辑、详情与删除全流程', async ({ page }) => {
    const name = uniqueName('E2E作业');
    const displayName = uniqueName('E2E作业显示');
    const newDisplayName = uniqueName('E2E作业已编辑');

    await page.goto('/Cube/CronJob');
    const modal = await openAddModal(page);
    await modal.getByPlaceholder('请输入名称').fill(name);
    await modal.getByPlaceholder('请输入显示名').fill(displayName);
    // CronEditor 已是“模板 + 六段 + 原始表达式”控件，不再有单一占位符输入框
    await modal.locator('.cron-raw input').fill('0 0 3 * * ?');
    await modal.getByPlaceholder('请输入内容').fill('E2E 作业备注');
    await submitModal(page);
    await expectMessage(page, '新增成功');

    // 新元数据不再下发关键字搜索；新建记录按 Id 倒序出现在第一页
    const row = tableRows(page).filter({ hasText: displayName }).first();
    await expect(row).toBeVisible();
    const list = await apiList(ctx, '/api/Cube/CronJob', { q: displayName });
    expect(list.page.totalCount).toBe(1);
    const entity = list.data[0];
    createdJobIds.push(entity.id);
    expect(entity.name).toBe(name);
    expect(entity.cron).toBe('0 0 3 * * ?');

    // 编辑
    await row.getByRole('button', { name: '编辑' }).click();
    await expect(page.locator('.arco-modal-title').filter({ hasText: '编辑' })).toBeVisible();
    await visibleModal(page).getByPlaceholder('请输入显示名').fill(newDisplayName);
    await submitModal(page);
    await expectMessage(page, '编辑成功');
    await expect(tableRows(page).filter({ hasText: newDisplayName })).toHaveCount(1);

    // 详情
    await tableRows(page).filter({ hasText: newDisplayName }).first().getByRole('button', { name: '详情' }).click();
    const detail = page.locator('.arco-modal').filter({ has: page.locator('.arco-modal-title', { hasText: '详情' }) });
    await expect(detail).toBeVisible();
    await expect(detail).toContainText(newDisplayName);
    await expect(detail).toContainText('0 0 3 * * ?');
    await detail.locator('.arco-modal-close-btn').click();

    // 删除
    await tableRows(page).filter({ hasText: newDisplayName }).first().getByRole('button', { name: '删除' }).click();
    await page.locator('.arco-popconfirm .arco-btn-primary').click();
    await expectMessage(page, '删除成功');
    await expect(tableRows(page).filter({ hasText: newDisplayName })).toHaveCount(0);
  });

  test('批量删除：勾选后删除', async ({ page }) => {
    const aDisplay = uniqueName('E2E作业批A');
    const bDisplay = uniqueName('E2E作业批B');
    const a = await createCronJob(ctx, uniqueName('E2E批作业A'), aDisplay);
    const b = await createCronJob(ctx, uniqueName('E2E批作业B'), bDisplay);
    createdJobIds.push(a.id, b.id);

    await page.goto('/Cube/CronJob');
    // 用本轮唯一显示名定位，避免历史运行遗留的“E2E作业批”数据干扰计数
    const rowA = tableRows(page).filter({ hasText: aDisplay });
    const rowB = tableRows(page).filter({ hasText: bDisplay });
    await expect(rowA).toHaveCount(1);
    await expect(rowB).toHaveCount(1);
    await rowA.locator('.arco-checkbox').click();
    await rowB.locator('.arco-checkbox').click();
    await page.getByRole('button', { name: '批量删除' }).first().click();
    await visibleModal(page).locator('.arco-modal-footer .arco-btn-primary').click();
    await expectMessage(page, '批量删除成功');
    await expect(tableRows(page).filter({ hasText: aDisplay })).toHaveCount(0);
    await expect(tableRows(page).filter({ hasText: bDisplay })).toHaveCount(0);
  });
});
