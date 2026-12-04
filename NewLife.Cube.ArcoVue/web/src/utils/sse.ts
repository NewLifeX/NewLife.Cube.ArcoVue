/**
 * SSE 文本解析与重连退避（纯函数，便于单测）。
 *
 * 通知流的 `parseNotifySse` 与 AI 流共用同一套事件格式（event / id / data）。
 */

/** 解析后的 SSE 事件 */
export interface SseEvent {
  /** 事件名，缺省 message */
  event: string;
  /** data 载荷（多行已拼接） */
  data: string;
  /** 事件编号 */
  id?: string;
}

/**
 * 逐块解析 SSE 文本缓冲。
 *
 * @param buffer 上次未消费完的缓冲
 * @param chunk 新到达的文本
 * @returns 新缓冲与本次解析出的事件
 */
export function parseNotifySse(buffer: string, chunk: string): { buffer: string; events: SseEvent[] } {
  const merged = (buffer || '') + (chunk || '');
  const blocks = merged.split(/\n\n/);
  const rest = blocks.pop() ?? '';
  const events: SseEvent[] = [];
  for (const block of blocks) {
    let event = 'message';
    let data = '';
    let id: string | undefined;
    for (const line of block.split('\n')) {
      const text = line.trim();
      if (!text || text.startsWith(':')) continue;
      if (text.startsWith('event:')) event = text.substring(6).trim();
      else if (text.startsWith('data:')) data += text.substring(5).trim();
      else if (text.startsWith('id:')) id = text.substring(3).trim();
    }
    if (data) events.push({ event, data, id });
  }
  return { buffer: rest, events };
}

/**
 * 指数退避：1s、2s、4s… 上限 maxBackoff，附带最多 300ms 抖动。
 *
 * @param attempt 第几次重连（从 0 开始）
 * @param maxBackoff 最大退避（毫秒）
 * @returns 等待毫秒数
 */
export function backoffDelay(attempt: number, maxBackoff = 30000): number {
  const base = Math.min(1000 * 2 ** Math.max(0, attempt), maxBackoff);
  return base + Math.floor(Math.random() * 300);
}
