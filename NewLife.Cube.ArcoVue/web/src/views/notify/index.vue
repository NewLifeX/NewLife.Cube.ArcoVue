<template>
  <div class="notify-page">
    <header class="notify-head">
      <div class="notify-head__main">
        <span class="notify-head__icon"><icon-notification /></span>
        <div>
          <h2 class="notify-head__title">{{ t('notify.title') }}</h2>
          <p class="notify-head__sub">
            {{ t('共 {0} 条', total) }} · {{ t('notify.unread') }} {{ unread }}
            <span :class="['stream', streamStatus]">{{ streamText }}</span>
          </p>
        </div>
      </div>
      <a-space wrap>
        <a-button size="small" :loading="loading" @click="refresh">
          <template #icon><icon-refresh /></template>
          {{ t('common.refresh') }}
        </a-button>
        <a-button size="small" :disabled="!unread" @click="readAll">{{ t('notify.bell.readAll') }}</a-button>
        <a-button size="small" type="primary" @click="openPreferences('preferences')">
          <template #icon><icon-settings /></template>
          {{ t('notify.preferences') }}
        </a-button>
      </a-space>
    </header>

    <div class="notify-grid" :class="{ 'is-mobile-detail': isNarrow && !!detail }">
      <aside class="notify-pane notify-cats">
        <div class="notify-pane__hd">{{ t('notify.category') }}</div>
        <nav class="notify-cat-list" :aria-label="t('notify.category')">
          <button
            v-for="item in categoryNav"
            :key="item.key || 'all'"
            type="button"
            class="notify-cat"
            :class="{ 'is-active': category === item.key }"
            @click="selectCategory(item.key)"
          >
            <span class="notify-cat__label">{{ item.label }}</span>
            <span class="notify-cat__count" :class="{ 'is-zero': !item.count }">{{ item.count > 99 ? '99+' : item.count }}</span>
          </button>
        </nav>
        <div class="notify-cats__footer">
          <a-button long size="small" @click="openPreferences('preferences')">{{ t('notify.preferences') }}</a-button>
          <a-button long size="small" @click="openPreferences('devices')">{{ t('notify.devices') }}</a-button>
        </div>
      </aside>

      <section class="notify-pane notify-list-pane">
        <div class="notify-list-hd">
          <div class="notify-list-hd__top">
            <div>
              <div class="notify-list-hd__title">{{ currentCategoryLabel }}</div>
              <div class="notify-list-hd__sub">{{ t('共 {0} 条', total) }}</div>
            </div>
            <a-space size="mini">
              <span :class="['stream', streamStatus]">{{ streamText }}</span>
            </a-space>
          </div>

          <div class="notify-filters">
            <div class="notify-filters__row">
              <a-radio-group v-model="statusFilter" type="button" size="small" @change="search">
                <a-radio value="all">{{ t('notify.all') }}</a-radio>
                <a-radio value="unread">{{ t('notify.unread') }}</a-radio>
                <a-radio value="read">{{ t('notify.read') }}</a-radio>
                <a-radio value="handled">{{ t('notify.handled') }}</a-radio>
              </a-radio-group>
              <a-select v-model="category" size="small" :placeholder="t('notify.category')" allow-clear class="notify-filter__category" @change="search">
                <a-option v-for="item in NOTIFY_CATEGORIES" :key="item.key" :value="item.key">{{ item.label }}</a-option>
              </a-select>
            </div>
            <div class="notify-filters__row">
              <a-range-picker
                v-model="range"
                size="small"
                show-time
                value-format="YYYY-MM-DD HH:mm:ss"
                class="notify-filter__range"
                @change="search"
              />
              <a-input v-model="keyword" size="small" :placeholder="t('notify.keyword')" allow-clear class="notify-filter__key" @press-enter="search">
                <template #prefix><icon-search /></template>
              </a-input>
              <a-button size="small" type="primary" @click="search">{{ t('common.search') }}</a-button>
              <a-button size="small" @click="resetFilters">{{ t('common.reset') }}</a-button>
            </div>
          </div>
        </div>

        <div class="notify-list-body">
          <div v-if="loading && !messages.length" class="notify-loading">
            <a-spin :size="28" />
          </div>
          <a-result v-else-if="error" status="warning" :title="t('消息加载失败')" :subtitle="error">
            <template #extra>
              <a-button type="primary" @click="load">{{ t('common.retry') }}</a-button>
            </template>
          </a-result>
          <a-empty v-else-if="!messages.length" class="notify-empty" :description="t('common.empty')" />
          <div v-else class="message-list">
            <article
              v-for="item in messages"
              :key="item.id"
              class="message-item"
              :class="{ unread: !item.read, active: detail?.id === item.id }"
              role="button"
              tabindex="0"
              @click="selectMessage(item)"
              @keydown.enter.prevent="selectMessage(item)"
            >
              <span class="dot" :class="'level-' + (item.level || '').toLowerCase()" />
              <div class="message-body">
                <div class="message-title">
                  <span class="message-title__text">{{ item.title || t('(无标题)') }}</span>
                  <a-tag size="small">{{ categoryLabel(item.category) }}</a-tag>
                  <a-tag v-if="item.level" size="small" :color="levelColor(item.level)">{{ item.level }}</a-tag>
                  <a-tag v-if="item.handled" size="small" color="green">{{ t('已处理') }}</a-tag>
                </div>
                <div class="message-content">{{ item.content }}</div>
                <div class="message-meta">
                  <span>{{ formatTime(item.createTime) }}</span>
                  <a-space size="mini" @click.stop>
                    <a-link v-if="!item.read" @click.stop="read(item)">{{ t('notify.markRead') }}</a-link>
                    <a-link v-if="item.link" @click.stop="openLink(item)">{{ t('查看') }}</a-link>
                    <a-popconfirm :content="t('确认删除该消息？')" @ok="remove(item)">
                      <a-link status="danger" @click.stop>{{ t('notify.delete') }}</a-link>
                    </a-popconfirm>
                  </a-space>
                </div>
              </div>
            </article>
          </div>
        </div>

        <div v-if="total > 0" class="notify-list-ft">
          <span class="notify-list-ft__total">{{ t('共 {0} 条', total) }}</span>
          <a-pagination
            :current="pageIndex"
            :page-size="pageSize"
            :total="total"
            show-total
            show-page-size
            :page-size-options="[10, 20, 50]"
            @change="onPageChange"
            @page-size-change="onPageSizeChange"
          />
        </div>
      </section>

      <aside class="notify-pane notify-detail-pane">
        <div class="notify-detail-hd">
          <a-button v-if="isNarrow" size="mini" @click="detail = null">{{ t('返回') }}</a-button>
          <span class="notify-detail-hd__title">{{ t('消息详情') }}</span>
          <a-button size="mini" :loading="detailLoading" :disabled="!detail" @click="reloadDetail">
            <template #icon><icon-refresh /></template>
          </a-button>
        </div>
        <div class="notify-detail-body">
          <a-result v-if="detailError" status="warning" :title="t('详情加载失败')" :subtitle="detailError">
            <template #extra>
              <a-button type="primary" @click="reloadDetail">{{ t('common.retry') }}</a-button>
            </template>
          </a-result>
          <div v-else-if="!detail" class="notify-detail-empty">
            <icon-notification class="notify-detail-empty__icon" />
            <span>{{ t('选择一条消息查看详情') }}</span>
          </div>
          <template v-else>
            <div v-if="detailLoading" class="notify-detail-loading"><a-spin :size="24" /></div>
            <h3 class="notify-detail-title">{{ detail.title || t('(无标题)') }}</h3>
            <div class="notify-detail-meta">
              <a-tag size="small">{{ categoryLabel(detail.category) }}</a-tag>
              <a-tag v-if="detail.level" size="small" :color="levelColor(detail.level)">{{ detail.level }}</a-tag>
              <a-tag v-if="detail.handled" size="small" color="green">{{ t('已处理') }}</a-tag>
              <span>{{ formatTime(detail.createTime) }}</span>
            </div>
            <div class="notify-detail-divider" />
            <div v-if="renderedContent" class="notify-md" v-html="renderedContent" />
            <div v-else class="notify-detail-empty-text">{{ t('（无正文）') }}</div>
            <a-descriptions v-if="detail.bizId || (detail.handled && detail.handledTime)" :column="1" size="small" class="notify-detail-info">
              <a-descriptions-item v-if="detail.bizId" :label="t('业务编号')">{{ detail.bizId }}</a-descriptions-item>
              <a-descriptions-item v-if="detail.handled && detail.handledTime" :label="t('处理时间')">{{ formatTime(detail.handledTime) }}</a-descriptions-item>
            </a-descriptions>
          </template>
        </div>
        <div v-if="detail" class="notify-detail-actions">
          <a-button v-if="!detail.read" size="small" type="primary" @click="read(detail)">{{ t('notify.markRead') }}</a-button>
          <a-button v-if="detail.link" size="small" @click="openLink(detail)">{{ t('打开关联页面') }}</a-button>
          <a-button v-if="canHandle(detail)" size="small" @click="openHandle(detail)">{{ t('notify.handle') }}</a-button>
          <a-button v-if="canHandle(detail)" size="small" @click="handleDetail('同意')">{{ t('同意') }}</a-button>
          <a-button v-if="canHandle(detail)" size="small" status="danger" @click="handleDetail('驳回')">{{ t('驳回') }}</a-button>
          <a-popconfirm :content="t('确认删除该消息？')" @ok="remove(detail)">
            <a-button size="small" status="danger">{{ t('notify.delete') }}</a-button>
          </a-popconfirm>
        </div>
        <div class="notify-detail-ft">
          <a-button size="mini" @click="openPreferences('preferences')">{{ t('notify.preferences') }}</a-button>
          <a-button size="mini" @click="openPreferences('devices')">{{ t('notify.devices') }}</a-button>
        </div>
      </aside>
    </div>

    <!-- 通知偏好 / 移动端设备 -->
    <a-drawer v-model:visible="settingsVisible" :width="580" :footer="false">
      <template #title>{{ settingsTab === 'devices' ? t('notify.devices') : t('notify.preferences') }}</template>
      <a-tabs v-model:active-key="settingsTab">
        <a-tab-pane key="preferences" :title="t('notify.preferences')">
          <a-spin :loading="preferencesLoading" style="width: 100%">
            <a-table :columns="preferenceColumns" :data="preferences" :pagination="false" size="small">
              <template #category="{ record }">
                {{ categoryLabel(record.category) }}
              </template>
              <template #channels="{ record }">
                <a-checkbox-group :model-value="channelList(record.channels)" @change="(v: any) => setChannels(record, v)">
                  <a-checkbox v-for="channel in NOTIFY_CHANNELS" :key="channel.key" :value="channel.key">
                    {{ channel.label }}
                  </a-checkbox>
                </a-checkbox-group>
              </template>
            </a-table>
            <a-empty v-if="!preferences.length && !preferencesLoading" :description="t('common.empty')" />
          </a-spin>
        </a-tab-pane>

        <a-tab-pane key="devices" :title="t('notify.devices')">
          <a-space direction="vertical" fill>
            <a-alert type="info" show-icon :title="t('注册设备令牌后，移动端可接收推送；注销后不再推送。')" />
            <a-form :model="device" layout="inline">
              <a-form-item :label="t('设备令牌')">
                <a-input v-model="device.token" :placeholder="t('FCM/APNs 设备令牌')" style="width: 300px" allow-clear />
              </a-form-item>
              <a-form-item :label="t('平台')">
                <a-select v-model="device.platform" style="width: 140px">
                  <a-option value="Android">Android</a-option>
                  <a-option value="iOS">iOS</a-option>
                  <a-option value="HarmonyOS">HarmonyOS</a-option>
                  <a-option value="Web">Web</a-option>
                </a-select>
              </a-form-item>
              <a-form-item>
                <a-space>
                  <a-button type="primary" @click="registerDeviceAction">{{ t('注册') }}</a-button>
                  <a-button status="danger" @click="unregisterDeviceAction">{{ t('注销') }}</a-button>
                </a-space>
              </a-form-item>
            </a-form>
          </a-space>
        </a-tab-pane>
      </a-tabs>
    </a-drawer>

    <a-modal v-model:visible="handleVisible" :title="t('notify.handle')" :ok-loading="handleSaving" @ok="submitHandle">
      <a-textarea v-model="handleResult" :placeholder="t('处理结果说明（可选）')" :auto-size="{ minRows: 3, maxRows: 6 }" />
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Message } from '@arco-design/web-vue';
import { IconNotification, IconRefresh, IconSearch, IconSettings } from '@arco-design/web-vue/es/icon';
import {
  deleteMessage,
  fetchDetail,
  fetchMessages,
  fetchPreferences,
  fetchUnreadCount,
  handleMessage,
  markAllRead,
  markRead,
  registerDevice,
  savePreferences,
  unregisterDevice,
  NOTIFY_CATEGORIES,
  NOTIFY_CHANNELS,
  type NotifyMessage,
  type NotifyPreference,
} from '@/utils/notify';
import { createNotifyStream, type NotifyStreamHandle, type NotifyStreamStatus } from '@/utils/notifyStream';
import { renderAiMarkdown } from '@/utils/aiMarkdown';
import { t } from '@/utils/i18n';

