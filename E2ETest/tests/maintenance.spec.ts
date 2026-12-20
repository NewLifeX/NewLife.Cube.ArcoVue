import { expect, test } from '@playwright/test';

test.describe('开发模式维护操作', () => {
  test('备份并导出、还原备份、清空数据表均需二次确认，取消后不执行', async ({ page }) => {
    await page.goto('/Admin/User');
    await expect(page.locator('.arco-table')).toBeVisible();

    await page.getByRole('button', { name: '高级' }).click();
    const menu = page.locator('.arco-dropdown:visible');
    const options = menu.locator('.arco-dropdown-option');
    await expect(options.filter({ hasText: /^备份数据$/ })).toHaveCount(1);
    await expect(options.filter({ hasText: /^备份并导出$/ })).toHaveCount(1);
    await expect(options.filter({ hasText: /^还原备份$/ })).toHaveCount(1);
    await expect(options.filter({ hasText: /^清空数据表$/ })).toHaveCount(1);
    const texts = await options.allInnerTexts();
    const start = texts.indexOf('备份数据');
    expect(texts.slice(start, start + 5)).toEqual(['备份数据', '备份并导出', '还原备份', '清空数据表', '复制页面预设骨架']);

    const cases = [
      { label: '备份并导出', content: '确认执行「备份并导出」？' },
      { label: '还原备份', content: '确认执行「还原备份」？' },
      { label: '清空数据表', content: '将清空当前实体全部数据，且不可恢复，确认继续？' },
    ];

    for (const [index, item] of cases.entries()) {
      if (index > 0) {
        await page.getByRole('button', { name: '高级' }).click();
      }
      const option = menu.locator('.arco-dropdown-option').filter({ hasText: item.label }).first();
      await expect(option).toBeVisible();
      await option.click();
      const dialog = page.locator('.arco-modal:visible').filter({ hasText: item.label });
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(item.content);
      await expect(dialog.getByRole('button', { name: '确定' })).toBeVisible();
      await dialog.getByRole('button', { name: '取消' }).click();
      await expect(dialog).toBeHidden();
      await expect(page.locator('.arco-table')).toBeVisible();
    }
  });
});
