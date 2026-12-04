<template>
  <a-popover v-model:visible="open" trigger="click" position="br" :content-style="{ padding: 0, width: '360px' }">
    <a-badge :count="count" :max-count="99" :dot="count === 0">
      <a-button type="text" :title="t('layout.notify')" :aria-label="t('layout.notify')" @click="refresh">
        <template #icon><icon-notification /></template>
      </a-button>
    </a-badge>

    <template #content>
      <div class="bell-panel">
        <div class="bell-header">
          <span class="bell-title">{{ t('notify.title') }}</span>
          <a-space size="small">
            <a-link :disabled="!recent.length" @click="readAll">{{ t('notify.bell.readAll') }}</a-link>
            <a-link @click="goAll">{{ t('notify.bell.viewAll') }}</a-link>
          </a-space>
        </div>

        <div v-if="recent.length" class="bell-list">
          <div v-for="item in recent" :key="item.id" class="bell-item" @click="openMessage(item)">
            <span class="dot" :class="'level-' + (item.level || '').toLowerCase()" />
            <div class="bell-body">
              <div class="bell-item-title">{{ item.title || t('(无标题)') }}</div>
              <div class="bell-item-meta">
                <span>{{ categoryLabel(item.category) }}</span>
                <span>{{ formatTime(item.createTime) }}</span>
              </div>
            </div>
          </div>
        </div>
        <a-empty v-else :description="t('notify.bell.empty')" class="bell-empty" />

        <div class="bell-footer">
          <span :class="['stream-status', status]">{{ streamText }}</span>
          <a-link @click="refresh">{{ t('common.refresh') }}</a-link>
        </div>
      </div>
    </template>
  </a-popover>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Message } from '@arco-design/web-vue';
import { IconNotification } from '@arco-design/web-vue/es/icon';
import {
  fetchRecent,
  fetchUnreadCount,
  markAllRead,
  markRead,
  NOTIFY_CATEGORIES,
  type NotifyMessage,
} from '@/utils/notify';
import { createNotifyStream, type NotifyStreamHandle, type NotifyStreamStatus } from '@/utils/notifyStream';
import { t } from '@/utils/i18n';

const router = useRouter();
const open = ref(false);
const count = ref(0);
const recent = ref<NotifyMessage[]>([]);
const status = ref<NotifyStreamStatus>('idle');

let stream: NotifyStreamHandle | null = null;
let countTimer: ReturnType<typeof setInterval> | null = null;
let available = false;

const streamText = computed(() => {
  if (status.value === 'connected') return t('notify.stream.connected');
  if (status.value === 'reconnecting') return t('notify.stream.reconnecting');
  return '';
});

function categoryLabel(category?: string): string {
  const hit = NOTIFY_CATEGORIES.find((item) => item.key.toLowerCase() === (category ?? '').toLowerCase());
  return hit?.label || category || '';
}

function formatTime(value?: string): string {
  if (!value) return '';
  const text = String(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})/.exec(text);
  if (!match) return text;
  return `${match[1]}-${match[2]}-${match[3]} ${match[4]}:${match[5]}`;
}

async function refresh() {
  try {
    const [number, list] = await Promise.all([fetchUnreadCount(), fetchRecent(5)]);
    count.value = number;
    recent.value = list;
    available = true;
  } catch {
    // 未登录或网络异常时铃铛保持静默
    available = false;
  }
}

async function readAll() {
  try {
    await markAllRead();
    count.value = 0;
    recent.value = [];
    Message.success(t('notify.bell.readAll'));
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('操作失败'));
  }
}

async function openMessage(item: NotifyMessage) {
  try {
    if (!item.read) {
      await markRead(item);
      item.read = true;
      count.value = Math.max(0, count.value - 1);
      recent.value = recent.value.filter((row) => row.id !== item.id);
    }
  } catch {
    /* 已读失败不影响跳转 */
  }
  open.value = false;
  if (item.link) void router.push(item.link);
  else goAll();
}

function goAll() {
  open.value = false;
  void router.push('/notify');
}

function onIncoming(message: NotifyMessage) {
  if (!message?.id) return;
  const exists = recent.value.some((item) => item.id === message.id);
  if (exists) return;
  recent.value = [message, ...recent.value].slice(0, 5);
  if (!message.read) count.value += 1;
  Message.info({ content: message.title || t('notify.title'), duration: 4000, closable: true });
}

/** 未读数轮询兜底：SSE 断开时保持角标可用 */
function startCountPolling() {
  if (countTimer) return;
  countTimer = setInterval(() => {
    if (document.hidden || status.value === 'connected') return;
    void fetchUnreadCount()
      .then((value) => (count.value = value))
      .catch(() => undefined);
  }, 60_000);
}

onMounted(async () => {
  await refresh();
  if (!available) return;
  stream = createNotifyStream({
    onNotification: onIncoming,
    onCount: (value) => (count.value = value),
    onStatus: (value) => (status.value = value),
  });
  await stream.start();
  startCountPolling();
});

onBeforeUnmount(() => {
  stream?.stop();
  if (countTimer) clearInterval(countTimer);
  countTimer = null;
});
</script>

<style scoped>
.bell-panel {
  display: flex;
  flex-direction: column;
}
.bell-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  border-bottom: 1px solid var(--color-border-2);
}
.bell-title {
  font-weight: 600;
}
.bell-list {
  max-height: 320px;
  overflow-y: auto;
}
.bell-item {
  display: flex;
  gap: 8px;
  padding: 10px 14px;
  cursor: pointer;
  border-bottom: 1px solid var(--color-border-1);
}
.bell-item:hover {
  background: var(--color-fill-2);
}
.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  margin-top: 7px;
  background: rgb(var(--primary-6));
  flex: none;
}
.dot.level-warning {
  background: rgb(var(--warning-6));
}
.dot.level-error {
  background: rgb(var(--danger-6));
}
.bell-body {
  flex: 1;
  min-width: 0;
}
.bell-item-title {
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bell-item-meta {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--color-text-3);
  margin-top: 2px;
}
.bell-empty {
  padding: 24px 0;
}
.bell-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 14px;
  border-top: 1px solid var(--color-border-2);
  font-size: 11px;
  color: var(--color-text-3);
}
.stream-status.connected {
  color: rgb(var(--success-6));
}
.stream-status.reconnecting {
  color: rgb(var(--warning-6));
}
</style>