const router = useRouter();

const loading = ref(false);
const error = ref('');
const messages = ref<NotifyMessage[]>([]);
const unread = ref(0);
const counts = ref<Record<string, number>>({});
const total = ref(0);
const pageIndex = ref(1);
const pageSize = ref(20);
const statusFilter = ref<'all' | 'unread' | 'read' | 'handled'>('all');
const category = ref<string | undefined>();
const keyword = ref('');
const range = ref<string[] | undefined>();

const detail = ref<NotifyMessage | null>(null);
const detailLoading = ref(false);
const detailError = ref('');
const isNarrow = ref(false);

const settingsVisible = ref(false);
const settingsTab = ref<'preferences' | 'devices'>('preferences');
const preferences = ref<NotifyPreference[]>([]);
const preferencesLoading = ref(false);
const device = reactive({ token: '', platform: 'Android' });

const handleVisible = ref(false);
const handleResult = ref('');
const handleSaving = ref(false);

const streamStatus = ref<NotifyStreamStatus>('idle');
let stream: NotifyStreamHandle | null = null;
let media: MediaQueryList | null = null;
let detailSeq = 0;

const streamText = computed(() =>
  streamStatus.value === 'connected' ? t('notify.stream.connected') : streamStatus.value === 'reconnecting' ? t('notify.stream.reconnecting') : '',
);

