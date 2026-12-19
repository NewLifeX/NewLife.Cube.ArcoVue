/**
 * README 界面截图采集脚本（ArcoVue）
 *
 * 用法：
 *   1. 构建并启动 UserCenter 示例站（http://localhost:7116，SQLite 自动建库）
 *   2. cd E2ETest && pnpm install && pnpm exec playwright install chromium
 *   3. node screenshots/capture.mjs
 *
 * 产物：Doc/screenshots/{zh-CN,en-US}/*.png（桌面 1728×900，移动端 390×844）
 * 说明：界面静态文案为简体中文，en-US 目录复用中文套截图。
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.E2E_BASE_URL || 'http://localhost:7116';
const REPO_ROOT = path.resolve(process.cwd(), '..');
const OUT_ROOT = path.join(REPO_ROOT, 'Doc', 'screenshots');
const LANGS = (process.env.SHOT_LANGS || 'zh-CN').split(',').map((s) => s.trim()).filter(Boolean);
const LANG_KEY = 'cube.arco.lang';
const THEME_KEY = 'cube.arco.theme';
const DESKTOP = { width: 1728, height: 900 };
const MOBILE = { width: 390, height: 844 };

const SEED_NAMES = ['张明', '李静', '王浩', '赵雪'];
// 薄宿主没有演示实体，截图数据用真实的用户表准备
const SEED_ROWS = [
  { Name: SEED_NAMES[0], Password: 'e2e12345', DisplayName: '张明', Sex: 1, Age: 28, Mobile: '13800000001', Enable: true },
  { Name: SEED_NAMES[1], Password: 'e2e12345', DisplayName: '李静', Sex: 2, Age: 32, Mobile: '13800000002', Enable: true },
  { Name: SEED_NAMES[2], Password: 'e2e12345', DisplayName: '王浩', Sex: 1, Age: 35, Mobile: '13800000003', Enable: true },
  { Name: SEED_NAMES[3], Password: 'e2e12345', DisplayName: '赵雪', Sex: 2, Age: 26, Mobile: '13800000004', Enable: true },
];

const AI_ANSWER = [
  '## 用户数据概览',
  '',
  '当前列表共 **4** 名用户，平均年龄 30.3 岁，全部处于启用状态。',
  '',
  '| 指标 | 数值 |',
  '| --- | --- |',
  '| 用户总数 | 4 |',
  '| 平均年龄 | 30.3 |',
  '| 启用比例 | 100% |',
  '',
  '> 建议按角色与部门维度继续下钻，定位长期未登录账号。',
].join('\n');

const AI_ANSWER_EN = [
  '## User data overview',
  '',
  'The current list holds **4** users with an average age of 30.3, all of them enabled.',
  '',
  '| Metric | Value |',
  '| --- | --- |',
  '| Users | 4 |',
  '| Average age | 30.3 |',
  '| Enabled ratio | 100% |',
  '',
  '> Tip: drill down by role and department to find accounts that have not signed in for a long time.',
].join('\n');

const log = (...args) => console.log('[shots]', ...args);

async function settle(page, ms = 600) {
  await page.waitForLoadState('load').catch(() => {});
  await page.waitForTimeout(ms);
}

async function shot(page, dir, name, clip) {
  // 站内消息可能随 SSE 随机弹出并遮挡页面，截图前先移除浮层
  await page
    .evaluate(() => {
      document.querySelectorAll('.arco-notification, .arco-notification-wrapper, .arco-message').forEach((el) => el.remove());
    })
    .catch(() => {});
  const file = path.join(dir, `${name}.png`);
  await page.screenshot({ path: file, animations: 'disabled', ...(clip ? { clip } : {}) });
  const size = fs.statSync(file).size;
  log(`${path.basename(path.dirname(file))}/${name}.png ${(size / 1024).toFixed(0)} KB`);
  return { name, file, size };
}

/** 登录页只保留卡片与少量留白，避免大片纯色背景占满图 */
async function shotLogin(page, dir) {
  const box = await page.locator('.login-card').boundingBox();
  if (!box) return shot(page, dir, 'login');
  const pad = 48;
  const viewport = page.viewportSize();
  const clip = {
    x: Math.max(0, Math.round(box.x - pad)),
    y: Math.max(0, Math.round(box.y - pad)),
    width: Math.round(box.width + pad * 2),
    height: Math.round(box.height + pad * 2),
  };
  if (viewport) {
    clip.width = Math.min(clip.width, viewport.width - clip.x);
    clip.height = Math.min(clip.height, viewport.height - clip.y);
  }
  return shot(page, dir, 'login', clip);
}

