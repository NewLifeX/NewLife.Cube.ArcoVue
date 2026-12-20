import { expect, test } from '@playwright/test';
import { openAddModal, uniqueName, visibleModal } from './helpers';

test.describe('表单草稿与未保存保护', () => {
  test('新增表单输入在刷新后可恢复，确认放弃后草稿清除', async ({ page }) => {
    const draftName = uniqueName('e2e_draft');
    const draftDisplay = uniqueName('草稿用户');
    await page.goto('/Admin/User');
    await expect(page.locator('.arco-table-element tbody tr').first()).toBeVisible({ timeout: 20_000 });

    let modal = await openAddModal(page);
    await modal.getByPlaceholder('请输入名称').fill(draftName);
    await modal.getByPlaceholder('请输入昵称').fill(draftDisplay);

    // 刷新会话后重新打开新增：草稿恢复到同一实体/租户作用域
    await page.reload();
    await expect(page.locator('.arco-table-element tbody tr').first()).toBeVisible({ timeout: 20_000 });
    modal = await openAddModal(page);
    await expect(modal.getByPlaceholder('请输入名称')).toHaveValue(draftName);
    await expect(modal.getByPlaceholder('请输入昵称')).toHaveValue(draftDisplay);

    // 取消并确认放弃：关闭草稿，下一次打开应回到空表单
    await modal.locator('.arco-modal-footer .arco-btn-secondary').click();
    const confirm = page.locator('.arco-modal:visible').filter({ hasText: '未保存的修改' });
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: '放弃修改', exact: true }).click();
    await expect(visibleModal(page)).toHaveCount(0);

    modal = await openAddModal(page);
    await expect(modal.getByPlaceholder('请输入名称')).toHaveValue('');
    await expect(modal.getByPlaceholder('请输入昵称')).toHaveValue('');
    await modal.locator('.arco-modal-footer .arco-btn-secondary').click();
  });
});