const categoryNav = computed(() => [
  { key: '', label: t('notify.all'), count: unread.value },
  ...NOTIFY_CATEGORIES.map((item) => ({ key: item.key, label: item.label, count: counts.value[item.key] ?? 0 })),
]);

const currentCategoryLabel = computed(() => categoryNav.value.find((item) => item.key === (category.value ?? ''))?.label || t('notify.all'));
const renderedContent = computed(() => renderAiMarkdown(detail.value?.content ?? ''));

const preferenceColumns = [
  { title: t('notify.category'), dataIndex: 'category', slotName: 'category', width: 140 },
  { title: t('渠道'), dataIndex: 'channels', slotName: 'channels' },
];

function categoryLabel(value?: string): string {
  return NOTIFY_CATEGORIES.find((item) => item.key.toLowerCase() === (value ?? '').toLowerCase())?.label || value || '-';
}

function levelColor(level: string): string | undefined {
  const text = level.toLowerCase();
  if (text.includes('error') || text.includes('high') || text.includes(t('紧急'))) return 'red';
  if (text.includes('warn') || text.includes('medium')) return 'orange';
  return 'arcoblue';
}

function formatTime(value?: string): string {
  if (!value) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(value));
  return match ? `${match[1]}-${match[2]}-${match[3]} ${match[4]}:${match[5]}:${match[6] ?? '00'}` : String(value);
}

