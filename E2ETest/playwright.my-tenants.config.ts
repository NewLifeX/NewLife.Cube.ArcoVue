import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { defineConfig } from '@playwright/test';
import { parseMockBaseUrl } from './tests/mock/support/mock-env';

/**
 * SPA-12「我的租户」与菜单 searchable 的 mock 验收。
 *
 * - 不启动后端、不访问数据库/外网：所有 API 由用例内 Playwright 路由应答；
 * - 只连接外部已启动的本机 Vite：必须设置 E2E_MOCK_BASE_URL（纯 origin，仅 http://localhost:端口 或
 *   http://127.0.0.1:端口），例如先 `vite --host 127.0.0.1 --port 5199`，再 E2E_MOCK_BASE_URL=http://127.0.0.1:5199；
 * - 输出目录每次都是 mkdtemp 新建的全新临时目录，不读取任何环境变量、不接受 --output，所以不会清理任何已有目录。
 *   Playwright 的 worker 进程会重新加载本配置，各自再 mkdtemp 一个目录，这些残留的空目录可接受，由系统临时目录清理。
 */
if (process.argv.some((arg) => arg === '--output' || arg.startsWith('--output='))) {
  throw new Error('本配置不允许 --output：输出目录固定为新建的临时目录');
}

const baseURL = parseMockBaseUrl(process.env.E2E_MOCK_BASE_URL);
const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-arco-'));

export default defineConfig({
  testDir: './tests/mock',
  testMatch: ['mock-env.spec.ts', 'my-tenants.spec.ts', 'menu-searchable.spec.ts'],
  outputDir,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL,
    locale: 'zh-CN',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    viewport: { width: 1440, height: 900 },
  },
});
