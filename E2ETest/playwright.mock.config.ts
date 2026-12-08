import { defineConfig } from '@playwright/test';

/**
 * SPA 列表页头 mock 验收：不启动后端、不访问数据库/外网。
 * Vite 由用例内以随机端口启动，所有 API 请求由 Playwright 路由应答；
 * 未登记的请求会记入断言并返回 500，避免静默通过。
 */
export default defineConfig({
  testDir: './tests/mock',
  // my-tenants / menu-searchable 由 playwright.my-tenants.config.ts 专用配置运行（需 E2E_MOCK_BASE_URL）
  testIgnore: ['**/my-tenants.spec.ts', '**/menu-searchable.spec.ts'],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    locale: 'zh-CN',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    viewport: { width: 1440, height: 900 },
  },
});