function canHandle(item?: NotifyMessage | null): boolean {
  return !!item && !item.handled && !!item.bizId;
}

/**
 * 标记已读是"先请求后改本地状态"，列表却可能被 SSE/轮询/分类计数触发的刷新用旧数据覆盖，
 * 让刚变成已读的行又变回未读。这里记住这些 id，直到服务端真的返回已读为止。
 */
const pendingRead = new Set<string>();
function mergeRead(items: NotifyMessage[]): NotifyMessage[] {
  return items.map((item) => {
    const id = String(item.id);
    if (!pendingRead.has(id)) return item;
    if (item.read) {
      pendingRead.delete(id);
      return item;
    }
    return { ...item, read: true };
  });
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const read = statusFilter.value === 'unread' ? false : statusFilter.value === 'read' ? true : undefined;
    const page = await fetchMessages({
      pageIndex: pageIndex.value,
      pageSize: pageSize.value,
      category: category.value,
      read,
      key: keyword.value || undefined,
      start: range.value?.[0],
      end: range.value?.[1],
    });
    messages.value = statusFilter.value === 'handled' ? mergeRead(page.items.filter((item) => item.handled)) : mergeRead(page.items);
    total.value = Math.max(Number(page.totalCount) || 0, (pageIndex.value - 1) * pageSize.value + messages.value.length);
    if (detail.value) {
      const found = messages.value.find((item) => item.id === detail.value?.id);
      if (found) detail.value = { ...detail.value, ...found };
    }
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : t('消息加载失败');
    messages.value = [];
    total.value = 0;
    Message.error(error.value);
  } finally {
    loading.value = false;
  }
}

