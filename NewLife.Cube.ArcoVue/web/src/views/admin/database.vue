<template>
  <div class="admin-page">
    <div class="page-head">
      <div>
        <h2 class="page-title">{{ t('数据库') }}</h2>
        <p class="page-desc">{{ t('数据库连接、表与实体结构、模型差异、压缩备份及表结构下载。') }}</p>
      </div>
      <a-button :loading="loading" @click="loadDatabases">{{ t('common.refresh') }}</a-button>
    </div>

    <a-alert v-if="error" type="error" show-icon class="mb-3" :title="error" />

    <a-card :bordered="false" class="mb-3">
      <template #title>{{ t('数据库连接') }}</template>
      <a-table
        :columns="dbColumns"
        :data="databases"
        :loading="loading"
        :pagination="false"
        :scroll="{ x: 1180 }"
        size="small"
        row-key="name"
      >
        <template #connStr="{ record }">
          <div class="conn-cell">
            <span class="conn-text">{{ record.connStr || '-' }}</span>
            <a-link v-if="record.connStr" class="conn-more" @click="showConnection(record)">{{ t('查看') }}</a-link>
          </div>
        </template>
        <template #entities="{ record }">
          <a-link @click="openSchema('entities', record.name)">{{ record.entities }}</a-link>
        </template>
        <template #tables="{ record }">
          <a-link @click="openSchema('tables', record.name)">{{ record.tables }}</a-link>
        </template>
        <template #actions="{ record }">
          <a-space size="mini" wrap>
            <a-button type="text" size="mini" @click="openDiff(record.name)">{{ t('查看差异') }}</a-button>
            <a-button type="text" size="mini" :loading="acting === record.name + ':compact'" @click="compact(record.name)">
              {{ t('压缩') }}
            </a-button>
            <a-button type="text" size="mini" :loading="acting === record.name + ':backup'" @click="backup(record.name, false)">
              {{ t('备份数据') }}
            </a-button>
            <a-button type="text" size="mini" :loading="acting === record.name + ':compress'" @click="backup(record.name, true)">
              {{ t('备份并下载') }}
            </a-button>
            <a-button type="text" size="mini" :loading="acting === record.name + ':download'" @click="downloadSchema(record.name)">
              {{ t('下载表结构') }}
            </a-button>
          </a-space>
        </template>
      </a-table>
    </a-card>

    <!-- 连接信息详情：连接串由服务端脱敏，页面展示完整脱敏值 -->
    <a-modal v-model:visible="connVisible" :title="`${t('连接信息')} - ${connRow?.name ?? ''}`" :width="680" :footer="false">
      <a-descriptions :column="1" bordered size="small" :data="connItems" />
      <p class="muted conn-note">{{ t('连接串由服务端按受保护密钥脱敏，页面只显示脱敏后的完整值。') }}</p>
      <div class="modal-foot">
        <a-button @click="connVisible = false">{{ t('关闭') }}</a-button>
      </div>
    </a-modal>

    <!-- 表结构 / 实体结构：默认折叠并支持过滤 -->
    <a-modal
      v-model:visible="schemaVisible"
      :title="schemaMode === 'tables' ? t('表结构') : t('实体结构')"
      :width="'80%'"
      top="6vh"
      :footer="false"
      unmount-on-close
    >
      <a-spin :loading="schemaLoading" style="width: 100%">
        <a-empty v-if="!schemaLoading && !schemas.length" :description="t('common.empty')" />
        <a-input
          v-if="schemas.length > 8"
          v-model="schemaFilter"
          class="schema-filter"
          :placeholder="t('筛选表或实体')"
          allow-clear
        />
        <a-collapse v-model:active-key="openedSchemas">
          <a-collapse-item
            v-for="item in filteredSchemas"
            :key="item.tableName"
            :header="`${item.displayName || item.name} (${item.tableName}) [${item.count}]`"
          >
            <a-table
              :columns="schemaColumns"
              :data="item.columns"
              :pagination="false"
              :scroll="{ x: 760 }"
              size="small"
              :bordered="{ cell: true }"
            >
              <template #precision="{ record }">{{ precisionText(record) }}</template>
              <template #keyFlag="{ record }">{{ columnFlag(record) }}</template>
              <template #nullable="{ record }">{{ record.nullable ? '' : 'N' }}</template>
            </a-table>
          </a-collapse-item>
        </a-collapse>
        <div class="modal-foot">
          <a-button @click="schemaVisible = false">{{ t('关闭') }}</a-button>
        </div>
      </a-spin>
    </a-modal>

    <!-- 模型差异 -->
    <a-modal v-model:visible="diffVisible" :title="t('模型差异')" :width="'70%'" top="6vh" :footer="false" unmount-on-close>
      <a-spin :loading="diffLoading" style="width: 100%">
        <a-empty v-if="!diffLoading && !diffs.length" :description="t('没有模型差异')" />
        <div v-for="item in diffs" :key="item.tableName" class="diff-item">
          <h3 class="schema-title">
            {{ item.name }} <span class="muted">({{ item.tableName }})</span>
            <a-tag v-if="!item.hasEntityModel" size="small" color="orange">{{ t('无实体模型') }}</a-tag>
          </h3>
          <p class="diff-columns">{{ t('差异字段') }}：{{ item.extraColumns.join(', ') || '-' }}</p>
          <pre class="diff-xml">{{ item.xmlFragment }}</pre>
        </div>
        <div class="modal-foot">
          <a-button @click="diffVisible = false">{{ t('关闭') }}</a-button>
        </div>
      </a-spin>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Message, Modal } from '@arco-design/web-vue';
