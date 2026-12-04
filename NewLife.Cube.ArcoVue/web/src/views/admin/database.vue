<template>
  <div class="admin-page">
    <div class="page-head">
      <div>
        <h2 class="page-title">{{ t('数据库') }}</h2>
        <p class="page-desc">GET /api/Admin/Db · tables / entities / diff · Backup / Compact</p>
      </div>
      <a-space>
        <a-button :loading="loading" @click="loadDatabases">{{ t('common.refresh') }}</a-button>
      </a-space>
    </div>

    <a-alert v-if="error" type="error" show-icon class="mb-3" :title="error" />

    <div class="db-grid">
      <a-card
        v-for="db in databases"
        :key="db.name"
        size="small"
        hoverable
        :class="['db-card', { 'db-card--active': db.name === connName }]"
        @click="select(db.name)"
      >
        <div class="db-head">
          <icon-storage class="db-icon" />
          <span class="db-name">{{ db.name }}</span>
          <a-tag size="small">{{ db.type }}</a-tag>
        </div>
        <div class="db-meta">
          <span>{{ t('表') }} {{ db.tables }}</span>
          <span>{{ t('实体') }} {{ db.entities }}</span>
          <span>{{ t('备份') }} {{ db.backups ?? 0 }}</span>
        </div>
        <div class="caption muted mono">{{ db.version || db.driver || '-' }}</div>
      </a-card>
      <a-empty v-if="!loading && !databases.length" :description="t('common.empty')" />
    </div>

    <a-card v-if="current" size="small">
      <div class="db-toolbar">
        <span class="mono caption muted">{{ current.connStr }}</span>
        <span class="spacer" />
        <a-button size="small" :loading="acting" @click="runAction('/Admin/Db/compact')">{{ t('压缩') }}</a-button>
        <a-button size="small" :loading="acting" @click="runAction('/Admin/Db/Backup')">{{ t('备份数据') }}</a-button>
        <a-button size="small" :loading="acting" @click="runAction('/Admin/Db/BackupAndCompress')">
          {{ t('备份并导出') }}
        </a-button>
        <a-button size="small" @click="downloadBackup">{{ t('下载备份') }}</a-button>
      </div>

      <a-tabs v-model:active-key="tab" type="line" @change="loadTab">
        <a-tab-pane key="tables" :title="t('表')">
          <a-table :columns="schemaColumns" :data="tables" :loading="loadingTab" :pagination="{ pageSize: 10 }" size="small" row-key="tableName" />
        </a-tab-pane>
        <a-tab-pane key="entities" :title="t('实体')">
          <a-table :columns="schemaColumns" :data="entities" :loading="loadingTab" :pagination="{ pageSize: 10 }" size="small" row-key="tableName" />
        </a-tab-pane>
        <a-tab-pane key="diff" :title="t('模型差异')">
          <a-table :columns="diffColumns" :data="diffs" :loading="loadingTab" :pagination="{ pageSize: 10 }" size="small" row-key="tableName" />
        </a-tab-pane>
      </a-tabs>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Message } from '@arco-design/web-vue';
import { IconStorage } from '@arco-design/web-vue/es/icon';
import cubeApi from '@/api';
import { t } from '@/utils/i18n';

interface DbInfo {
  name: string;
  type: string;
  connStr: string;
  version?: string;
  driver?: string;
  tables?: number;
  entities?: number;
  backups?: number;
}

interface SchemaColumn {
  name: string;
  columnName: string;
  displayName: string;
  type: string;
  length?: number;
  primaryKey?: boolean;
  nullable?: boolean;
  description?: string;
}

interface SchemaRow {
  name: string;
  tableName: string;
  displayName: string;
  count?: number;
  columnCount?: number;
}

interface DiffRow {
  name: string;
  tableName: string;
  displayName: string;
  hasEntityModel: boolean;
  extraColumnsText: string;
}

const loading = ref(false);
const error = ref('');
const databases = ref<DbInfo[]>([]);
const connName = ref('');
const tab = ref<'tables' | 'entities' | 'diff'>('tables');
const tables = ref<SchemaRow[]>([]);
const entities = ref<SchemaRow[]>([]);
const diffs = ref<DiffRow[]>([]);
const loadingTab = ref(false);
const acting = ref(false);

const current = computed(() => databases.value.find((item) => item.name === connName.value) ?? null);

function pick(row: Record<string, unknown>, names: string[]): unknown {
  for (const name of names) {
    if (name in row) return row[name];
    const hit = Object.keys(row).find((key) => key.toLowerCase() === name.toLowerCase());
    if (hit) return row[hit];
  }
  return undefined;
}

const schemaColumns = [
  { title: t('表名'), dataIndex: 'tableName', width: 220, ellipsis: true, tooltip: true },
  { title: t('显示名'), dataIndex: 'displayName', width: 160, ellipsis: true, tooltip: true },
  { title: t('字段数'), dataIndex: 'columnCount', width: 90, align: 'right' as const },
  { title: t('行数'), dataIndex: 'count', width: 110, align: 'right' as const },
];