async function login(page) {
  await page.goto('/login');
  // 登录页会随界面语言变化：用结构选择器，避免写死中文占位符
  const username = page.locator('.login-card input').first();
  await username.waitFor({ timeout: 30000 });
  await settle(page, 700);
  await username.fill('admin');
  await page.locator('.login-card input[type="password"]').first().fill('admin');
  await page.locator('.login-card button[type="submit"]').first().click();
  await page.waitForURL('**/home', { timeout: 30000 });
  // 等“登录成功”提示消失、工作台图表完成首屏绘制
  await page.locator('.arco-message').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  await settle(page, 1200);
}

/** 等监控曲线至少两个点，避免曲线空白 */
async function waitChart(page) {
  await page
    .waitForFunction(
      () => (document.querySelector('.line-cpu')?.getAttribute('points') || '').trim().split(/\s+/).filter(Boolean).length >= 2,
      null,
      { timeout: 30000 },
    )
    .catch(() => {});
  await settle(page, 500);
}

/** 通过接口准备一份干净的演示数据 */
async function seed(page) {
  const list = await page.request.get('/api/Admin/User?pageIndex=0&pageSize=100');
  if (list.ok()) {
    const json = await list.json();
    const data = json?.data;
    const rows = Array.isArray(data) ? data : (data?.rows ?? []);
    for (const row of Array.isArray(rows) ? rows : []) {
      const name = row?.name ?? row?.Name;
      if (row?.id != null && SEED_NAMES.includes(name)) await page.request.delete(`/api/Admin/User/${row.id}`);
    }
  }

  for (const row of SEED_ROWS) {
    await page.request.post('/api/Admin/User', { data: row });
  }
}

/** 通过“列设置”隐藏指定列（按表头文字匹配） */
async function hideColumns(page, titles) {
  await page.getByRole('button', { name: '列设置' }).click();
  const popover = page.locator('.column-setting');
  await popover.waitFor();
  for (const title of titles) {
    const row = popover.locator('.column-row').filter({ hasText: title }).last();
    const checkbox = row.locator('.arco-checkbox');
    if (await checkbox.isVisible().catch(() => false)) await checkbox.click();
  }
  await page.mouse.click(1000, 228);
  await page.locator('.column-setting').waitFor({ state: 'hidden', timeout: 5000 }).catch(async () => {
    await page.keyboard.press('Escape');
  });
  await page.waitForTimeout(300);
}

/** 打开站点开关：AI 助手 */
async function enableAi(page) {
  const res = await page.request.get('/api/Admin/Cube');
  if (!res.ok()) return;
  const json = await res.json();
  if (json?.data && json.data.aiSwitch !== true) {
    json.data.aiSwitch = true;
    await page.request.put('/api/Admin/Cube', { data: json.data });
  }
}

async function mockAi(page, answer = AI_ANSWER) {
  await page.route('**/Ai/AiChat', async (route) => {
    const events = [
      { type: 'tool_call_start', toolCallId: 't1', name: 'query_data' },
      { type: 'tool_call_done', toolCallId: 't1', name: 'query_data', result: '{"count":4}' },
      { type: 'content_delta', content: answer },
      { type: 'message_done' },
    ];
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''),
    });
  });
}

/** 隐藏加载失败的图片，避免截图出现破图占位 */
async function hideBrokenImages(page) {
  await page.addInitScript(() => {
    const hide = (img) => {
      img.style.visibility = 'hidden';
    };
    document.addEventListener(
      'error',
      (e) => {
        const target = e.target;
        if (target && target.tagName === 'IMG') hide(target);
      },
      true,
    );
    document.addEventListener('DOMContentLoaded', () => {
      for (const img of document.querySelectorAll('img')) {
        if (img.complete && img.naturalWidth === 0) hide(img);
      }
    });
  });
}