import cubeApi from '@/api';
import { t } from '@/utils/i18n';
import { triggerBlobDownload } from '@/utils/download';
import {
  columnFlag,
  normalizeDbList,
  normalizeDiffList,
  normalizeSchemaList,
  precisionText,
  type DbDiffView,
  type DbItemView,
  type DbSchemaTableView,
} from '@/utils/dbSchema';

const loading = ref(false);
const error = ref('');
const databases = ref<DbItemView[]>([]);
const acting = ref('');

const connVisible = ref(false);
const connRow = ref<DbItemView | null>(null);
const connItems = computed(() => [
  { label: t('类型'), value: connRow.value?.typeName || connRow.value?.type || '-' },
  { label: t('版本'), value: connRow.value?.version || '-' },
  { label: t('驱动'), value: connRow.value?.driver || '-' },
  { label: t('驱动版本'), value: connRow.value?.driverVersion || '-' },
  { label: t('连接串'), value: connRow.value?.connStr || '-' },
]);

const schemaVisible = ref(false);
const schemaLoading = ref(false);
const schemaMode = ref<'tables' | 'entities'>('tables');
const schemas = ref<DbSchemaTableView[]>([]);
const schemaFilter = ref('');
const openedSchemas = ref<string[]>([]);

const diffVisible = ref(false);
const diffLoading = ref(false);
const diffs = ref<DbDiffView[]>([]);

const dbColumns = computed(() => [
  { title: t('名称'), dataIndex: 'name', width: 140, ellipsis: true, tooltip: true },
  { title: t('连接串'), dataIndex: 'connStr', slotName: 'connStr', width: 420 },
  { title: t('类型'), dataIndex: 'typeName', width: 110 },
  { title: t('版本'), dataIndex: 'version', width: 150, ellipsis: true, tooltip: true },
  { title: t('驱动'), dataIndex: 'driver', width: 160, ellipsis: true, tooltip: true },
  { title: t('驱动版本'), dataIndex: 'driverVersion', width: 120 },
  { title: t('实体'), dataIndex: 'entities', slotName: 'entities', width: 80, align: 'center' as const },
  { title: t('表'), dataIndex: 'tables', slotName: 'tables', width: 80, align: 'center' as const },
  { title: t('备份'), dataIndex: 'backups', width: 80, align: 'center' as const },
  { title: t('操作'), dataIndex: 'actions', slotName: 'actions', width: 420, fixed: 'right' as const },
]);

const schemaColumns = [
  { title: t('字段名'), dataIndex: 'name', width: 150, ellipsis: true, tooltip: true },
  { title: t('显示名'), dataIndex: 'displayName', width: 140, ellipsis: true, tooltip: true },
  { title: t('类型'), dataIndex: 'type', width: 110 },
  { title: t('长度'), dataIndex: 'length', width: 76, align: 'center' as const },
  { title: t('精度'), dataIndex: 'precision', slotName: 'precision', width: 104, align: 'center' as const },
  { title: t('键'), dataIndex: 'keyFlag', slotName: 'keyFlag', width: 64, align: 'center' as const },
  { title: t('可空'), dataIndex: 'nullable', slotName: 'nullable', width: 64, align: 'center' as const },
  { title: t('说明'), dataIndex: 'description', width: 180, ellipsis: true, tooltip: true },
];

const filteredSchemas = computed(() => {
  const keyword = schemaFilter.value.trim().toLowerCase();
  if (!keyword) return schemas.value;
  return schemas.value.filter(
    (item) =>
      item.name.toLowerCase().includes(keyword) ||
      item.tableName.toLowerCase().includes(keyword) ||
      item.displayName.toLowerCase().includes(keyword),
  );
});

function showConnection(row: DbItemView) {
  connRow.value = row;
  connVisible.value = true;
}