async function loadCounts() {
  try {
    const all = await fetchUnreadCount().catch(() => null);
    const entries = await Promise.all(
      NOTIFY_CATEGORIES.map(async (item) => {
        try {
          const page = await fetchMessages({ pageIndex: 1, pageSize: 1, category: item.key, read: false });
          return [item.key, Number(page.totalCount) || page.items.length] as const;
        } catch {
          return [item.key, 0] as const;
        }
      }),
    );
    counts.value = Object.fromEntries(entries);
    unread.value = all ?? entries.reduce((sum, entry) => sum + entry[1], 0);
  } catch {
    /* 计数失败不影响主体列表 */
  }
}

function refresh() {
  void load();
  void loadCounts();
}

function search() {
  pageIndex.value = 1;
  void load();
}

function resetFilters() {
  statusFilter.value = 'all';
  category.value = undefined;
  keyword.value = '';
  range.value = undefined;
  search();
}

function selectCategory(value: string) {
  category.value = value || undefined;
  detail.value = null;
  detailError.value = '';
  search();
}

function onPageChange(page: number) {
  pageIndex.value = page;
  void load();
}

function onPageSizeChange(size: number) {
  pageSize.value = size;
  pageIndex.value = 1;
  void load();
}

async function read(item: NotifyMessage) {
  try {
    pendingRead.add(String(item.id));
    await markRead(item);
    item.read = true;
    unread.value = Math.max(0, unread.value - 1);
    if (detail.value?.id === item.id) detail.value = { ...detail.value, read: true };
    void loadCounts();
  } catch (ex) {
    pendingRead.delete(String(item.id));
    Message.error(ex instanceof Error ? ex.message : t('操作失败'));
  }
}

async function readAll() {
  try {
    messages.value.forEach((item) => pendingRead.add(String(item.id)));
    await markAllRead();
    unread.value = 0;
    counts.value = Object.fromEntries(Object.keys(counts.value).map((key) => [key, 0]));
    messages.value.forEach((item) => (item.read = true));
    if (detail.value) detail.value = { ...detail.value, read: true };
    Message.success(t('notify.bell.readAll'));
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('操作失败'));
  }
}

async function remove(item: NotifyMessage) {
  try {
    await deleteMessage(item);
    messages.value = messages.value.filter((row) => row.id !== item.id);
    total.value = Math.max(0, total.value - 1);
    if (detail.value?.id === item.id) detail.value = null;
    Message.success(t('notify.delete'));
    void loadCounts();
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('删除失败'));
  }
}

async function selectMessage(item: NotifyMessage) {
  detail.value = item;
  detailError.value = '';
  detailLoading.value = true;
  const seq = ++detailSeq;
  try {
    const loaded = await fetchDetail(item.id);
    if (seq !== detailSeq) return;
    detail.value = loaded ?? item;
    if (!item.read) await read(item);
  } catch (ex) {
    if (seq === detailSeq) detailError.value = ex instanceof Error ? ex.message : t('详情加载失败');
  } finally {
    if (seq === detailSeq) detailLoading.value = false;
  }
}