async function captureLanguage(browser, lang) {
  const dir = path.join(OUT_ROOT, lang);
  const en = lang.toLowerCase().startsWith('en');
  fs.mkdirSync(dir, { recursive: true });

  const context = await browser.newContext({
    baseURL: BASE,
    viewport: DESKTOP,
    locale: lang,
    deviceScaleFactor: 1,
    ignoreHTTPSErrors: true,
  });
  await context.addInitScript(
    ([key, value, themeKey]) => {
      try {
        window.localStorage.setItem(key, value);
        window.localStorage.setItem(themeKey, 'light');
      } catch {
        /* ignore */
      }
    },
    [LANG_KEY, lang, THEME_KEY],
  );
  const page = await context.newPage();
  await hideBrokenImages(page);
  const shots = [];

  await page.goto('/login');
  await page.locator('.login-card button[type="submit"]').first().waitFor({ timeout: 30000 }).catch(() => {});
  await settle(page, 900);
  shots.push(await shotLogin(page, dir));

  await login(page);
  await waitChart(page);
  shots.push(await shot(page, dir, 'workbench'));

  await seed(page);
  await page.goto('/Admin/User');
  await page.locator('.arco-table-element').waitFor({ timeout: 30000 });
  await settle(page, 900);
  // 隐藏噪声列，让演示表格收进一屏（英文界面列头随后端翻译变化，保留全部列）
  if (!en) {
    await hideColumns(page, ['创建时间', '更新时间', '备注', '头像', '部门']);
    await settle(page, 600);
  }
  shots.push(await shot(page, dir, 'list'));

  // 表单：打开新增弹窗并填入演示数据
  await page.getByRole('button', { name: /^(新增|Add)$/ }).click();
  const formDialog = page.locator('.arco-modal.form-dialog');
  await formDialog.waitFor();
  await settle(page, 500);
  await formDialog.getByPlaceholder(/^(请输入名称|Enter Name)$/).fill('陈小雨');
  const sexSelect = formDialog.getByPlaceholder(/^(请选择性别|Select Gender)$/);
  if (await sexSelect.isVisible().catch(() => false)) {
    await sexSelect.click();
    const option = page.locator('.arco-select-option:visible').filter({ hasText: en ? 'Female' : '女' }).first();
    if (await option.isVisible().catch(() => false)) await option.click();
    else await page.keyboard.press('Escape');
  }
  for (const [placeholder, value] of [
    [/^(请输入密码|Enter Password)$/, 'e2e12345'],
    [/^(请输入昵称|Enter Nickname)$/, '陈小雨'],
    [/^(请输入年龄|Enter Age)$/, '18'],
    [/^(请输入邮件|Enter Mail)$/, 'e2e@example.com'],
    [/^(请输入手机|Enter Mobile)$/, '13800138000'],
  ]) {
    const input = formDialog.getByPlaceholder(placeholder);
    if (await input.isVisible().catch(() => false)) await input.fill(value);
  }
  await page.mouse.move(0, 0);
  await settle(page, 700);
  shots.push(await shot(page, dir, 'form'));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);

  await page.goto('/account/profile');
  await page.locator('.profile-card').first().waitFor({ timeout: 30000 });
  await settle(page, 900);
  shots.push(await shot(page, dir, 'user-center'));

  // 用户导航：系统管理员查看指定用户的资料详情与六项上下文
  await page.goto('/Admin/User/Detail?Id=1');
  await page.locator('[data-testid="user-detail-card"]').waitFor({ timeout: 30000 });
  await page.locator('[data-testid="user-nav"]').waitFor({ timeout: 10000 });
  await settle(page, 900);
  shots.push(await shot(page, dir, 'user-detail'));

  await enableAi(page);
  await mockAi(page, en ? AI_ANSWER_EN : AI_ANSWER);
  await page.goto('/home');
  await waitChart(page);
  await settle(page, 700);
  await page.locator('.ai-fab').click({ timeout: 20000 });
  await page.locator('.ai-panel').waitFor();
  await page.locator('.ai-panel-footer textarea').fill(en ? 'Analyze current user data' : '分析当前用户数据');
  await page.locator('.ai-panel-footer .arco-btn-primary').click();
  await page
    .locator('.ai-panel .ai-msg .ai-bubble')
    .last()
    .getByText(en ? 'User data overview' : '用户数据概览')
    .waitFor({ timeout: 15000 });
  await settle(page, 800);
  shots.push(await shot(page, dir, 'ai-assistant'));
  await page.locator('.ai-panel-header button').last().click();
  await page.waitForTimeout(300);

  // 深色主题工作台：追加一条后执行的初始化脚本覆盖初始的浅色偏好，再重载生效
  await page.addInitScript(([key]) => {
    try {
      window.localStorage.setItem(key, 'dark');
    } catch {
      /* ignore */
    }
  }, [THEME_KEY]);
  await page.reload();
  await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') === 'dark', null, { timeout: 20000 }).catch(() => {});
  await waitChart(page);
  await page.mouse.move(0, 0);
  shots.push(await shot(page, dir, 'dark'));

  await context.close();

  const mobileContext = await browser.newContext({
    baseURL: BASE,
    viewport: MOBILE,
    locale: lang,
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    ignoreHTTPSErrors: true,
  });
  await mobileContext.addInitScript(
    ([key, value, themeKey]) => {
      try {
        window.localStorage.setItem(key, value);
        window.localStorage.setItem(themeKey, 'light');
      } catch {
        /* ignore */
      }
    },
    [LANG_KEY, lang, THEME_KEY],
  );
  const mobilePage = await mobileContext.newPage();
  await hideBrokenImages(mobilePage);
  await login(mobilePage);
  await mobilePage.goto('/home');
  await settle(mobilePage, 900);
  shots.push(await shot(mobilePage, dir, 'mobile'));
  await mobileContext.close();

  return shots;
}

(async () => {
  const browser = await chromium.launch();
  const all = [];
  try {
    for (const lang of LANGS) {
      log(`语言：${lang}`);
      all.push(...(await captureLanguage(browser, lang)));
    }
  } finally {
    await browser.close();
  }
  const total = all.reduce((sum, s) => sum + s.size, 0);
  log(`完成：${all.length} 张，合计 ${(total / 1024 / 1024).toFixed(2)} MB`);
})();
