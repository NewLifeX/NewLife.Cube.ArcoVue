import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:7116';

/** 生成带唯一后缀的测试数据名称，避免与真实数据冲突 */
export function uniqueName(prefix = 'E2E') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * 收集页面异常。
 * 忽略“Failed to load resource”，可选的图表/辅助接口在部分页面本来就可能不存在。
 */
export function collectPageErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (text.includes('Failed to load resource')) return;
    errors.push(`console: ${text}`);
  });
  return errors;
}

/** 等待 Arco 全局消息出现 */
export async function expectMessage(page: Page, text: string | RegExp) {
  const message = page.locator('.arco-message').filter({ hasText: text }).first();
  await expect(message).toBeVisible();
}

/**
 * 当前可见的弹窗。
 * Arco 关闭弹窗后仍把节点保留在 DOM 里，必须过滤可见元素，否则会命中历史弹窗。
 */
export function visibleModal(page: Page) {
  return page.locator('.arco-modal:visible').last();
}

/** 打开新增弹窗并返回弹窗定位器 */
export async function openAddModal(page: Page) {
  await page.getByRole('button', { name: '新增' }).click();
  const modal = visibleModal(page);
  await expect(modal).toBeVisible();
  return modal;
}

/** 在弹窗内按占位符填写文本 */
export async function fillModalInput(page: Page, placeholder: string, value: string) {
  await visibleModal(page).getByPlaceholder(placeholder).fill(value);
}

/** 选择弹窗内的下拉项（必要时补一次点击展开下拉，规避上一次下拉未关闭） */
export async function selectModalOption(page: Page, placeholder: string, optionText: string) {
  const trigger = visibleModal(page).getByPlaceholder(placeholder, { exact: true });
  await trigger.click();
  const option = page.locator('.arco-select-option:visible').filter({ hasText: optionText }).first();
  await page.waitForTimeout(200);
  if (!(await option.isVisible().catch(() => false))) {
    await trigger.click();
    await page.waitForTimeout(200);
  }
  await option.click();
}

/** 提交弹窗（确定按钮） */
export async function submitModal(page: Page) {
  await visibleModal(page).locator('.arco-modal-footer .arco-btn-primary').click();
}

/** 按名称搜索（列表页顶部关键字搜索） */
export async function searchKeyword(page: Page, keyword: string) {
  await page.getByPlaceholder('请输入关键字').fill(keyword);
  await page.getByRole('button', { name: '搜索' }).click();
}

/** 重置搜索 */
export async function resetSearch(page: Page) {
  await page.getByRole('button', { name: '重置' }).click();
}

/** 返回表格数据行（Arco 渲染为 tbody > tr，排除空数据行） */
export function tableRows(page: Page) {
  return page.locator('.arco-table-element tbody tr').filter({ hasNotText: '暂无数据' });
}

/** 通过 API 创建数据，要求返回 code=0 */
export async function apiCreate(ctx: APIRequestContext, path: string, data: Record<string, unknown>) {
  const res = await ctx.post(path, { data });
  expect(res.ok(), `POST ${path} HTTP ${res.status()}`).toBeTruthy();
  const json = await res.json();
  expect(json.code, `POST ${path}: ${JSON.stringify(json)}`).toBe(0);
  return json.data;
}

/** 通过 API 删除数据（容忍已不存在） */
export async function apiDelete(ctx: APIRequestContext, path: string) {
  const res = await ctx.delete(path);
  return res.ok();
}

/** 通过 API 查询列表 */
export async function apiList(ctx: APIRequestContext, path: string, params: Record<string, unknown> = {}) {
  const res = await ctx.get(path, { params: { pageIndex: 0, pageSize: 100, ...params } });
  expect(res.ok(), `GET ${path} HTTP ${res.status()}`).toBeTruthy();
  const json = await res.json();
  expect(json.code, `GET ${path}: ${JSON.stringify(json)}`).toBe(0);
  return json;
}

/** 通过管理员接口发送一条站内信 */
export async function sendNotification(ctx: APIRequestContext, userId: number, title: string, content: string) {
  return apiCreate(ctx, '/api/Admin/NotificationSend/Send', {
    Title: title,
    Content: content,
    Category: 'Business',
    Level: 'Info',
    UserIds: [userId],
    Channels: ['InApp'],
  });
}

/** 按标题关键字清理站内信（软删除），返回清理数量 */
export async function cleanupNotifications(ctx: APIRequestContext, keyword: string) {
  const list = await apiList(ctx, '/api/Admin/NotificationRecord', { q: keyword, pageSize: 500 });
  const matched = (list.data ?? []).filter((item: { title?: string; content?: string; bizId?: string }) => {
    const text = `${item.title ?? ''} ${item.content ?? ''} ${item.bizId ?? ''}`;
    return text.includes(keyword);
  });
  for (const item of matched) {
    await ctx.post('/Notify/Delete', { data: { id: item.id } });
  }
  return matched.length;
}

/** 使用界面登录并保存会话状态，供隔离账号的用例复用 */
export async function loginAndSaveState(
  browser: import('@playwright/test').Browser,
  username: string,
  password: string,
  path: string,
  baseURL = BASE_URL,
) {
  const context = await browser.newContext({ baseURL, locale: 'zh-CN', storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByPlaceholder('请输入用户名').fill(username);
  await page.getByPlaceholder('请输入密码').fill(password);
  await page.getByRole('button', { name: '登录' }).click();
  await page.waitForURL('**/home');
  await page.locator('.arco-layout-header').first().waitFor();
  await context.storageState({ path });
  await context.close();
}

/** 通过 API 查询单条详情（列表接口只回列表字段，非列表字段要靠详情校验） */
export async function apiDetail(ctx: APIRequestContext, path: string) {
  const res = await ctx.get(path);
  expect(res.ok(), `GET ${path} HTTP ${res.status()}`).toBeTruthy();
  const json = await res.json();
  expect(json.code, `GET ${path}: ${JSON.stringify(json)}`).toBe(0);
  return json.data;
}

/** 创建测试用户（普通用户角色），返回实体 */
export async function createUser(ctx: APIRequestContext, name: string, displayName = name, extra: Record<string, unknown> = {}) {
  return apiCreate(ctx, '/api/Admin/User', {
    Name: name,
    Password: 'e2e12345',
    DisplayName: displayName,
    Sex: 1,
    RoleId: 3,
    Enable: true,
    ...extra,
  });
}

/**
 * 创建测试定时作业，返回实体。
 * 后端对 Cron 表达式做严格校验（空串会抛 Invalid cron expression），必须给合法表达式；
 * 默认停用，避免后台调度器真正执行作业。
 */
export async function createCronJob(ctx: APIRequestContext, name: string, displayName = name) {
  return apiCreate(ctx, '/api/Cube/CronJob', { Name: name, DisplayName: displayName, Cron: '0 0 3 * * ?', Enable: false });
}
