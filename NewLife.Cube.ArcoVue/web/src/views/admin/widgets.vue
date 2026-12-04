<template>
  <div class="admin-page">
    <div class="page-head">
      <div>
        <h2 class="page-title">{{ t('工作台部件') }}</h2>
        <p class="page-desc">GET /api/Cube/Widget · POST Enable / SaveGroupOrder / SaveGroupItemOrder</p>
      </div>
      <a-space>
        <a-button :loading="loading" @click="reload">{{ t('common.refresh') }}</a-button>
        <a-button type="primary" :loading="saving" @click="saveGroupOrder">{{ t('common.save') }}</a-button>
      </a-space>
    </div>

    <a-alert v-if="error" type="error" show-icon class="mb-3" :title="error" />

    <div class="widget-layout">
      <a-card size="small" :title="t('部件')">
        <a-table :columns="columns" :data="widgets" :loading="loading" :pagination="false" size="small" row-key="name">
          <template #title="{ record }">
            <span class="widget-title">{{ record.title || record.name }}</span>
            <div class="caption muted mono">{{ record.name }}</div>
          </template>
          <template #enable="{ record }">
            <a-switch :model-value="record.enable" size="small" @change="(value: string | number | boolean) => toggle(record, !!value)" />
          </template>
          <template #adminOnly="{ record }">
            <a-tag v-if="record.adminOnly" size="small" color="orange">{{ t('管理员专用') }}</a-tag>
          </template>
          <template #empty>
            <a-empty :description="t('common.empty')" />
          </template>
        </a-table>
      </a-card>

      <a-card size="small" :title="t('分组顺序')">
        <a-space direction="vertical" :size="8" style="width: 100%">
          <a-textarea v-model="groupOrderText" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="Group1,Group2" />
          <div class="caption muted">{{ t('分组顺序提示') }}</div>
          <a-divider />
          <div v-for="(names, group) in itemOrder" :key="group" class="item-order">
            <div class="item-order-head">
              <span class="strong">{{ group }}</span>
              <a-link @click="saveItemOrder(String(group), names)">{{ t('common.save') }}</a-link>
            </div>
            <a-input v-model="itemOrder[group]" size="small" placeholder="WidgetA,WidgetB" />
          </div>
        </a-space>
      </a-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { Message } from '@arco-design/web-vue';
import cubeApi from '@/api';
import { t } from '@/utils/i18n';

interface WidgetRow {
  name: string;
  title: string;
  icon?: string;
  category?: string;
  cols?: number;
  enable: boolean;
  adminOnly?: boolean;
}

const loading = ref(false);
const saving = ref(false);
const error = ref('');
const widgets = ref<WidgetRow[]>([]);
const groupOrderText = ref('');
const itemOrder = ref<Record<string, string>>({});

const columns = [
  { title: t('部件'), dataIndex: 'title', slotName: 'title', width: 220 },
  { title: t('部件分组'), dataIndex: 'category', width: 120 },
  { title: t('网格'), dataIndex: 'cols', width: 70, align: 'right' as const },
  { title: t('启用'), dataIndex: 'enable', slotName: 'enable', width: 90, align: 'center' as const },
  { title: t('管理员专用'), dataIndex: 'adminOnly', slotName: 'adminOnly', width: 100 },
];

function pick(row: Record<string, unknown>, name: string): unknown {
  if (name in row) return row[name];
  const hit = Object.keys(row).find((key) => key.toLowerCase() === name.toLowerCase());
  return hit ? row[hit] : undefined;
}

async function reload() {
  loading.value = true;
  error.value = '';
  try {
    const res = await cubeApi.client.get('/Cube/Widget');
    const payload = (res as { data?: { data?: Record<string, unknown> } }).data?.data ?? {};
    const list = ((payload.widgets as unknown[]) ?? []) as Record<string, unknown>[];
    widgets.value = list.map((row) => ({
      name: String(pick(row, 'name') ?? ''),
      title: String(pick(row, 'title') ?? ''),
      icon: String(pick(row, 'icon') ?? ''),
      category: String(pick(row, 'category') ?? ''),
      cols: Number(pick(row, 'cols') ?? 0) || undefined,
      enable: pick(row, 'enable') !== false,
      adminOnly: !!pick(row, 'adminOnly'),
    }));
    groupOrderText.value = (((payload.groupOrder as unknown[]) ?? []).map(String) || []).join(',');
    const items = (payload.groupItems as Record<string, unknown>) ?? {};
    const next: Record<string, string> = {};
    for (const [key, value] of Object.entries(items)) next[key] = ((value as unknown[]) ?? []).map(String).join(',');
    itemOrder.value = next;
  } catch (ex) {
    widgets.value = [];
    error.value = ex instanceof Error ? ex.message : t('common.failed');
  } finally {
    loading.value = false;
  }
}

async function toggle(row: WidgetRow, enable: boolean) {
  try {
    await cubeApi.client.post('/Cube/Widget/Enable', null, { params: { name: row.name, enable } });
    row.enable = enable;
    Message.success(t('common.success'));
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('common.failed'));
  }
}

async function saveGroupOrder() {
  saving.value = true;
  try {
    await cubeApi.client.post('/Cube/Widget/SaveGroupOrder', null, { params: { groups: groupOrderText.value } });
    Message.success(t('common.success'));
    await reload();
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('common.failed'));
  } finally {
    saving.value = false;
  }
}

async function saveItemOrder(group: string, names: string) {
  try {
    await cubeApi.client.post('/Cube/Widget/SaveGroupItemOrder', null, { params: { group, names } });
    Message.success(t('common.success'));
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('common.failed'));
  }
}

onMounted(reload);
</script>

<style scoped>
.admin-page {
  padding: 0 4px 16px;
}

.page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 12px;
}

.page-desc {
  margin: 4px 0 0;
  color: var(--cube-text-3);
  font-size: var(--cube-fs-caption);
}

.mb-3 {
  margin-bottom: 12px;
}

.widget-layout {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
  gap: 16px;
}

@media (max-width: 959px) {
  .widget-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

.widget-title {
  font-weight: 500;
}

.strong {
  font-weight: 600;
}

.item-order {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 8px;
}

.item-order-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.caption {
  font-size: var(--cube-fs-caption);
}

.muted {
  color: var(--cube-text-3);
}

.mono {
  font-family: var(--cube-font-mono);
}
</style>