function reloadDetail() {
  if (detail.value) void selectMessage(detail.value);
}

function openHandle(item: NotifyMessage) {
  detail.value = item;
  handleResult.value = '';
  handleVisible.value = true;
}

async function submitHandle() {
  const item = detail.value;
  if (!item) return;
  handleSaving.value = true;
  try {
    await handleMessage(item, handleResult.value.trim() || t('已处理'));
    detail.value = { ...item, handled: true };
    handleVisible.value = false;
    Message.success(t('已处理'));
    await load();
    await loadCounts();
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('处理失败'));
  } finally {
    handleSaving.value = false;
  }
}

async function handleDetail(result: string) {
  if (!detail.value) return;
  try {
    await handleMessage(detail.value, result);
    detail.value = { ...detail.value, handled: true };
    Message.success(t('已{0}', result));
    await load();
    await loadCounts();
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('处理失败'));
  }
}

function openLink(item: NotifyMessage) {
  if (!item.link) return;
  void router.push(item.link);
}

function openPreferences(tab: 'preferences' | 'devices' = 'preferences') {
  settingsTab.value = tab;
  settingsVisible.value = true;
  if (!preferences.value.length) void loadPreferences();
  else if (tab === 'devices') void loadPreferences();
}

// ── 偏好 ──
function channelList(channels?: string | string[]): string[] {
  if (Array.isArray(channels)) return channels.map(String);
  return (channels ?? '').split(',').map((item) => item.trim()).filter(Boolean);
}

async function setChannels(record: NotifyPreference, values: unknown) {
  const list = Array.isArray(values) ? values.map(String) : [];
  const next = list.join(',');
  record.channels = next;
  try {
    await savePreferences(record.category, next);
    Message.success(t('偏好已保存'));
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('保存失败'));
  }
}

async function loadPreferences() {
  preferencesLoading.value = true;
  try {
    preferences.value = await fetchPreferences();
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('偏好加载失败'));
  } finally {
    preferencesLoading.value = false;
  }
}

// ── 设备 ──
async function registerDeviceAction() {
  if (!device.token.trim()) {
    Message.warning(t('请输入设备令牌'));
    return;
  }
  try {
    await registerDevice(device.token.trim(), device.platform);
    Message.success(t('设备已注册'));
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('注册失败'));
  }
}

async function unregisterDeviceAction() {
  if (!device.token.trim()) {
    Message.warning(t('请输入设备令牌'));
    return;
  }
  try {
    const count = await unregisterDevice(device.token.trim());
    Message.success(t('已注销 {0} 个设备', count));
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('注销失败'));
  }
}

function onMediaChange(event: MediaQueryListEvent) {
  isNarrow.value = event.matches;
}

onMounted(async () => {
  media = window.matchMedia('(max-width: 1199px)');
  isNarrow.value = media.matches;
  media.addEventListener('change', onMediaChange);
  await load();
  await loadCounts();
  await loadPreferences();
  stream = createNotifyStream({
    onNotification: () => {
      // SSE 载荷为后端模型字段（大小写可能不同），统一回查列表，避免渲染空行
      void load();
      void loadCounts();
    },
    onCount: (count) => (unread.value = count),
    onStatus: (status) => (streamStatus.value = status),
  });
  await stream.start();
});

onBeforeUnmount(() => {
  media?.removeEventListener('change', onMediaChange);
  stream?.stop();
});
</script>