const diffColumns = [
  { title: t('表名'), dataIndex: 'tableName', width: 220, ellipsis: true, tooltip: true },
  { title: t('显示名'), dataIndex: 'displayName', width: 160, ellipsis: true, tooltip: true },
  { title: t('实体模型'), dataIndex: 'hasEntityModel', width: 100 },
  { title: t('差异字段'), dataIndex: 'extraColumnsText', ellipsis: true, tooltip: true },
];

function normalizeSchema(payload: unknown[]): SchemaRow[] {
  return payload.map((item) => {
    const row = item as Record<string, unknown>;
    const columns = (pick(row, ['columns']) as SchemaColumn[]) ?? [];
    return {
      name: String(pick(row, ['name']) ?? ''),
      tableName: String(pick(row, ['tableName', 'name']) ?? ''),
      displayName: String(pick(row, ['displayName']) ?? ''),
      count: Number(pick(row, ['count']) ?? 0) || undefined,
      columnCount: Array.isArray(columns) ? columns.length : Number(pick(row, ['columnCount']) ?? 0) || undefined,
    };
  });
}

async function loadDatabases() {
  loading.value = true;
  error.value = '';
  try {
    const res = await cubeApi.client.get('/Admin/Db');
    const payload = (res as { data?: { data?: unknown[] } }).data?.data ?? [];
    databases.value = (Array.isArray(payload) ? payload : []).map((item) => {
      const row = item as Record<string, unknown>;
      return {
        name: String(pick(row, ['name']) ?? ''),
        type: String(pick(row, ['type']) ?? ''),
        connStr: String(pick(row, ['connStr']) ?? ''),
        version: String(pick(row, ['version']) ?? ''),
        driver: String(pick(row, ['driver']) ?? ''),
        tables: Number(pick(row, ['tables']) ?? 0) || 0,
        entities: Number(pick(row, ['entities']) ?? 0) || 0,
        backups: Number(pick(row, ['backups']) ?? 0) || 0,
      };
    });
    if (!connName.value && databases.value.length) connName.value = databases.value[0].name;
    await loadTab();
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : t('common.failed');
  } finally {
    loading.value = false;
  }
}

function select(name: string) {
  connName.value = name;
  void loadTab();
}

async function loadTab() {
  if (!connName.value) return;
  loadingTab.value = true;
  error.value = '';
  try {
    if (tab.value === 'diff') {
      const res = await cubeApi.client.get('/Admin/Db/diff', { params: { name: connName.value } });
      const payload = (res as { data?: { data?: unknown[] } }).data?.data ?? [];
      diffs.value = (Array.isArray(payload) ? payload : []).map((item) => {
        const row = item as Record<string, unknown>;
        const extra = (pick(row, ['extraColumns']) as string[]) ?? [];
        return {
          name: String(pick(row, ['name']) ?? ''),
          tableName: String(pick(row, ['tableName']) ?? ''),
          displayName: String(pick(row, ['displayName']) ?? ''),
          hasEntityModel: !!pick(row, ['hasEntityModel']),
          extraColumnsText: extra.map(String).join(', '),
        };
      });
      return;
    }
    const url = tab.value === 'tables' ? '/Admin/Db/tables' : '/Admin/Db/entities';
    const res = await cubeApi.client.get(url, { params: { name: connName.value } });
    const payload = (res as { data?: { data?: unknown[] } }).data?.data ?? [];
    const data = normalizeSchema(Array.isArray(payload) ? payload : []);
    if (tab.value === 'tables') tables.value = data;
    else entities.value = data;
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : t('common.failed');
  } finally {
    loadingTab.value = false;
  }
}

async function runAction(path: string) {
  acting.value = true;
  try {
    await cubeApi.client.post(path, null, { params: { name: connName.value } });
    Message.success(t('common.success'));
    await loadDatabases();
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('common.failed'));
  } finally {
    acting.value = false;
  }
}

async function downloadBackup() {
  try {
    const res = await cubeApi.client.get('/Admin/Db/Download', { params: { name: connName.value }, responseType: 'blob' });
    const payload = res as unknown as { data?: unknown };
    const blob = res instanceof Blob ? res : payload?.data instanceof Blob ? payload.data : null;
    if (!blob) throw new Error(t('common.failed'));
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${connName.value}_backup.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('common.failed'));
  }
}

onMounted(loadDatabases);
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

.db-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 12px;
  margin-bottom: 12px;
}

.db-card {
  cursor: pointer;
}

.db-card--active {
  border-color: var(--cube-brand);
}

.db-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.db-icon {
  color: var(--cube-brand);
}

.db-name {
  font-weight: 600;
}

.db-meta {
  display: flex;
  gap: 12px;
  margin: 8px 0 4px;
  color: var(--cube-text-2);
  font-size: var(--cube-fs-caption);
}

.db-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.spacer {
  flex: 1;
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
