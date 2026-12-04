<template>
  <div class="admin-page">
    <div class="page-head">
      <div>
        <h2 class="page-title">{{ t('值集') }}</h2>
        <p class="page-desc">{{ t('值集提示') }}</p>
      </div>
      <a-space wrap>
        <a-input
          v-model="keyword"
          :placeholder="t('common.search')"
          allow-clear
          style="width: 200px"
          @press-enter="reload"
        />
        <a-button :loading="loading" @click="reload">{{ t('common.refresh') }}</a-button>
        <a-button type="primary" @click="openAdd">{{ t('common.add') }}</a-button>
      </a-space>
    </div>

    <a-alert v-if="error" type="error" show-icon class="mb-3" :title="error" />

    <a-card size="small">
      <a-table
        :columns="columns"
        :data="rows"
        :loading="loading"
        :pagination="pagination"
        size="small"
        row-key="lovCode"
        :bordered="{ cell: true }"
        @page-change="onPage"
      >
        <template #code="{ record }">
          <span class="mono">{{ record.lovCode }}</span>
        </template>
        <template #type="{ record }">
          <a-tag size="small" :color="record.type === 'LIST' ? 'arcoblue' : 'green'">{{ record.type }}</a-tag>
        </template>
        <template #enabled="{ record }">
          <a-tag size="small" :color="record.enabled ? 'green' : 'gray'">
            {{ record.enabled ? t('common.yes') : t('common.no') }}
          </a-tag>
        </template>
        <template #operations="{ record }">
          <a-space size="mini">
            <a-link @click="openEdit(record)">{{ t('common.edit') }}</a-link>
            <a-popconfirm :content="`${record.lovCode} · ${t('common.confirm')}?`" @ok="remove(record)">
              <a-link status="danger">{{ t('common.delete') }}</a-link>
            </a-popconfirm>
          </a-space>
        </template>
        <template #empty>
          <a-empty :description="t('暂无值集')" />
        </template>
      </a-table>
    </a-card>

    <a-modal
      v-model:visible="editorVisible"
      :title="editing ? t('common.edit') : t('common.add')"
      :width="560"
      :ok-loading="saving"
      :on-before-ok="save"
    >
      <a-alert v-if="editorError" type="error" show-icon class="mb-3" :title="editorError" />
      <a-form :model="form" layout="vertical">
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item field="lovCode" :label="t('值集编码')" required>
              <a-input v-model="form.lovCode" :disabled="editing" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item field="name" :label="t('名称')" required>
              <a-input v-model="form.name" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item field="type" :label="t('类型')">
              <a-select v-model="form.type">
                <a-option value="ENUM">ENUM</a-option>
                <a-option value="LIST">LIST</a-option>
              </a-select>
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item field="enabled" :label="t('启用')">
              <a-switch v-model="form.enabled" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item field="valueField" :label="t('取值字段')">
              <a-input v-model="form.valueField" placeholder="value" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item field="labelField" :label="t('显示字段')">
              <a-input v-model="form.labelField" placeholder="name" />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item field="remark" :label="t('备注')">
              <a-textarea v-model="form.remark" :auto-size="{ minRows: 2, maxRows: 4 }" />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { Message } from '@arco-design/web-vue';
import cubeApi from '@/api';
import { t } from '@/utils/i18n';

interface LovRow {
  lovCode: string;
  name: string;
  type: string;
  valueField?: string;
  labelField?: string;
  source?: string;
  enabled?: boolean;
  remark?: string;
  updateTime?: string;
}

const loading = ref(false);
const saving = ref(false);
const error = ref('');
const editorError = ref('');
const keyword = ref('');
const rows = ref<LovRow[]>([]);
const page = reactive({ pageIndex: 1, pageSize: 20, totalCount: 0 });
const editorVisible = ref(false);
const editing = ref(false);
const form = reactive({
  lovCode: '',
  name: '',
  type: 'ENUM',
  valueField: '',
  labelField: '',
  enabled: true,
  remark: '',
});

const pagination = computed(() => ({
  current: page.pageIndex,
  pageSize: page.pageSize,
  total: page.totalCount,
  showTotal: true,
  showPageSize: false,
}));

