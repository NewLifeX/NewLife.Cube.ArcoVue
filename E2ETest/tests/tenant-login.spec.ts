import { expect, test, type Page } from '@playwright/test';

const tenants = [
  { id: 1, code: 'alpha', name: 'Alpha 公司' },
  { id: 2, code: 'beta', name: 'Beta 公司' },
];

const languageOptions = [
  { name: 'zh-CN', nativeName: '简体中文', englishName: 'Chinese (Simplified)' },
  { name: 'en-US', nativeName: 'English', englishName: 'English' },
];

function loginConfig(tenant = '') {
  if (tenant === 'alpha') {
    return {
      enableTenant: true,
      code: 'alpha',
      tenantName: 'Alpha 公司',
      loginShowTenant: true,
      loginTenantSwitch: true,
      tenants,
      login: { password: true, sms: false, mail: false },
      register: { enabled: false },
      oauth: [],
    };
  }
  if (tenant === 'beta') {
    return {
      enableTenant: true,
      code: 'beta',
      tenantName: 'Beta 公司',
      loginShowTenant: true,
      loginTenantSwitch: true,
      tenants,
      login: { password: true, sms: false, mail: false },
      register: { enabled: false },
      oauth: [],
    };
  }
  return {
    enableTenant: true,
    code: '',
    tenantName: '默认租户',
    loginShowTenant: true,
    loginTenantSwitch: true,
    tenants,
    login: { password: true, sms: false, mail: false },
    register: { enabled: false },
    oauth: [],
  };
}

function siteConfig(tenant = '') {
  if (tenant === 'alpha') {
    return {
      name: 'Alpha 品牌',
      logo: '/alpha.png',
      copyright: 'Alpha 版权',
      language: { default: 'zh-CN', current: 'zh-CN', options: languageOptions, locked: false, allowSwitch: true },
    };
  }
  if (tenant === 'beta') {
    return {
      name: 'Beta Brand',
      logo: '/beta.png',
      copyright: 'Beta Copyright',
      language: { default: 'en-US', current: 'en-US', options: languageOptions, locked: false, allowSwitch: true },
    };
  }
  return {
    name: '默认品牌',
    logo: '/default.png',
    copyright: '默认版权',
    language: { default: 'zh-CN', current: 'zh-CN', options: languageOptions, locked: false, allowSwitch: true },
  };
}

async function mockLoginData(page: Page) {
  await page.route('**/Auth/LoginConfig*', async (route) => {
    const tenant = new URL(route.request().url()).searchParams.get('tenant') || '';
    if (tenant === 'ghost') {
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 404, message: '租户不存在' }) });
      return;
    }
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 0, data: loginConfig(tenant) }) });
  });
  await page.route('**/Cube/Site*', async (route) => {
    const tenant = new URL(route.request().url()).searchParams.get('tenant') || '';
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 0, data: siteConfig(tenant) }) });
  });
}

test.describe('登录前租户识别与品牌', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('显示当前租户，切换后重拉配置与品牌，默认语言随租户变化且窄屏不溢出', async ({ page }) => {
    await mockLoginData(page);
    await page.goto('/login');
    const context = page.getByTestId('login-tenant-context');
    await expect(context).toContainText('正在登录：默认租户');
    await expect(page.locator('.hero-name')).toContainText('默认品牌');

    await page.getByTestId('login-tenant-switch').click();
    await page.locator('.arco-select-option:visible').filter({ hasText: 'Alpha 公司' }).click();
    await expect(page.locator('.arco-select-option:visible')).toHaveCount(0);
    await page.waitForTimeout(400);
    await expect(context).toContainText('正在登录：Alpha 公司');
    await expect(page.locator('.hero-name')).toContainText('Alpha 品牌');
    await expect(page.locator('.login-logo')).toHaveAttribute('src', '/alpha.png');
    await expect(page.locator('.login-footer')).toContainText('Alpha 版权');
    await expect(page).toHaveURL(/tenant=alpha/);

    await page.setViewportSize({ width: 390, height: 844 });
    const layout = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      const offenders = Array.from(document.querySelectorAll<HTMLElement>('body *'))
        .map((el) => {
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return { tag: el.tagName, cls: el.className, right: rect.right, width: rect.width, position: style.position, display: style.display };
        })
        .filter((item) => item.right > width + 1 && item.display !== 'none')
        .sort((a, b) => b.right - a.right)
        .slice(0, 6);
      return {
        overflow: document.documentElement.scrollWidth - width,
        innerWidth: window.innerWidth,
        offenders,
      };
    });
    expect(layout.overflow, JSON.stringify(layout)).toBeLessThanOrEqual(1);

    await page.getByTestId('login-tenant-switch').click();
    await page.locator('.arco-select-option:visible').filter({ hasText: 'Beta 公司' }).click();
    await expect(page.locator('.arco-select-option:visible')).toHaveCount(0);
    await page.waitForTimeout(400);
    await expect(page.locator('.hero-name')).toContainText('Beta Brand');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
    await expect(page).toHaveURL(/tenant=beta/);
  });

  test('非法租户显示明确错误，不静默落到默认租户', async ({ page }) => {
    await mockLoginData(page);
    await page.goto('/login?tenant=ghost');
    await expect(page.locator('.login-alert').filter({ hasText: '租户不存在' })).toBeVisible();
    await expect(page.getByTestId('login-tenant-context')).toHaveCount(0);
  });
});

test.describe('退出登录清理租户提示', () => {
  // 退出会吊销当前令牌，必须使用本用例自己的登录会话，不能消耗 .auth/admin.json 的共享会话
  test.use({ storageState: { cookies: [], origins: [] } });

  test('可切换租户的管理员退出前清除服务端租户选择与本地 X-Tenant', async ({ page }) => {
    await page.route('**/Auth/Info*', async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      if (body?.data) {
        body.data.enableTenant = true;
        body.data.tenantId = 0;
        body.data.tenants = [{ id: 1, code: 'acme', name: 'Acme 租户' }];
      }
      await route.fulfill({ response, json: body });
    });
    let switched = '';
    await page.route('**/Auth/SwitchTenant*', async (route) => {
      switched = route.request().url();
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 0, data: true }) });
    });

    await page.goto('/login');
    await page.getByPlaceholder('请输入用户名').fill('admin');
    await page.getByPlaceholder('请输入密码').fill('admin');
    await page.locator('.login-card button[type="submit"]').click();
    await page.waitForURL('**/home', { timeout: 30_000 });
    await expect(page.locator('.user-entry')).toBeVisible({ timeout: 20_000 });
    await page.evaluate(() => localStorage.setItem('cube.arco.tenant', 'acme'));

    await page.locator('.user-entry').click();
    await page.locator('.arco-dropdown:visible').getByText('退出登录', { exact: true }).click();
    await page.waitForURL('**/login');

    expect(switched).toContain('/Auth/SwitchTenant');
    expect(new URL(switched).searchParams.get('tenantId')).toBe('0');
    expect(await page.evaluate(() => localStorage.getItem('cube.arco.tenant'))).toBeNull();
  });
});
