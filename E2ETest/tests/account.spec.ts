import { expect, test } from '@playwright/test';
import { expectMessage, uniqueName } from './helpers';

test.describe('个人资料与安全设置', () => {
  test('用户菜单进入个人资料并可保存昵称', async ({ page }) => {
    await page.goto('/home');
    await page.getByRole('button', { name: /管理员/ }).click();
    await page.getByText('个人资料', { exact: true }).click();
    await page.waitForURL('**/account/profile');

    // 概要卡片与资料卡片共用 profile-card 样式，按标题定位可编辑的个人资料卡片
    const card = page.locator('.profile-card').filter({ has: page.locator('.arco-card-header-title', { hasText: '个人资料' }) });
    await expect(card).toBeVisible();
    const nickInput = card.locator('.arco-form-item').filter({ hasText: '昵称' }).locator('input');
    await expect(nickInput).toBeVisible();
    // 等资料加载完成再读原值，避免把空值当成原昵称
    await expect(nickInput).not.toHaveValue('');
    const original = await nickInput.inputValue();

    const next = uniqueName('昵称');
    const saveButton = card.getByRole('button', { name: '保存' });
    await nickInput.fill(next);
    await saveButton.click();
    await expectMessage(page, '资料已保存');

    // 还原昵称，避免影响其它用例：等第一次保存完全结束（按钮退出 loading）再保存，
    // 否则 loading 期间点击会被忽略，导致头像菜单与工作台问候语残留测试昵称。
    await expect.poll(async () => (await (await page.request.get('/api/Admin/User/Info')).json()).data?.displayName).toBe(next);
    await expect(saveButton).not.toHaveClass(/arco-btn-loading/);
    await nickInput.fill(original);
    await saveButton.click();
    await expect.poll(async () => (await (await page.request.get('/api/Admin/User/Info')).json()).data?.displayName).toBe(original);
  });

  test('安全设置：修改密码前端校验拦截', async ({ page }) => {
    await page.goto('/account/security');
    // 页面顶部 UserNav 也含“账号安全”，这里只断言卡片标题
    await expect(page.locator('.arco-card-header-title').filter({ hasText: '账号安全' })).toBeVisible();
    await expect(page.locator('.arco-card-header-title').filter({ hasText: '修改密码' })).toBeVisible();

    const passwordCard = page.locator('.arco-card').filter({ hasText: '修改密码' });
    const inputs = passwordCard.locator('input[type="password"]');
    await inputs.nth(1).fill('123');
    await inputs.nth(2).fill('123');
    await passwordCard.getByRole('button', { name: '修改密码' }).click();
    // 改密策略要求原密码时，先拦截空原密码，再验证新密码复杂度
    await expect(passwordCard.locator('.arco-alert')).toContainText('请输入原密码');
    await inputs.nth(0).fill('admin');
    await passwordCard.getByRole('button', { name: '修改密码' }).click();
    await expect(passwordCard.locator('.arco-alert')).toContainText(/密码不符合要求|密码不少于/);

    await inputs.nth(1).fill('123456');
    await inputs.nth(2).fill('654321');
    await passwordCard.getByRole('button', { name: '修改密码' }).click();
    await expect(passwordCard.locator('.arco-alert')).toContainText('两次密码输入不一致');
  });

  test('错误页：403 无权限提示', async ({ page }) => {
    await page.goto('/403');
    await expect(page.getByText('没有访问权限')).toBeVisible();
    await expect(page.getByRole('button', { name: '返回工作台' })).toBeVisible();

    // 未匹配到实体元数据的路径给出友好降级，而不是白屏
    await page.goto('/no-such-page-for-e2e');
    await expect(page.getByText('页面暂不支持')).toBeVisible();
  });
});
