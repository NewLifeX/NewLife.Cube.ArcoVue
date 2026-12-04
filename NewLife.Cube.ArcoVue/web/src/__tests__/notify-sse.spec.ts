import { describe, expect, it } from 'vitest';
import { backoffDelay, parseNotifySse } from '@/utils/sse';

describe('通知 SSE 解析与退避', () => {
  it('解析事件名、编号与数据', () => {
    const text = 'id: 100\nevent: notification\ndata: {"id":100,"title":"新消息"}\n\n';
    const parsed = parseNotifySse('', text);
    expect(parsed.events).toHaveLength(1);
    expect(parsed.events[0].event).toBe('notification');
    expect(parsed.events[0].id).toBe('100');
    expect(JSON.parse(parsed.events[0].data).title).toBe('新消息');
    expect(parsed.buffer).toBe('');
  });

  it('半包数据保留在缓冲中', () => {
    const first = parseNotifySse('', 'event: count\ndata: {"count":3}');
    expect(first.events).toHaveLength(0);
    const second = parseNotifySse(first.buffer, '\n\n');
    expect(second.events).toHaveLength(1);
    expect(second.events[0].event).toBe('count');
  });

  it('忽略心跳注释行', () => {
    const parsed = parseNotifySse('', ': ping\n\n');
    expect(parsed.events).toHaveLength(0);
  });

  it('退避按指数增长且不超过上限', () => {
    expect(backoffDelay(0, 30000)).toBeGreaterThanOrEqual(1000);
    expect(backoffDelay(0, 30000)).toBeLessThan(1400);
    expect(backoffDelay(1, 30000)).toBeGreaterThanOrEqual(2000);
    expect(backoffDelay(10, 30000)).toBeLessThanOrEqual(30300);
  });
});
