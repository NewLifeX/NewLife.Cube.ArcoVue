/**
 * 通知实时流（F-03）。
 *
 * 协议：`POST /Notify/StreamTicket` 取一次性票据 → `GET /Notify/Stream?ticket=&lastId=`。
 * EventSource 不能携带 Authorization，因此令牌不进 URL：票据 60 秒有效、只用于本次连接。
 * 断线指数退避重连；SSE 不可用时按 60 秒轮询 `/Notify/Incremental` 兜底；页面隐藏时暂停。
 */
import { fetchIncremental, fetchStreamTicket, type NotifyMessage } from '@/utils/notify';
import { backoffDelay } from '@/utils/sse';

/** 连接状态 */
export type NotifyStreamStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'stopped';

/** 把后端模型（可能是 PascalCase）归一为页面使用的 camelCase */
function normalizeStreamMessage(raw: Record<string, unknown>): NotifyMessage {
  const pick = (key: string) => raw[key] ?? raw[key.charAt(0).toUpperCase() + key.slice(1)];
  return {
    id: String(pick('id') ?? ''),
    bizId: String(pick('bizId') ?? ''),
    shared: Boolean(pick('shared')),
    title: String(pick('title') ?? ''),
    content: String(pick('content') ?? ''),
    category: String(pick('category') ?? ''),
    level: String(pick('level') ?? ''),
    link: String(pick('link') ?? ''),
    read: Boolean(pick('read')),
    readTime: String(pick('readTime') ?? ''),
    handled: Boolean(pick('handled')),
    handledTime: String(pick('handledTime') ?? ''),
    createTime: String(pick('createTime') ?? ''),
  };
}

/** 选项 */
export interface NotifyStreamOptions {
  /** 收到新消息 */
  onNotification?: (message: NotifyMessage) => void;
  /** 未读数变化 */
  onCount?: (count: number) => void;
  /** 连接状态变化 */
  onStatus?: (status: NotifyStreamStatus) => void;
  /** 轮询兜底间隔（毫秒），默认 60s */
  pollInterval?: number;
  /** 最大退避（毫秒），默认 30s */
  maxBackoff?: number;
}

/** 流控制句柄 */
export interface NotifyStreamHandle {
  start: () => Promise<void>;
  stop: () => void;
  status: () => NotifyStreamStatus;
}

/**
 * 创建通知实时流。
 *
 * @param options 回调与间隔配置
 * @returns 控制句柄
 */
export function createNotifyStream(options: NotifyStreamOptions = {}): NotifyStreamHandle {
  const pollInterval = options.pollInterval ?? 60_000;
  const maxBackoff = options.maxBackoff ?? 30_000;

  let source: EventSource | null = null;
  let stopped = true;
  let attempt = 0;
  let lastId: string | number = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let current: NotifyStreamStatus = 'idle';

  const setStatus = (status: NotifyStreamStatus) => {
    current = status;
    options.onStatus?.(status);
  };

  const clearReconnect = () => {
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = null;
  };

  const closeSource = () => {
    source?.close();
    source = null;
  };

  const isNewer = (id: string) => {
    const current = String(lastId);
    return id.length > current.length || (id.length === current.length && id > current);
  };

  const startPolling = () => {
    if (pollTimer) return;
    pollTimer = setInterval(() => void poll(), pollInterval);
  };

  const stopPolling = () => {
    if (!pollTimer) return;
    clearInterval(pollTimer);
    pollTimer = null;
  };

  const poll = async () => {
    if (stopped || document.hidden) return;
    try {
      const list = await fetchIncremental(lastId);
      for (const item of list) {
        if (isNewer(item.id)) lastId = item.id;
        options.onNotification?.(item);
      }
    } catch {
      // 轮询失败保持静默，下次继续
    }
  };

  const connect = async () => {
    if (stopped) return;
    setStatus(attempt === 0 ? 'connecting' : 'reconnecting');
    try {
      const info = await fetchStreamTicket();
      const ticket = info?.ticket ?? '';
      if (!ticket) throw new Error('stream ticket unavailable');
      const url = `/Notify/Stream?ticket=${encodeURIComponent(ticket)}&lastId=${lastId}`;
      closeSource();
      const es = new EventSource(url);
      source = es;

      es.addEventListener('notification', (event: MessageEvent) => {
        try {
          const raw = JSON.parse(String(event.data)) as Record<string, unknown>;
          const message = normalizeStreamMessage(raw);
          if (message.id && isNewer(message.id)) lastId = message.id;
          options.onNotification?.(message);
        } catch {
          /* 非法载荷忽略 */
        }
      });
      es.addEventListener('count', (event: MessageEvent) => {
        try {
          const payload = JSON.parse(String(event.data)) as { count?: number };
          options.onCount?.(Number(payload?.count ?? 0));
        } catch {
          /* ignore */
        }
      });
      es.onopen = () => {
        attempt = 0;
        setStatus('connected');
        stopPolling();
      };
      es.onerror = () => {
        if (stopped) return;
        closeSource();
        setStatus('reconnecting');
        startPolling();
        scheduleReconnect();
      };
    } catch {
      setStatus('reconnecting');
      startPolling();
      scheduleReconnect();
    }
  };

  const scheduleReconnect = () => {
    if (stopped) return;
    clearReconnect();
    const delay = backoffDelay(attempt, maxBackoff);
    attempt += 1;
    reconnectTimer = setTimeout(() => void connect(), delay);
  };

  const onVisibility = () => {
    if (stopped) return;
    if (document.hidden) {
      closeSource();
      stopPolling();
      setStatus('idle');
    } else {
      attempt = 0;
      void connect();
    }
  };

  return {
    async start() {
      if (!stopped) return;
      stopped = false;
      if (typeof EventSource === 'undefined') {
        // 浏览器不支持 SSE 时退化为轮询
        setStatus('connected');
        startPolling();
        return;
      }
      document.addEventListener('visibilitychange', onVisibility);
      await connect();
    },
    stop() {
      stopped = true;
      clearReconnect();
      closeSource();
      stopPolling();
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
      setStatus('stopped');
    },
    status: () => current,
  };
}
