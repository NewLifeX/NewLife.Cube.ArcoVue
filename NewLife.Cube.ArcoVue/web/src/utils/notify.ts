/**
 * 站内消息（通知）接口封装。
 *
 * 共享包未封装 `/Notify/*`，这里按现有端点用 `cubeApi.client` 直连：
 * 未读数、最近消息、分页列表、详情、已读/全部已读、处理、删除、增量、偏好与设备。
 */
import cubeApi from '@/api';
import type { ApiResponse } from '@newlifex/cube';
import { t } from '@/utils/i18n';

/** 站内消息条目（字段与后端 NotifyController.ToItem 对齐） */
export interface NotifyMessage {
  id: string;
  bizId?: string;
  shared?: boolean;
  title: string;
  content?: string;
  category?: string;
  level?: string;
  link?: string;
  read?: boolean;
  readTime?: string;
  readChannel?: string;
  handled?: boolean;
  handledBy?: string;
  handledTime?: string;
  createTime?: string;
}

/** 分页结果 */
export interface NotifyPage {
  pageIndex: number;
  pageSize: number;
  totalCount: number;
  items: NotifyMessage[];
}

/** 通知偏好（分类 × 渠道） */
export interface NotifyPreference {
  category: string;
  channels: string;
}

/** 查询参数 */
export interface NotifyQuery {
  pageIndex?: number;
  pageSize?: number;
  category?: string;
  read?: boolean;
  start?: string;
  end?: string;
  key?: string;
}

/** 渠道常量（与后端 NotificationChannels 对齐） */
export const NOTIFY_CHANNELS: Array<{ key: string; label: string }> = [
  { key: 'InApp', label: t('站内') },
  { key: 'Mail', label: t('邮件') },
  { key: 'Sms', label: t('短信') },
  { key: 'DingTalk', label: t('钉钉') },
  { key: 'WeCom', label: t('企业微信') },
  { key: 'AppPush', label: t('App 推送') },
];

/** 分类常量（后端 Preferences 的固定分类） */
export const NOTIFY_CATEGORIES: Array<{ key: string; label: string }> = [
  { key: 'System', label: t('系统') },
  { key: 'Business', label: t('业务') },
  { key: 'Security', label: t('安全') },
  { key: 'Task', label: t('任务') },
  { key: 'Marketing', label: t('运营') },
];

/** 统一拆信封：code!=0 抛错，便于页面统一 catch 提示 */
function unwrap<T>(res: { data?: ApiResponse<T> } | ApiResponse<T>): T {
  const envelope = (res as { data?: ApiResponse<T> }).data && (res as { data?: ApiResponse<T> }).data!.code !== undefined
    ? (res as { data: ApiResponse<T> }).data
    : (res as ApiResponse<T>);
  if (!envelope) return undefined as T;
  if (envelope.code !== 0) throw new Error(envelope.message || 'Notify request failed');
  return envelope.data as T;
}

/** 未读数 */
export async function fetchUnreadCount(): Promise<number> {
  const res = await cubeApi.client.get<ApiResponse<{ count: number }>>('/Notify/Count');
  return Number(unwrap(res)?.count ?? 0);
}

/** 最近未读（铃铛下拉） */
export async function fetchRecent(size = 5): Promise<NotifyMessage[]> {
  const res = await cubeApi.client.get<ApiResponse<NotifyMessage[]>>('/Notify/Recent', { params: { size } });
  return unwrap(res) ?? [];
}

/** 分页列表 */
export async function fetchMessages(query: NotifyQuery): Promise<NotifyPage> {
  const params: Record<string, unknown> = {};
  if (query.pageIndex) params.pageIndex = query.pageIndex;
  if (query.pageSize) params.pageSize = query.pageSize;
  if (query.category) params.category = query.category;
  if (query.read !== undefined) params.read = query.read;
  if (query.start) params.start = query.start;
  if (query.end) params.end = query.end;
  if (query.key) params.key = query.key;
  const res = await cubeApi.client.get<ApiResponse<NotifyPage>>('/Notify/List', { params });
  const page = unwrap(res);
  return {
    pageIndex: Number(page?.pageIndex ?? query.pageIndex ?? 1),
    pageSize: Number(page?.pageSize ?? query.pageSize ?? 20),
    totalCount: Number(page?.totalCount ?? 0),
    items: page?.items ?? [],
  };
}

/** 详情 */
export async function fetchDetail(id: string | number): Promise<NotifyMessage | null> {
  const res = await cubeApi.client.get<ApiResponse<NotifyMessage>>('/Notify/Detail', { params: { id } });
  return unwrap(res) ?? null;
}

/** 标记已读（团队共享消息会同步全组） */
export async function markRead(message: { id?: string | number; bizId?: string }): Promise<void> {
  await cubeApi.client.post<ApiResponse<unknown>>('/Notify/Read', {
    id: message.id ?? 0,
    bizId: message.bizId ?? '',
    channel: 'InApp',
  });
}

/** 全部已读 */
export async function markAllRead(): Promise<number> {
  const res = await cubeApi.client.post<ApiResponse<{ count: number }>>('/Notify/ReadAll');
  return Number(unwrap(res)?.count ?? 0);
}

/** 处理（同意/驳回等结果文本） */
export async function handleMessage(message: { id?: string | number; bizId?: string }, result: string): Promise<void> {
  await cubeApi.client.post<ApiResponse<unknown>>('/Notify/Handle', {
    bizId: message.bizId ?? '',
    result,
  });
}

/** 删除 */
export async function deleteMessage(message: { id?: string | number; bizId?: string }): Promise<void> {
  await cubeApi.client.post<ApiResponse<unknown>>('/Notify/Delete', {
    id: message.id ?? 0,
    bizId: message.bizId ?? '',
  });
}

/** 增量拉取（SSE 断线兜底） */
export async function fetchIncremental(lastId: string | number, size = 20): Promise<NotifyMessage[]> {
  const res = await cubeApi.client.get<ApiResponse<NotifyMessage[]>>('/Notify/Incremental', {
    params: { lastId, size },
  });
  return unwrap(res) ?? [];
}

/** 签发 SSE 一次性票据（令牌不进 URL） */
export async function fetchStreamTicket(): Promise<{ ticket: string; expiresIn: number } | null> {
  const res = await cubeApi.client.post<ApiResponse<{ ticket: string; expiresIn: number }>>('/Notify/StreamTicket');
  return unwrap(res) ?? null;
}

/** 读取偏好 */
export async function fetchPreferences(): Promise<NotifyPreference[]> {
  const res = await cubeApi.client.get<ApiResponse<NotifyPreference[]>>('/Notify/Preferences');
  return unwrap(res) ?? [];
}

/** 保存偏好 */
export async function savePreferences(category: string, channels: string): Promise<void> {
  await cubeApi.client.post<ApiResponse<unknown>>('/Notify/SavePreferences', { category, channels });
}

/** 注册设备 */
export async function registerDevice(token: string, platform: string): Promise<void> {
  await cubeApi.client.post<ApiResponse<unknown>>('/Notify/RegisterDevice', { token, platform });
}

/** 注销设备 */
export async function unregisterDevice(token: string): Promise<number> {
  const res = await cubeApi.client.post<ApiResponse<{ count: number }>>('/Notify/UnregisterDevice', { token });
  return Number(unwrap(res)?.count ?? 0);
}

/** 已读/处理状态文本 */
export function notifyStatusText(message: NotifyMessage): string {
  if (message.handled) return t('已处理');
  if (message.read) return t('已读');
  return t('未读');
}
