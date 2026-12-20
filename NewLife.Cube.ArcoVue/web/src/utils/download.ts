/**
 * 浏览器文件下载：统一创建临时链接并在触发后释放 Object URL。
 */

/**
 * 触发 Blob 下载。
 *
 * @param blob 文件内容
 * @param filename 建议文件名
 */
export function triggerBlobDownload(blob: Blob, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error('Download is not available in this environment');
  }
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
}

/**
 * 通过带认证的客户端请求文件流并触发下载。
 *
 * @param client 带请求拦截器的 Axios 实例
 * @param url 文件接口地址
 * @param filename 建议文件名
 * @param config 附加请求配置
 * @returns 空 Blob 或环境不支持时拒绝
 */
export async function downloadBlobRequest(
  client: { get: (url: string, config?: Record<string, unknown>) => Promise<unknown> },
  url: string,
  filename: string,
  config: Record<string, unknown> = {},
): Promise<void> {
  const res = await client.get(url, { ...config, responseType: 'blob' });
  const body = res && typeof res === 'object' && 'data' in res ? (res as { data?: unknown }).data : res;
  if (!(body instanceof Blob) || body.size === 0) throw new Error('Empty download response');
  triggerBlobDownload(body, filename);
}