const columns = [
  { title: t('值集编码'), dataIndex: 'lovCode', slotName: 'code', width: 200 },
  { title: t('名称'), dataIndex: 'name', width: 160 },
  { title: t('类型'), dataIndex: 'type', slotName: 'type', width: 90 },
  { title: t('取值字段'), dataIndex: 'valueField', width: 110 },
  { title: t('显示字段'), dataIndex: 'labelField', width: 110 },
  { title: t('启用'), dataIndex: 'enabled', slotName: 'enabled', width: 80 },
  { title: t('修改时间'), dataIndex: 'updateTime', width: 170 },
  { title: t('操作'), dataIndex: 'operations', slotName: 'operations', width: 130 },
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
    const res = await cubeApi.client.get('/api/Admin/Lov', {
      params: { pageIndex: page.pageIndex, pageSize: page.pageSize, Q: keyword.value || undefined },
    });
    const payload = (res as { data?: { data?: unknown[]; page?: { totalCount?: number } } }).data ?? {};
    const list = (payload.data ?? []) as Record<string, unknown>[];
    rows.value = list.map((row) => ({
      lovCode: String(pick(row, 'lovCode') ?? ''),
      name: String(pick(row, 'name') ?? ''),
      type: String(pick(row, 'type') ?? ''),
      valueField: String(pick(row, 'valueField') ?? ''),
      labelField: String(pick(row, 'labelField') ?? ''),
      source: String(pick(row, 'source') ?? ''),
      enabled: !!pick(row, 'enabled'),
      remark: String(pick(row, 'remark') ?? ''),
      updateTime: String(pick(row, 'updateTime') ?? ''),
    }));
    page.totalCount = Number(payload.page?.totalCount ?? rows.value.length) || rows.value.length;
  } catch (ex) {
    rows.value = [];
    error.value = ex instanceof Error ? ex.message : t('common.failed');
  } finally {
    loading.value = false;
  }
}

function onPage(value: number) {
  page.pageIndex = value;
  void reload();
}

function resetForm() {
  form.lovCode = '';
  form.name = '';
  form.type = 'ENUM';
  form.valueField = '';
  form.labelField = '';
  form.enabled = true;
  form.remark = '';
  editorError.value = '';
}

function openAdd() {
  editing.value = false;
  resetForm();
  editorVisible.value = true;
}

function openEdit(row: LovRow) {
  editing.value = true;
  form.lovCode = row.lovCode;
  form.name = row.name;
  form.type = row.type || 'ENUM';
  form.valueField = row.valueField ?? '';
  form.labelField = row.labelField ?? '';
  form.enabled = row.enabled !== false;
  form.remark = row.remark ?? '';
  editorError.value = '';
  editorVisible.value = true;
}

async function save(): Promise<boolean> {
  if (!form.lovCode.trim() || !form.name.trim()) {
    editorError.value = t('值集必填提示');
    return false;
  }
  saving.value = true;
  editorError.value = '';
  try {
    const body = {
      lovCode: form.lovCode.trim(),
      name: form.name.trim(),
      type: form.type,
      valueField: form.valueField || null,
      labelField: form.labelField || null,
      enabled: form.enabled,
      remark: form.remark || null,
    };
    if (editing.value) {
      await cubeApi.client.put(`/api/Admin/Lov/${encodeURIComponent(form.lovCode)}`, { ...body, id: form.lovCode });
    } else {
      await cubeApi.client.post('/api/Admin/Lov', body);
    }
    editorVisible.value = false;
    Message.success(t('common.success'));
    await reload();
    return true;
  } catch (ex) {
    editorError.value = ex instanceof Error ? ex.message : t('common.failed');
    return false;
  } finally {
    saving.value = false;
  }
}

async function remove(row: LovRow) {
  try {
    await cubeApi.client.delete(`/api/Admin/Lov/${encodeURIComponent(row.lovCode)}`);
    Message.success(t('common.success'));
    await reload();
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

.mono {
  font-family: var(--cube-font-mono);
}
</style>
