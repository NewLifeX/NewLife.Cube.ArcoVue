import type { Page, Request, Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** 皮肤前端根目录（index.html 所在目录） */
export const webRoot = path.resolve(here, '../../../../NewLife.Cube.ArcoVue/web');

/**
 * 解析并校验 mock 站点地址，失败即抛错（失败关闭）。
 *
 * 必须是纯 origin：协议 http:，主机仅 localhost 或 127.0.0.1，必须带端口，pathname 为 '/'，
 * 无 search/hash/凭据，且 new URL(x).origin 与“去掉末尾单个 / 的输入”完全相等。
 */
export function parseMockBaseUrl(raw: string | undefined): string {
  const text = raw ?? '';
  if (!text) throw new Error('E2E_MOCK_BASE_URL 必填，例如 http://127.0.0.1:5199（指向本机已启动的 Vite 开发服务）');
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new Error(`E2E_MOCK_BASE_URL 不是合法地址：${text}`);
  }
  if (url.protocol !== 'http:') throw new Error('E2E_MOCK_BASE_URL 只接受 http 协议');
  if (url.username || url.password) throw new Error('E2E_MOCK_BASE_URL 不允许包含凭据');
  if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
    throw new Error('E2E_MOCK_BASE_URL 只接受 localhost 或 127.0.0.1');
  }
  if (!url.port) throw new Error('E2E_MOCK_BASE_URL 必须带端口');
  if (url.pathname !== '/' || url.search || url.hash) throw new Error('E2E_MOCK_BASE_URL 必须是纯 origin，不能带路径、查询或片段');
  const normalized = text.endsWith('/') ? text.slice(0, -1) : text;
  if (url.origin !== normalized) throw new Error('E2E_MOCK_BASE_URL 必须是纯 origin');
  return url.origin;
}

export function readIndexHtml(): string {
  return readFileSync(path.join(webRoot, 'index.html'), 'utf8');
}

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 单次探测：Node http.get，不跟随重定向，返回状态码 */
function probe(origin: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = http.get(origin, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.setTimeout(3_000, () => req.destroy(new Error('probe timeout')));
    req.on('error', reject);
  });
}

/** 等待外部启动的 Vite 就绪：只接受 200，任何 3xx 视为失败 */
export async function waitForServer(url: string, timeout = 30_000) {
  const origin = parseMockBaseUrl(url);
  const deadline = Date.now() + timeout;
  let lastError = '';
  while (Date.now() < deadline) {
    try {
      const status = await probe(origin);
      if (status >= 300 && status < 400) throw new Error(`拒绝重定向：HTTP ${status}`);
      if (status === 200) return;
      lastError = `HTTP ${status}`;
    } catch (ex) {
      if (ex instanceof Error && ex.message.startsWith('拒绝重定向')) throw ex;
      lastError = ex instanceof Error ? ex.message : String(ex);
    }
    await sleep(200);
  }
  throw new Error(`Vite 未在 ${timeout}ms 内就绪（${origin}）：${lastError}`);
}

export function ok(data: unknown) {
  return { code: 0, data };
}

export function json(body: unknown, status = 200) {
  return { status, contentType: 'application/json', body: JSON.stringify(body) };
}

function isViteAsset(pathname: string) {
  return (
    pathname === '/' ||
    pathname === '/index.html' ||
    pathname === '/favicon.ico' ||
    pathname.startsWith('/src/') ||
    pathname.startsWith('/@') ||
    pathname.startsWith('/node_modules/')
  );
}

/** 路由应答：Playwright fulfill 参数，或 'abort' 模拟网络错误 */
export type MockReply = Parameters<Route['fulfill']>[0] | 'abort';

/**
 * 在 context 上接管全部网络请求：
 * - URL origin 不等于基址 origin 的请求一律 abort 并记入 unknown；
 * - 本机 Vite 的静态资源 continue，文档请求模拟 SPA fallback（避免 /Admin 被开发代理转到真实后端）；
 * - 接口未登记则记入 unknown 并返回 500，避免静默通过。
 *
 * 前提：基址对应的回环端口上只有本测试启动的静态服务，它不会把请求重定向到别处；
 * 若发生重定向，第二跳由浏览器网络栈发起，同样会经过本路由并因 origin 不符被 abort。
 */
export async function installMockRoutes(
  page: Page,
  baseURL: string,
  indexHtml: string,
  unknown: string[],
  handler: (request: Request, url: URL) => Promise<MockReply | undefined> | MockReply | undefined,
) {
  const origin = new URL(baseURL).origin;
  await page.context().route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) {
      unknown.push(`${request.method()} ${url.href}`);
      return route.abort('blockedbyclient');
    }
    if (request.resourceType() === 'document') {
      if (url.pathname === '/' || url.pathname === '/index.html') return route.continue();
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: indexHtml });
    }
    if (isViteAsset(url.pathname)) return route.continue();

    const reply = await handler(request, url);
    if (reply === undefined) {
      unknown.push(`${request.method()} ${url.pathname}${url.search}`);
      return route.fulfill(json({ code: 500, message: `unmocked request: ${request.method()} ${url.pathname}` }, 500));
    }
    if (reply === 'abort') return route.abort('failed');
    return route.fulfill(reply);
  });
}