<style scoped>
.notify-page {
  padding: 0 16px 16px;
}
.notify-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 12px 0 16px;
}
.notify-head__main {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.notify-head__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: var(--border-radius-large, 8px);
  background: rgb(var(--primary-1));
  color: rgb(var(--primary-6));
  font-size: 20px;
}
.notify-head__title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.3;
}
.notify-head__sub {
  margin: 2px 0 0;
  color: var(--color-text-3);
  font-size: 12px;
}
.notify-grid {
  display: grid;
  grid-template-columns: 196px minmax(0, 1fr) 360px;
  gap: 16px;
  align-items: start;
}
.notify-pane {
  min-width: 0;
  border: 1px solid var(--color-border-1);
  border-radius: var(--border-radius-large, 8px);
  background: var(--color-bg-2);
}
.notify-cats {
  display: flex;
  flex-direction: column;
  padding: 12px;
}
.notify-pane__hd {
  padding: 4px 8px 10px;
  color: var(--color-text-3);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
}
.notify-cat-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.notify-cat {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  border: 0;
  border-radius: var(--border-radius-medium, 4px);
  background: transparent;
  color: var(--color-text-1);
  cursor: pointer;
  text-align: start;
  transition: background 0.15s;
}
.notify-cat:hover {
  background: var(--color-fill-1);
}
.notify-cat.is-active {
  background: rgb(var(--primary-1));
  color: rgb(var(--primary-6));
  font-weight: 600;
}
.notify-cat__label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.notify-cat__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--color-fill-2);
  color: var(--color-text-2);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.notify-cat__count.is-zero {
  opacity: 0.55;
}
.notify-cat.is-active .notify-cat__count {
  background: rgb(var(--primary-6));
  color: #fff;
  opacity: 1;
}
.notify-cats__footer {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--color-border-1);
}
.notify-list-pane {
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - 190px);
  min-height: 420px;
  overflow: hidden;
}
.notify-list-hd {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px 10px;
  border-bottom: 1px solid var(--color-border-1);
}
.notify-list-hd__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.notify-list-hd__title {
  font-size: 14px;
  font-weight: 600;
}
.notify-list-hd__sub {
  color: var(--color-text-3);
  font-size: 11px;
}
.notify-filters {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.notify-filters__row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.notify-filter__category {
  width: 120px;
}
.notify-filter__range {
  width: 300px;
}
.notify-filter__key {
  flex: 1 1 180px;
  min-width: 160px;
  width: 180px;
}
.notify-list-body {
  flex: 1;
  min-height: 240px;
  overflow-y: auto;
}
.notify-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px 0;
}
.notify-empty {
  padding: 32px 0;
}
.message-item {
  display: flex;
  gap: 10px;
  width: 100%;
  padding: 12px 14px;
  border-bottom: 1px solid var(--color-border-1);
  cursor: pointer;
  outline: none;
}
.message-item:hover {
  background: var(--color-fill-1);
}
.message-item:focus-visible {
  box-shadow: inset 0 0 0 2px rgb(var(--primary-4));
}
.message-item.unread {
  background: rgb(var(--primary-1) / 0.38);
}
.message-item.active {
  background: rgb(var(--primary-1));
  box-shadow: inset 3px 0 0 rgb(var(--primary-6));
}
.dot {
  width: 8px;
  height: 8px;
  margin-top: 8px;
  border-radius: 50%;
  background: var(--color-fill-4);
  flex: none;
}
.message-item.unread .dot {
  background: rgb(var(--primary-6));
}
.dot.level-warning {
  background: rgb(var(--warning-6));
}
.dot.level-error {
  background: rgb(var(--danger-6));
}
.message-body {
  flex: 1;
  min-width: 0;
}
.message-title {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.message-title__text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.message-item.unread .message-title__text {
  font-weight: 600;
}
.message-content {
  margin-top: 4px;
  color: var(--color-text-2);
  font-size: 12px;
  line-height: 1.55;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.message-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  margin-top: 6px;
  color: var(--color-text-3);
  font-size: 11px;
}
.message-meta :deep(.arco-space) {
  flex-wrap: wrap;
}
.notify-list-ft {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 14px;
  border-top: 1px solid var(--color-border-1);
}
.notify-list-ft__total {
  color: var(--color-text-3);
  font-size: 11px;
}
.notify-detail-pane {
  position: sticky;
  top: 16px;
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - 190px);
  min-height: 420px;
  overflow: hidden;
}
.notify-detail-hd {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--color-border-1);
}
.notify-detail-hd__title {
  flex: 1;
  font-size: 13px;
  font-weight: 600;
}
.notify-detail-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px;
}
.notify-detail-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 260px;
  color: var(--color-text-3);
  font-size: 12px;
}
.notify-detail-empty__icon {
  font-size: 32px;
  opacity: 0.6;
}
.notify-detail-loading {
  display: flex;
  justify-content: center;
  padding: 8px 0;
}
.notify-detail-title {
  margin: 0 0 8px;
  font-size: 17px;
  font-weight: 600;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.notify-detail-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  color: var(--color-text-3);
  font-size: 11px;
}
.notify-detail-divider {
  margin: 12px 0;
  border-top: 1px solid var(--color-border-1);
}
.notify-detail-empty-text {
  padding: 24px 0;
  color: var(--color-text-3);
  font-size: 12px;
  text-align: center;
}
.notify-detail-info {
  margin-top: 16px;
}
.notify-detail-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 12px;
  border-top: 1px solid var(--color-border-1);
}
.notify-detail-ft {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border-top: 1px solid var(--color-border-1);
}
.notify-md {
  color: var(--color-text-1);
  font-size: 13px;
  line-height: 1.75;
  overflow-wrap: anywhere;
}
.notify-md :deep(p) {
  margin: 0 0 10px;
}
.notify-md :deep(p:last-child) {
  margin-bottom: 0;
}
.notify-md :deep(h1),
.notify-md :deep(h2),
.notify-md :deep(h3) {
  margin: 12px 0 8px;
  font-weight: 600;
  line-height: 1.4;
}
.notify-md :deep(ul),
.notify-md :deep(ol) {
  margin: 0 0 10px;
  padding-inline-start: 20px;
}
.notify-md :deep(code) {
  padding: 1px 4px;
  border-radius: 2px;
  background: var(--color-fill-2);
  font-family: ui-monospace, Consolas, monospace;
  font-size: 12px;
}
.notify-md :deep(pre) {
  overflow-x: auto;
  margin: 0 0 10px;
  padding: 10px 12px;
  border-radius: var(--border-radius-medium, 4px);
  background: var(--color-fill-2);
}
.notify-md :deep(pre code) {
  padding: 0;
  background: transparent;
}
.notify-md :deep(a) {
  color: rgb(var(--primary-6));
}
.notify-md :deep(blockquote) {
  margin: 0 0 10px;
  padding-inline-start: 12px;
  border-inline-start: 3px solid rgb(var(--primary-3));
  color: var(--color-text-2);
}
.notify-md :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 10px;
}
.notify-md :deep(th),
.notify-md :deep(td) {
  padding: 6px 8px;
  border: 1px solid var(--color-border-1);
  text-align: start;
}
.stream {
  font-size: 11px;
}
.stream.connected {
  color: rgb(var(--success-6));
}
.stream.reconnecting {
  color: rgb(var(--warning-6));
}
@media (max-width: 1439px) {
  .notify-grid {
    grid-template-columns: 184px minmax(0, 1fr) 330px;
  }
  .notify-filter__range {
    width: 260px;
  }
}
@media (max-width: 1199px) {
  .notify-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .notify-cats {
    overflow-x: auto;
  }
  .notify-pane__hd,
  .notify-cats__footer {
    display: none;
  }
  .notify-cat-list {
    flex-direction: row;
    gap: 8px;
  }
  .notify-cat {
    width: auto;
    flex: none;
    padding: 6px 10px;
    border: 1px solid var(--color-border-2);
    border-radius: 999px;
  }
  .notify-list-pane,
  .notify-detail-pane {
    position: static;
    max-height: none;
    min-height: 0;
  }
  .notify-detail-pane {
    display: none;
  }
  .notify-grid.is-mobile-detail .notify-cats,
  .notify-grid.is-mobile-detail .notify-list-pane {
    display: none;
  }
  .notify-grid.is-mobile-detail .notify-detail-pane {
    display: flex;
  }
  .notify-detail-body {
    overflow-y: visible;
  }
}
@media (max-width: 767px) {
  .message-meta :deep(.arco-space) {
    display: none;
  }

  .notify-filters {
    align-items: stretch;
  }
  .notify-filter__category,
  .notify-filter__range,
  .notify-filter__key {
    width: 100%;
  }
  .notify-list-ft {
    flex-wrap: wrap;
  }
}
</style>
