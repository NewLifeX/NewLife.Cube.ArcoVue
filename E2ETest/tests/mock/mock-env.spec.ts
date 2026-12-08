import { expect, test } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { installMockRoutes, parseMockBaseUrl, waitForServer } from './support/mock-env';

function listen(handler: Parameters<typeof createServer>[1]): Promise<{ server: Server; origin: string }> {
  return new Promise((resolve) => {
    const server = createServer(handler);
    server.listen(0, '127.0.0.1', () => resolve({ server, origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}` }));
  });
}

const close = (server: Server) => new Promise<void>((resolve) => server.close(() => resolve()));

test.describe('就绪探测：Node http.get，不跟随重定向', () => {
  test('3xx 视为失败，重定向目标不会被请求', async () => {
    let targetHits = 0;
    const target = await listen((_req, res) => {
      targetHits += 1;
      res.end('ok');
    });
    const redirector = await listen((_req, res) => {
      res.writeHead(302, { location: `${target.origin}/landed` });
      res.end();
    });
    try {
      await expect(waitForServer(redirector.origin, 2_000)).rejects.toThrow(/拒绝重定向/);
      expect(targetHits).toBe(0);
    } finally {
      await close(redirector.server);
      await close(target.server);
    }
  });

  test('200 视为就绪；非 loopback 地址在探测前就被拒绝', async () => {
    const ready = await listen((_req, res) => res.end('ok'));
    try {
      await waitForServer(ready.origin, 2_000);
    } finally {
      await close(ready.server);
    }
    await expect(waitForServer('http://example.com:80', 500)).rejects.toThrow(/localhost 或 127\.0\.0\.1/);
  });
});

test.describe('浏览器侧：origin 不等于基址的请求一律 abort 并记录', () => {
  test('跨源脚本不会被请求', async ({ page }) => {
    let otherHits = 0;
    const other = await listen((_req, res) => {
      otherHits += 1;
      res.setHeader('content-type', 'text/javascript');
      res.end('window.__other = true;');
    });
    const site = await listen((_req, res) => {
      res.setHeader('content-type', 'text/html');
      res.end(`<!doctype html><html><body><script src="${other.origin}/x.js"></script></body></html>`);
    });
    const unknown: string[] = [];
    try {
      await installMockRoutes(page, site.origin, '<html></html>', unknown, () => undefined);
      await page.goto(`${site.origin}/`);
      await expect.poll(() => unknown.length).toBe(1);
      expect(unknown[0]).toBe(`GET ${other.origin}/x.js`);
      expect(await page.evaluate(() => (window as unknown as { __other?: boolean }).__other)).toBeUndefined();
      expect(otherHits).toBe(0);
    } finally {
      await close(site.server);
      await close(other.server);
    }
  });
});

test.describe('mock 站点地址校验：纯 origin', () => {
  test('只接受 http://localhost:端口 或 http://127.0.0.1:端口，末尾至多一个 /', () => {
    expect(parseMockBaseUrl('http://127.0.0.1:5199')).toBe('http://127.0.0.1:5199');
    expect(parseMockBaseUrl('http://localhost:5199')).toBe('http://localhost:5199');
    expect(parseMockBaseUrl('http://localhost:5199/')).toBe('http://localhost:5199');
  });

  test('缺失、空串、非法与非 http 协议一律拒绝', () => {
    expect(() => parseMockBaseUrl(undefined)).toThrow(/必填/);
    expect(() => parseMockBaseUrl('')).toThrow(/必填/);
    expect(() => parseMockBaseUrl('not a url')).toThrow(/不是合法地址/);
    expect(() => parseMockBaseUrl('https://127.0.0.1:5199')).toThrow(/http/);
    expect(() => parseMockBaseUrl('ftp://127.0.0.1:5199')).toThrow(/http/);
  });

  test('其它主机（含看似本机的域名与 IPv6）拒绝', () => {
    for (const raw of [
      'http://example.com:5199',
      'http://localhost.evil.com:5199',
      'http://127.0.0.1.evil.com:5199',
      'http://127.0.0.2:5199',
      'http://0.0.0.0:5199',
      'http://[::1]:5199',
    ]) {
      expect(() => parseMockBaseUrl(raw), raw).toThrow(/localhost 或 127\.0\.0\.1/);
    }
  });

  test('没有端口拒绝（含默认端口写法）', () => {
    expect(() => parseMockBaseUrl('http://localhost')).toThrow(/端口/);
    expect(() => parseMockBaseUrl('http://127.0.0.1/')).toThrow(/端口/);
    expect(() => parseMockBaseUrl('http://127.0.0.1:80')).toThrow(/端口/);
  });

  test('凭据拒绝', () => {
    expect(() => parseMockBaseUrl('http://user:pass@127.0.0.1:5199')).toThrow(/凭据/);
    expect(() => parseMockBaseUrl('http://user@localhost:5199')).toThrow(/凭据/);
  });

  test('任何路径、查询、片段与非规范写法拒绝', () => {
    for (const raw of [
      'http://127.0.0.1:5199/x',
      'http://127.0.0.1:5199/app',
      'http://127.0.0.1:5199/app/',
      'http://127.0.0.1:5199//',
      'http://127.0.0.1:5199/?a=1',
      'http://127.0.0.1:5199?a=1',
      'http://127.0.0.1:5199?',
      'http://127.0.0.1:5199/#x',
      'http://127.0.0.1:5199#',
      ' http://127.0.0.1:5199',
      'http://127.0.0.1:5199 ',
      'http://LOCALHOST:5199',
    ]) {
      expect(() => parseMockBaseUrl(raw), raw).toThrow();
    }
  });
});
