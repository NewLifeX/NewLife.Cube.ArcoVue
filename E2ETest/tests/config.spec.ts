import { expect, test, type APIRequestContext } from '@playwright/test';
import { collectPageErrors, expectMessage } from './helpers';

let ctx: APIRequestContext;

test.beforeAll(async ({ playwright, baseURL }) => {
  ctx = await playwright.request.newContext({ baseURL, storageState: '.auth/admin.json' });
});

test.afterAll(async () => {
  await ctx.dispose();
});

/**
 * ConfigController 单对象配置页（魔方/核心/星尘/系统/XCode）。
 * 说明：/Admin/SmsConfig 与 /Admin/MailConfig 是列表实体（短信/邮件渠道），不是 ConfigController，
 * 已在列表页用例覆盖；配置页回归使用真实存在的 ConfigController 页面。
 */
const configPages = [
  { path: '/Admin/Cube', name: '魔方设置' },
  { path: '/Admin/Core', name: '核心设置' },
  { path: '/Admin/Star', name: '星尘设置' },
  { path: '/Admin/Sys', name: '系统设置' },
  { path: '/Admin/XCode', name: 'XCode设置' },
];

test.describe('配置页加载与保存', () => {
  for (const item of configPages) {
    test(`${item.name} ${item.path} 渲染配置表单`, async ({ page }) => {
      const errors = collectPageErrors(page);
      await page.goto(item.path);
      await expect(page.locator('.arco-form-item').first()).toBeVisible();
      await expect(page.getByRole('button', { name: '保存' })).toBeVisible();
      await expect(page.getByText('页面暂不支持')).toHaveCount(0);
      expect(errors, errors.join('\n')).toEqual([]);
    });
  }

  test('魔方设置：修改、保存、重置与还原', async ({ page }) => {
    // 使用无害的显示项“文字头像字符数”，测试结束在 finally 中恢复原值
    const before = await (await ctx.get('/api/Admin/Cube')).json();
    const original = before.data.avatarChars as number;
    const next = original === 3 ? 4 : 3;

    try {
      await page.goto('/Admin/Cube');
      const input = page.getByPlaceholder('请输入文字头像字符数').first();
      await expect(input).toBeVisible();
      await input.fill(String(next));
      await page.getByRole('button', { name: '保存' }).click();
      await expectMessage(page, '保存成功');

      const after = await (await ctx.get('/api/Admin/Cube')).json();
      expect(after.data.avatarChars).toBe(next);

      // 重置只丢弃未保存修改
      await input.fill(String(original));
      await page.getByRole('button', { name: '重置' }).click();
      await expect(input).toHaveValue(String(next));
    } finally {
      const current = await (await ctx.get('/api/Admin/Cube')).json();
      if (current.data.avatarChars !== original) {
        current.data.avatarChars = original;
        await ctx.put('/api/Admin/Cube', { data: current.data });
      }
    }
  });
});
