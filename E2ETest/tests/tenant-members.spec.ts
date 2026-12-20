import { expect, test } from '@playwright/test';
import { apiCreate, apiDelete, createUser, uniqueName } from './helpers';

test.describe('租户成员管理（真实接口）', () => {
  test('租户列表可进入成员页，模糊搜索用户、加入、停用并移除', async ({ page }) => {
    const suffix = Date.now().toString(36);
    const tenantName = uniqueName('E2E租户');
    const tenantCode = `e2e_${suffix}`;
    const userName = `e2e_member_${suffix}`;
    const displayName = `E2E成员_${suffix}`;
    const tenant = await apiCreate(page.request, '/api/Admin/Tenant', {
      Name: tenantName,
      Code: tenantCode,
      Enable: true,
    });
    const user = await createUser(page.request, userName, displayName);
    try {
      // 从租户平台列表的成员入口进入，而不是手工拼接地址
      await page.goto('/Admin/Tenant');
      await expect(page.locator('.arco-table-element tbody tr').first()).toBeVisible({ timeout: 20_000 });
      const tenantRow = page.locator('.arco-table-element tbody tr').filter({ hasText: tenantName }).first();
      await expect(tenantRow).toBeVisible();
      const memberLink = tenantRow.locator('a[href*="/Admin/TenantUser/Manage"]').first();
      await expect(memberLink).toBeVisible();
      await memberLink.click();
      await page.waitForURL((url) => url.pathname.toLowerCase().includes('/admin/tenantuser/manage'));
      await expect(page).toHaveURL(new RegExp(`tenantId=${tenant.id}`));
      await expect(page.getByTestId('tenant-members-page')).toBeVisible();
      await expect(page.locator('.page-title')).toContainText(tenantName);

      // 模糊搜索并加入成员
      await page.getByTestId('tenant-member-user').click();
      await page.getByTestId('tenant-member-user').locator('input').fill(userName);
      const option = page.locator('.arco-select-option:visible').filter({ hasText: displayName }).first();
      await expect(option).toBeVisible({ timeout: 15_000 });
      await option.click();

      await page.getByTestId('tenant-member-roles').click();
      const roleOption = page.locator('.arco-select-option:visible').first();
      await expect(roleOption).toBeVisible();
      await roleOption.click();
      await page.keyboard.press('Escape');
      await page.getByTestId('tenant-member-add').click();

      const memberRow = page.locator('.arco-table-element tbody tr').filter({ hasText: displayName }).first();
      await expect(memberRow).toBeVisible({ timeout: 20_000 });
      await expect(memberRow).toContainText('启用');

      // 停用后再启用，状态真实落库
      await memberRow.getByText('停用', { exact: true }).click();
      await expect(memberRow).toContainText('停用', { timeout: 15_000 });
      await expect(memberRow.getByText('启用', { exact: true })).toBeVisible();
      await memberRow.getByText('启用', { exact: true }).click();
      await expect(memberRow.getByText('停用', { exact: true })).toBeVisible({ timeout: 15_000 });

      // 移除成员：确认后从列表消失
      await memberRow.getByText('移除成员', { exact: true }).click();
      const confirm = page.locator('.arco-modal:visible').filter({ hasText: '移出该租户' });
      await expect(confirm).toBeVisible();
      await confirm.getByRole('button', { name: '删除', exact: true }).click();
      await expect(memberRow).toHaveCount(0, { timeout: 15_000 });
    } finally {
      await apiDelete(page.request, `/api/Admin/Tenant/${tenant.id}`);
      await apiDelete(page.request, `/api/Admin/User/${user.id}`);
    }
  });
});