async function loadDatabases() {
  loading.value = true;
  error.value = '';
  try {
    const res = await cubeApi.client.get('/api/Admin/Db');
    databases.value = normalizeDbList(res.data);
  } catch (ex) {
    databases.value = [];
    error.value = ex instanceof Error ? ex.message : t('common.failed');
  } finally {
    loading.value = false;
  }
}

async function openSchema(mode: 'tables' | 'entities', name: string) {
  schemaMode.value = mode;
  schemaVisible.value = true;
  schemaLoading.value = true;
  schemaFilter.value = '';
  openedSchemas.value = [];
  schemas.value = [];
  error.value = '';
  try {
    const res = await cubeApi.client.get(`/api/Admin/Db/${mode}`, { params: { name } });
    schemas.value = normalizeSchemaList(res.data);
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : t('common.failed');
  } finally {
    schemaLoading.value = false;
  }
}

async function openDiff(name: string) {
  diffVisible.value = true;
  diffLoading.value = true;
  diffs.value = [];
  try {
    const res = await cubeApi.client.get('/api/Admin/Db/diff', { params: { name } });
    diffs.value = normalizeDiffList(res.data);
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : t('common.failed');
  } finally {
    diffLoading.value = false;
  }
}

function confirmAction(title: string, content: string, run: () => Promise<void>) {
  Modal.confirm({
    title,
    content,
    okText: t('确定'),
    cancelText: t('取消'),
    onBeforeOk: async () => {
      try {
        await run();
        return true;
      } catch (ex) {
        Message.error(ex instanceof Error ? ex.message : t('common.failed'));
        return false;
      }
    },
  });
}

function compact(name: string) {
  if (acting.value) return;
  confirmAction(t('压缩数据库'), t('确认压缩数据库「{0}」？', name), async () => {
    acting.value = `${name}:compact`;
    try {
      await cubeApi.client.post('/api/Admin/Db/compact', null, { params: { name } });
      Message.success(t('压缩完成'));
      await loadDatabases();
    } finally {
      acting.value = '';
    }
  });
}

function backup(name: string, compress: boolean) {
  if (acting.value) return;
  const run = async () => {
    acting.value = `${name}:${compress ? 'compress' : 'backup'}`;
    try {
      if (compress) {
        await downloadBlob(`/api/Admin/Db/BackupAndDownload`, { name }, `${name}_${dateStamp()}.zip`);
        Message.success(t('备份已下载'));
      } else {
        await cubeApi.client.post('/api/Admin/Db/Backup', null, { params: { name } });
        Message.success(t('备份成功'));
      }
      await loadDatabases();
    } finally {
      acting.value = '';
    }
  };
  if (compress) confirmAction(t('备份并下载'), t('将备份数据库「{0}」并生成 zip 下载，确认继续？', name), run);
  else void run().catch((ex) => Message.error(ex instanceof Error ? ex.message : t('common.failed')));
}

async function downloadSchema(name: string) {
  if (acting.value) return;
  acting.value = `${name}:download`;
  try {
    await downloadBlob('/api/Admin/Db/Download', { name }, `${name}.xml`);
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('common.failed'));
  } finally {
    acting.value = '';
  }
}

async function downloadBlob(url: string, params: Record<string, unknown>, filename: string) {
  const res = await cubeApi.client.get(url, { params, responseType: 'blob' });
  const body = res && typeof res === 'object' && 'data' in res ? (res as { data?: unknown }).data : res;
  if (!(body instanceof Blob) || body.size === 0) throw new Error(t('下载内容为空'));
  triggerBlobDownload(body, filename);
}

function dateStamp(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
}

onMounted(loadDatabases);
</script>

<style scoped>
.admin-page {
  padding: 0 4px 16px;
}
.page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.page-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: var(--color-text-1);
}
.page-desc {
  margin: 4px 0 0;
  color: var(--color-text-3);
  font-size: 12px;
}
.mb-3 {
  margin-bottom: 12px;
}
.conn-cell {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
}
.conn-text {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
}
.conn-more {
  flex: none;
  font-size: 12px;
  white-space: nowrap;
}
.muted {
  color: var(--color-text-3);
  font-size: 12px;
  font-weight: 400;
}
.conn-note {
  margin: 10px 0 0;
}
.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 14px;
}
.schema-filter {
  margin-bottom: 12px;
}
.schema-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-1);
}
.diff-item + .diff-item {
  margin-top: 16px;
}
.diff-columns {
  margin: 0 0 8px;
  font-size: 13px;
  color: var(--color-text-2);
}
.diff-xml {
  margin: 0;
  padding: 12px;
  max-height: 280px;
  overflow: auto;
  border-radius: 4px;
  background: var(--color-fill-2);
  font-size: 12px;
  line-height: 1.6;
}
@media (max-width: 767px) {
  .admin-page {
    padding: 0 8px 8px;
  }
  .page-head {
    flex-direction: column;
    gap: 8px;
  }
}
</style>
