import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  apiDelete,
  apiDetail,
  apiList,
  expectMessage,
  openAddModal,
  selectModalOption,
  submitModal,
  tableRows,
  uniqueName,
  visibleModal,
} from './helpers';

let ctx: APIRequestContext;
const createdIds: number[] = [];

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
});

test.afterAll(async () => {
  for (const id of createdIds) await apiDelete(ctx, `/api/Admin/Parameter/${id}`);
  await ctx.dispose();
});

/**
 * 薄宿主已移除 /Test/TestField 演示区域，改用真实实体的真实字段覆盖控件类型：
 * - 文本 / 长文本 / 数字（Int32/Decimal/Double）/ 枚举下拉 / 开关：/Admin/Parameter
 * - 密码 / 邮箱 / 手机 / 图片地址 / 日期 / 地区级联 / 映射下拉 / 多选下拉 / HTML 富文本：/Admin/User
 * - Markdown / 网址 / 日期时间 / 时长：/Cube/CronJob、/Admin/Menu、/Admin/AccessRule
 * 当前宿主没有挂载使用 JSON、颜色、图标、附件上传、值集表格（Lov Table）等 ItemType 的实体，
 * 这些控件类型在本仓库 E2E 中不覆盖（不在测试里写空断言）。
 */
test.describe('真实实体字段控件覆盖', () => {
  test('列表加载：字段列与操作列完整', async ({ page }) => {
    await page.goto('/Admin/Parameter');
    const headers = page.locator('.arco-table-th');
    for (const name of ['编号', '用户', '类别', '名称', '数值', '种类', '启用', '更新者', '更新时间', '备注']) {
      await expect(headers.filter({ hasText: name }).first()).toBeVisible();
    }
    await expect(headers.filter({ hasText: /^操作$/ })).toBeVisible();
  });

  test('新增表单：文本/长文本/数字/枚举/开关控件', async ({ page }) => {
    await page.goto('/Admin/Parameter');
    const modal = await openAddModal(page);
    await expect(modal.getByPlaceholder('请输入名称')).toBeVisible();
    await expect(modal.getByPlaceholder('请输入数值')).toBeVisible();
    await expect(modal.getByPlaceholder('请输入长数值')).toBeVisible();
    await expect(modal.getByPlaceholder('请输入备注')).toBeVisible();
    for (const label of ['扩展1', '扩展2', '扩展3']) {
      await expect(modal.getByPlaceholder(`请输入${label}`)).toBeVisible();
    }
    await expect(modal.getByPlaceholder('请选择种类')).toBeVisible();
    await expect(modal.getByPlaceholder('请选择用户')).toBeVisible();
    // 长数值与备注（长度 500）都渲染为多行文本框
    await expect(modal.locator('textarea')).toHaveCount(2);
    await expect(modal.locator('.arco-switch')).toHaveCount(1);
    await expect(modal.locator('.arco-input-number')).toHaveCount(4);
    for (const label of ['名称', '类别', '数值', '长数值', '种类', '启用', '扩展1', '扩展2', '扩展3']) {
      await expect(modal.getByText(label, { exact: true }).first()).toBeVisible();
    }
    await modal.locator('.arco-modal-footer .arco-btn-secondary').click();
  });

  test('新增表单：密码/邮箱/手机/图片/日期/地区/映射与多选控件', async ({ page }) => {
    await page.goto('/Admin/User');
    const modal = await openAddModal(page);
    await expect(modal.locator('input[type=password]')).toHaveCount(1);
    await expect(modal.locator('input[type=email]')).toHaveCount(1);
    await expect(modal.locator('input[type=tel]')).toHaveCount(1);
    await expect(modal.getByPlaceholder('图片地址')).toBeVisible();
    await expect(modal.getByRole('button', { name: '上传' }).first()).toBeVisible();
    await expect(modal.getByPlaceholder('请选择生日')).toBeVisible();
    await expect(modal.locator('.field-area')).toBeVisible();
    // 角色＝映射下拉（RoleId），角色组＝多选下拉
    await expect(modal.getByPlaceholder('请选择角色', { exact: true })).toBeVisible();
    await expect(modal.getByPlaceholder('请选择角色组', { exact: true })).toBeVisible();
    // 备注为 ItemType=html，渲染 HTML/预览 双页签
    await expect(modal.locator('.rich-text-field .arco-tabs-tab-title').filter({ hasText: 'HTML' })).toBeVisible();
    await expect(modal.getByPlaceholder('请输入年龄')).toBeVisible();
    await expect(modal.locator('.arco-switch').first()).toBeVisible();
    await modal.locator('.arco-modal-footer .arco-btn-secondary').click();
  });

  test('新增表单：Markdown/网址/日期时间/时长控件', async ({ page }) => {
    // 定时作业：内容为 ItemType=markdown，渲染 Markdown/预览 双页签
    await page.goto('/Cube/CronJob');
    let modal = await openAddModal(page);
    await expect(modal.locator('.rich-text-field .arco-tabs-tab-title').filter({ hasText: 'Markdown' })).toBeVisible();
    await expect(modal.getByPlaceholder('请输入内容')).toBeVisible();
    await modal.locator('.arco-modal-footer .arco-btn-secondary').click();

    // 菜单：链接为 ItemType=url，备注为 Markdown
    await page.goto('/Admin/Menu');
    modal = await openAddModal(page);
    await expect(modal.locator('input[type=url]')).toHaveCount(1);
    await expect(modal.getByPlaceholder('请输入链接')).toBeVisible();
    await expect(modal.locator('.rich-text-field .arco-tabs-tab-title').filter({ hasText: 'Markdown' })).toBeVisible();
    await modal.locator('.arco-modal-footer .arco-btn-secondary').click();

    // 访问规则：解封时间为 DateTime 选择器，限流时间为 TimeSpan（时/分/秒三格）
    await page.goto('/Admin/AccessRule');
    modal = await openAddModal(page);
    await expect(modal.getByPlaceholder('请选择过期时间')).toBeVisible();
    const span = modal.locator('.field-timespan');
    await expect(span).toBeVisible();
    await expect(span.locator('input')).toHaveCount(3);
    await expect(span.getByPlaceholder('时')).toBeVisible();
    await expect(span.getByPlaceholder('分')).toBeVisible();
    await expect(span.getByPlaceholder('秒')).toBeVisible();
    await modal.locator('.arco-modal-footer .arco-btn-secondary').click();
  });

  test('表单校验：必填为空时拦截', async ({ page }) => {
    await page.goto('/Admin/Parameter');
    await openAddModal(page);
    await submitModal(page);
    const alert = visibleModal(page).locator('.arco-alert');
    await expect(alert).toBeVisible();
    for (const message of ['名称不能为空', '种类不能为空', '扩展1不能为空', '扩展2不能为空', '扩展3不能为空']) {
      await expect(alert).toContainText(message);
    }
    await visibleModal(page).locator('.arco-modal-footer .arco-btn-secondary').click();
  });

  test('新增、搜索、编辑、详情、删除全流程（类型化字段落库）', async ({ page }) => {
    const name = uniqueName('E2E参数');
    const value = uniqueName('E2E参数值');
    const newValue = uniqueName('E2E参数值改');
    const longValue = '这是一段用于 E2E 测试的长文本内容';

    await page.goto('/Admin/Parameter');
    const modal = await openAddModal(page);
    await modal.getByPlaceholder('请输入名称').fill(name);
    // Category 作为唯一类别，供后续新版搜索区按“类别”筛选
    await modal.getByPlaceholder('请输入类别').fill(name);
    await modal.getByPlaceholder('请输入数值').fill(value);
    await modal.getByPlaceholder('请输入长数值').fill(longValue);
    await selectModalOption(page, '请选择种类', '普通');
    await modal.getByPlaceholder('请输入扩展1').fill('7');
    await modal.getByPlaceholder('请输入扩展2').fill('1.25');
    await modal.getByPlaceholder('请输入扩展3').fill('2.5');
    await modal.getByPlaceholder('请输入备注').fill('E2E 参数备注');
    await modal.locator('.arco-switch').click();
    await submitModal(page);
    await expectMessage(page, '新增成功');

    await page.locator('.search-bar').getByPlaceholder('请输入类别').fill(name);
    await page.getByRole('button', { name: '搜索' }).click();
    const row = tableRows(page).filter({ hasText: name }).first();
    await expect(row).toBeVisible();

    const list = await apiList(ctx, '/api/Admin/Parameter', { q: name });
    expect(list.page.totalCount).toBe(1);
    const entity = list.data[0];
    createdIds.push(entity.id);
    expect(entity.value).toBe(value);
    // 列表接口只返回列表字段，长数值与扩展数值在详情中校验
    const saved = await apiDetail(ctx, `/api/Admin/Parameter/${entity.id}`);
    expect(saved.longValue).toBe(longValue);
    expect(saved.kind).toBe(0);
    expect(saved.ex1).toBe(7);
    expect(saved.ex2).toBe(1.25);
    expect(saved.ex3).toBe(2.5);
    expect(saved.enable).toBe(true);

    // 编辑
    await row.getByRole('button', { name: '编辑' }).click();
    const editModal = visibleModal(page);
    await editModal.getByPlaceholder('请输入数值').fill(newValue);
    // 列表行不含扩展字段，编辑表单的必填扩展项需补齐后才能提交
    await editModal.getByPlaceholder('请输入扩展1').fill('7');
    await editModal.getByPlaceholder('请输入扩展2').fill('1.25');
    await editModal.getByPlaceholder('请输入扩展3').fill('2.5');
    await submitModal(page);
    await expectMessage(page, '编辑成功');
    await page.locator('.search-bar').getByPlaceholder('请输入类别').fill(name);
    await page.getByRole('button', { name: '搜索' }).click();
    await expect(tableRows(page).filter({ hasText: newValue })).toHaveCount(1);

    // 详情
    await tableRows(page).filter({ hasText: newValue }).first().getByRole('button', { name: '详情' }).click();
    const detail = page.locator('.arco-modal').filter({ has: page.locator('.arco-modal-title', { hasText: '详情' }) });
    await expect(detail).toBeVisible();
    await expect(detail).toContainText(name);
    await expect(detail).toContainText(newValue);
    await detail.locator('.arco-modal-close-btn').click();

    // 删除
    await tableRows(page).filter({ hasText: newValue }).first().getByRole('button', { name: '删除' }).click();
    await page.locator('.arco-popconfirm .arco-btn-primary').click();
    await expectMessage(page, '删除成功');
    await expect(tableRows(page).filter({ hasText: newValue })).toHaveCount(0);
  });
});
