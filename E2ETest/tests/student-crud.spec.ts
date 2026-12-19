import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  apiDelete,
  apiDetail,
  apiList,
  createUser,
  expectMessage,
  openAddModal,
  resetSearch,
  selectModalOption,
  submitModal,
  tableRows,
  uniqueName,
  visibleModal,
} from './helpers';

let ctx: APIRequestContext;
const createdUserIds: number[] = [];

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
});

test.afterAll(async () => {
  for (const id of createdUserIds) await apiDelete(ctx, `/api/Admin/User/${id}`);
  await ctx.dispose();
});

/**
 * 薄宿主已移除 /School/Student 演示区域，改用真实实体 /Admin/User 覆盖等价能力：
 * 外键下拉（角色/部门）、枚举（性别）、数值（年龄）、搜索空态、图表切换、分页、批量删除与删除落库校验。
 * 用户列表的名称列按后端 valueField 展示昵称，因此行定位统一使用唯一昵称。
 */
test.describe('系统用户完整操作', () => {
  test('列表加载：表头与操作列正确', async ({ page }) => {
    await page.goto('/Admin/User');
    const headers = page.locator('.arco-table-th');
    await expect(headers.filter({ hasText: '编号' })).toBeVisible();
    await expect(headers.filter({ hasText: /^名称$/ })).toBeVisible();
    await expect(headers.filter({ hasText: '昵称' })).toBeVisible();
    await expect(headers.filter({ hasText: '性别' })).toBeVisible();
    await expect(headers.filter({ hasText: /^角色$/ })).toBeVisible();
    await expect(headers.filter({ hasText: '启用' })).toBeVisible();
    await expect(headers.filter({ hasText: /^操作$/ })).toBeVisible();
  });

  test('新增：界面提交后落库并可搜索到', async ({ page }) => {
    const name = uniqueName('e2e_stu');
    const displayName = uniqueName('E2E学生新增');

    await page.goto('/Admin/User');
    const modal = await openAddModal(page);
    await modal.getByPlaceholder('请输入名称').fill(name);
    await modal.getByPlaceholder('请输入密码').fill('e2e12345');
    await modal.getByPlaceholder('请输入昵称').fill(displayName);
    await selectModalOption(page, '请选择性别', '男');
    await selectModalOption(page, '请选择角色', '普通用户');
    await modal.getByPlaceholder('请输入年龄').fill('20');
    await modal.getByPlaceholder('请输入邮件').fill('e2e@example.com');
    await modal.getByPlaceholder('请输入手机').fill('13800138000');
    await submitModal(page);
    await expectMessage(page, '新增成功');

    await expect(tableRows(page).filter({ hasText: displayName })).toHaveCount(1);

    // 后端落库校验（列表接口只返回列表字段，年龄等扩展字段走详情）
    const list = await apiList(ctx, '/api/Admin/User', { q: name });
    expect(list.page.totalCount).toBe(1);
    const row = list.data[0];
    createdUserIds.push(row.id);
    const detail = await apiDetail(ctx, `/api/Admin/User/${row.id}`);
    expect(detail.name).toBe(name);
    expect(detail.displayName).toBe(displayName);
    expect(detail.sex).toBe(1);
    expect(detail.age).toBe(20);
    expect(detail.roleId).toBe(3);
    expect(detail.mobile).toBe('13800138000');
  });

  test('表单校验：必填为空时拦截提交', async ({ page }) => {
    await page.goto('/Admin/User');
    await openAddModal(page);
    await submitModal(page);
    const alert = visibleModal(page).locator('.arco-alert');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('名称不能为空');
    await expect(alert).toContainText('性别不能为空');
    // 弹窗未关闭，取消后回到列表
    await visibleModal(page).locator('.arco-modal-footer .arco-btn-secondary').click();
    await expect(page.locator('.arco-modal:visible')).toHaveCount(0);
  });

  test('筛选与重置：按启用状态过滤，重置恢复', async ({ page }) => {
    const name = uniqueName('e2e_stu_search');
    const displayName = uniqueName('E2E学生搜索');
    const row = await createUser(ctx, name, displayName);
    createdUserIds.push(row.id);

    await page.goto('/Admin/User');
    await expect(page.locator('.arco-table')).toBeVisible();

    // 新元数据不再下发关键字搜索；改用“启用=否”筛选并核对请求参数
    const enableItem = page.locator('.search-bar .arco-form-item').filter({ hasText: /^启用/ }).first();
    await enableItem.getByText('否', { exact: true }).click();
    const requestPromise = page.waitForRequest(
      (request) => request.url().includes('/api/Admin/User?') && /[?&]enable=/i.test(request.url()),
    );
    await page.getByRole('button', { name: '搜索' }).click();
    const url = new URL((await requestPromise).url());
    expect([...url.searchParams.entries()].find(([key]) => key.toLowerCase() === 'enable')?.[1]?.toLowerCase()).toBe('false');
    // 新建用户是启用状态，不在停用筛选结果中
    await expect(tableRows(page).filter({ hasText: displayName })).toHaveCount(0);

    await resetSearch(page);
    await expect(tableRows(page).filter({ hasText: displayName })).toHaveCount(1);
  });

  test('编辑：修改昵称后落库更新', async ({ page }) => {
    const name = uniqueName('e2e_stu_edit');
    const displayName = uniqueName('E2E学生编辑');
    const newDisplayName = uniqueName('E2E学生已编辑');
    const row = await createUser(ctx, name, displayName);
    createdUserIds.push(row.id);

    await page.goto('/Admin/User');
    const dataRow = tableRows(page).filter({ hasText: displayName }).first();
    await dataRow.getByRole('button', { name: '编辑' }).click();
    await expect(page.locator('.arco-modal-title').filter({ hasText: '编辑' })).toBeVisible();
    await visibleModal(page).getByPlaceholder('请输入昵称').fill(newDisplayName);
    await submitModal(page);
    await expectMessage(page, '编辑成功');

    await expect(tableRows(page).filter({ hasText: newDisplayName })).toHaveCount(1);
    const detail = await apiDetail(ctx, `/api/Admin/User/${row.id}`);
    expect(detail.displayName).toBe(newDisplayName);
  });

  test('详情：弹窗展示字段值', async ({ page }) => {
    const name = uniqueName('e2e_stu_detail');
    const displayName = uniqueName('E2E学生详情');
    const row = await createUser(ctx, name, displayName);
    createdUserIds.push(row.id);

    await page.goto('/Admin/User');
    await tableRows(page).filter({ hasText: displayName }).first().getByRole('button', { name: '详情' }).click();
    const modal = page.locator('.arco-modal').filter({ has: page.locator('.arco-modal-title', { hasText: '详情' }) });
    await expect(modal).toBeVisible();
    await expect(modal).toContainText(displayName);
    await expect(modal).toContainText('男');
    await modal.locator('.arco-modal-close-btn').click();
    await expect(modal).toBeHidden();
  });

  test('图表切换：图表与表格视图可来回切换', async ({ page }) => {
    await page.goto('/Admin/User');
    await page.getByRole('button', { name: '图表' }).click();
    await page.getByRole('button', { name: '表格' }).click();
    await expect(page.locator('.arco-table')).toBeVisible();
  });

  test('分页：数据超过一页时可翻页', async ({ page }) => {
    for (let i = 0; i < 21; i++) {
      const row = await createUser(ctx, uniqueName(`e2e_pag${i}`), uniqueName(`E2E分页${i}`));
      createdUserIds.push(row.id);
    }
    await page.goto('/Admin/User');
    await expect(page.locator('.arco-pagination')).toBeVisible();
    const totalText = await page.locator('.arco-pagination-total').textContent();
    expect(totalText).toBeTruthy();

    await page.locator('.arco-pagination-item-next').click();
    await expect(page.locator('.arco-pagination-item-active')).toHaveText('2');
    expect(await tableRows(page).count()).toBeGreaterThan(0);
  });

  test('批量删除：勾选多条后删除', async ({ page }) => {
    const a = await createUser(ctx, uniqueName('e2e_batchA'), uniqueName('E2E批量用户A'));
    const b = await createUser(ctx, uniqueName('e2e_batchB'), uniqueName('E2E批量用户B'));
    createdUserIds.push(a.id, b.id);

    await page.goto('/Admin/User');
    const rows = tableRows(page).filter({ hasText: 'E2E批量用户' });
    await expect(rows).toHaveCount(2);
    for (const row of await rows.all()) {
      await row.locator('.arco-checkbox').click();
    }
    await page.getByRole('button', { name: '批量删除' }).first().click();
    await visibleModal(page).locator('.arco-modal-footer .arco-btn-primary').click();
    await expectMessage(page, '批量删除成功');
    await expect(tableRows(page).filter({ hasText: 'E2E批量用户' })).toHaveCount(0);
  });

  test('删除：确认后记录消失', async ({ page }) => {
    const name = uniqueName('e2e_stu_del');
    const displayName = uniqueName('E2E学生删除');
    const row = await createUser(ctx, name, displayName);
    createdUserIds.push(row.id);

    await page.goto('/Admin/User');
    await tableRows(page).filter({ hasText: displayName }).first().getByRole('button', { name: '删除' }).click();
    await page.locator('.arco-popconfirm .arco-btn-primary').click();
    await expectMessage(page, '删除成功');
    await expect(tableRows(page).filter({ hasText: displayName })).toHaveCount(0);

    const list = await apiList(ctx, '/api/Admin/User', { q: name });
    expect(list.page.totalCount).toBe(0);
  });
});
