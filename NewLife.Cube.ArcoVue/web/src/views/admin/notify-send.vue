<template>
  <div class="admin-page">
    <div class="page-head">
      <div>
        <h2 class="page-title">{{ t('通知发送') }}</h2>
        <p class="page-desc">POST /api/Admin/NotificationSend/Send · Templates · Records</p>
      </div>
    </div>

    <a-alert v-if="error" type="error" show-icon class="mb-3" :title="error" />

    <a-card size="small">
      <a-tabs v-model:active-key="tab" type="line">
        <a-tab-pane key="send" :title="t('common.add')">
          <a-form :model="sendForm" layout="vertical">
            <a-row :gutter="16">
              <a-col :xs="24" :sm="12">
                <a-form-item field="title" :label="t('标题')" required>
                  <a-input v-model="sendForm.title" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item field="bizId" :label="t('业务编号')">
                  <a-input v-model="sendForm.bizId" :placeholder="t('业务编号提示')" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item field="category" :label="t('notify.category')">
                  <a-select v-model="sendForm.category">
                    <a-option v-for="item in categoryOptions" :key="item.value" :value="item.value">{{ item.label }}</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item field="channels" :label="t('渠道')">
                  <a-select v-model="sendForm.channels" multiple>
                    <a-option v-for="item in channelOptions" :key="item.value" :value="item.value">{{ item.label }}</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item field="userIds" :label="t('收件人')">
                  <a-input v-model="sendForm.userIds" :placeholder="t('收件人提示')" />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item field="scope" :label="t('notify.category')">
                  <a-space>
                    <a-checkbox v-model="sendForm.toAdmins">{{ t('系统管理员') }}</a-checkbox>
                    <a-checkbox v-model="sendForm.all">{{ t('全体用户') }}</a-checkbox>
                  </a-space>
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item field="level" :label="t('级别')">
                  <a-select v-model="sendForm.level">
                    <a-option v-for="item in levelOptions" :key="item" :value="item">{{ item }}</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item field="templateCode" :label="t('模板编码')">
                  <a-input v-model="sendForm.templateCode" :placeholder="t('可选')" />
                </a-form-item>
              </a-col>
              <a-col :span="24">
                <a-form-item field="content" :label="t('内容')">
                  <a-textarea v-model="sendForm.content" :auto-size="{ minRows: 3, maxRows: 6 }" :placeholder="t('发送内容提示')" />
                </a-form-item>
              </a-col>
              <a-col :span="24">
                <a-form-item field="link" :label="t('链接')">
                  <a-input v-model="sendForm.link" :placeholder="t('链接提示')" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-space>
              <a-button type="primary" :loading="sending" @click="send">{{ t('通知发送') }}</a-button>
              <a-button @click="resetForm">{{ t('common.reset') }}</a-button>
            </a-space>
          </a-form>
        </a-tab-pane>

        <a-tab-pane key="templates" :title="t('模板')">
          <div class="tab-actions">
            <a-button size="small" type="primary" @click="openTemplate">{{ t('common.add') }}</a-button>
          </div>
          <a-table :columns="templateColumns" :data="templates" :loading="loadingTemplates" :pagination="false" size="small" row-key="code">
            <template #operations="{ record }">
              <a-space size="mini">
                <a-link @click="editTemplate(record)">{{ t('common.edit') }}</a-link>
                <a-popconfirm :content="`${record.code} · ${t('common.confirm')}?`" @ok="removeTemplate(record)">
                  <a-link status="danger">{{ t('common.delete') }}</a-link>
                </a-popconfirm>
              </a-space>
            </template>
            <template #empty>
              <a-empty :description="t('common.empty')" />
            </template>
          </a-table>
        </a-tab-pane>

        <a-tab-pane key="records" :title="t('发送记录')">
          <a-table
            :columns="recordColumns"
            :data="records"
            :loading="loadingRecords"
            :pagination="recordPagination"
            size="small"
            row-key="id"
            :scroll="{ x: 1100 }"
            @page-change="onRecordPage"
          >
            <template #success="{ record }">
              <a-tag size="small" :color="record.success ? 'green' : 'red'">
                {{ record.success ? t('成功') : t('失败') }}
              </a-tag>
            </template>
            <template #operations="{ record }">
              <a-link v-if="String(record.channel ?? '').toLowerCase() !== 'inapp'" @click="retry(record)">
                {{ t('common.retry') }}
              </a-link>
            </template>
            <template #empty>
              <a-empty :description="t('common.empty')" />
            </template>
          </a-table>
        </a-tab-pane>
      </a-tabs>
    </a-card>

    <a-modal
      v-model:visible="templateVisible"
      :title="t('模板')"
      :width="620"
      :ok-loading="savingTemplate"
      :on-before-ok="saveTemplate"
    >
      <a-form :model="tplForm" layout="vertical">
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item field="code" :label="t('模板编码')" required><a-input v-model="tplForm.code" /></a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item field="title" :label="t('标题')"><a-input v-model="tplForm.title" /></a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item field="content" :label="t('站内内容')">
              <a-textarea v-model="tplForm.content" :auto-size="{ minRows: 2, maxRows: 4 }" />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item field="smsContent" :label="t('短信内容')">
              <a-textarea v-model="tplForm.smsContent" :auto-size="{ minRows: 2, maxRows: 3 }" />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item field="pushContent" :label="t('推送内容')">
              <a-textarea v-model="tplForm.pushContent" :auto-size="{ minRows: 2, maxRows: 3 }" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item field="link" :label="t('链接')"><a-input v-model="tplForm.link" /></a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item field="channels" :label="t('默认渠道')">
              <a-input v-model="tplForm.channels" placeholder="InApp,Mail" />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { Message } from '@arco-design/web-vue';
import cubeApi from '@/api';
import { NOTIFY_CATEGORIES, NOTIFY_CHANNELS } from '@/utils/notify';
import { t } from '@/utils/i18n';

interface SendForm {
  title: string;
  bizId: string;
  category: string;
  level: string;
  channels: string[];
  userIds: string;
  toAdmins: boolean;
  all: boolean;
  templateCode: string;
  content: string;
  link: string;
}

const tab = ref<'send' | 'templates' | 'records'>('send');
const sending = ref(false);
const error = ref('');

const sendForm = reactive<SendForm>({
  title: '',
  bizId: '',
  category: 'Business',
  level: 'Info',
  channels: ['InApp'],
  userIds: '',
  toAdmins: false,
  all: false,
  templateCode: '',
  content: '',
  link: '',
});

const categoryOptions = NOTIFY_CATEGORIES.map((item) => ({ label: item.label, value: item.key }));
const channelOptions = NOTIFY_CHANNELS.map((item) => ({ label: item.label, value: item.key }));
const levelOptions = ['Info', 'Success', 'Warning', 'Error', 'Urgent'];

function resetForm() {
  Object.assign(sendForm, {
    title: '',
    bizId: '',
    category: 'Business',
    level: 'Info',
    channels: ['InApp'],
    userIds: '',
    toAdmins: false,
    all: false,
    templateCode: '',
    content: '',
    link: '',
  });
  error.value = '';
}

async function send() {
  if (!sendForm.title.trim()) {
    Message.warning(t('请先填写标题'));
    return;
  }
  const userIds = sendForm.userIds
    .split(',')
    .map((item) => Number(item.trim()))
    .filter((item) => Number.isFinite(item) && item > 0);
  sending.value = true;
  error.value = '';
  try {
    const res = await cubeApi.client.post('/Admin/NotificationSend/Send', {
      Title: sendForm.title,
      BizId: sendForm.bizId || null,
      Category: sendForm.category,
      Level: sendForm.level,
      Channels: sendForm.channels,
      UserIds: userIds.length ? userIds : null,
      ToAdmins: sendForm.toAdmins,
      All: sendForm.all,
      TemplateCode: sendForm.templateCode || null,
      Content: sendForm.content || null,
      Link: sendForm.link || null,
    });
    const data = (res as { data?: { data?: unknown } }).data?.data;
    Message.success(`${t('common.success')} ${JSON.stringify(data ?? {})}`);
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : t('common.failed');
  } finally {
    sending.value = false;
  }
}

// ── 模板 ──
interface TemplateForm {
  code: string;
  title: string;
  content: string;
  smsContent: string;
  pushContent: string;
  link: string;
  channels: string;
}

const templates = ref<Record<string, unknown>[]>([]);
const loadingTemplates = ref(false);
const templateVisible = ref(false);
const savingTemplate = ref(false);
const tplForm = reactive<TemplateForm>({ code: '', title: '', content: '', smsContent: '', pushContent: '', link: '', channels: '' });

const templateColumns = [
  { title: t('模板编码'), dataIndex: 'code', width: 160 },
  { title: t('标题'), dataIndex: 'title', width: 180 },
  { title: t('渠道'), dataIndex: 'channels', width: 140 },
  { title: t('链接'), dataIndex: 'link', ellipsis: true, tooltip: true },
  { title: t('操作'), dataIndex: 'operations', slotName: 'operations', width: 130 },
];

function pick(row: Record<string, unknown>, name: string): unknown {
  if (name in row) return row[name];
  const hit = Object.keys(row).find((key) => key.toLowerCase() === name.toLowerCase());
  return hit ? row[hit] : undefined;
}

async function loadTemplates() {
  loadingTemplates.value = true;
  try {
    const res = await cubeApi.client.get('/Admin/NotificationSend/Templates');
    const payload = (res as { data?: { data?: unknown[] } }).data?.data ?? [];
    templates.value = (Array.isArray(payload) ? payload : []) as Record<string, unknown>[];
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('common.failed'));
  } finally {
    loadingTemplates.value = false;
  }
}

function openTemplate() {
  Object.assign(tplForm, { code: '', title: '', content: '', smsContent: '', pushContent: '', link: '', channels: '' });
  templateVisible.value = true;
}

function editTemplate(row: Record<string, unknown>) {
  Object.assign(tplForm, {
    code: String(pick(row, 'code') ?? ''),
    title: String(pick(row, 'title') ?? ''),
    content: String(pick(row, 'content') ?? ''),
    smsContent: String(pick(row, 'smsContent') ?? ''),
    pushContent: String(pick(row, 'pushContent') ?? ''),
    link: String(pick(row, 'link') ?? ''),
    channels: String(pick(row, 'channels') ?? ''),
  });
  templateVisible.value = true;
}

async function saveTemplate(): Promise<boolean> {
  if (!tplForm.code.trim()) {
    Message.warning(t('请先填写模板编码'));
    return false;
  }
  savingTemplate.value = true;
  try {
    await cubeApi.client.post('/Admin/NotificationSend/SaveTemplate', {
      Code: tplForm.code,
      Title: tplForm.title,
      Content: tplForm.content,
      SmsContent: tplForm.smsContent,
      PushContent: tplForm.pushContent,
      Link: tplForm.link,
      Channels: tplForm.channels,
    });
    templateVisible.value = false;
    Message.success(t('common.success'));
    await loadTemplates();
    return true;
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('common.failed'));
    return false;
  } finally {
    savingTemplate.value = false;
  }
}

async function removeTemplate(row: Record<string, unknown>) {
  try {
    await cubeApi.client.post('/Admin/NotificationSend/DeleteTemplate', null, {
      params: { code: pick(row, 'code') },
    });
    Message.success(t('common.success'));
    await loadTemplates();
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('common.failed'));
  }
}

// ── 记录 ──
const records = ref<Record<string, unknown>[]>([]);
const loadingRecords = ref(false);
const recordPage = reactive({ pageIndex: 1, pageSize: 20, totalCount: 0 });
const recordPagination = computed(() => ({
  current: recordPage.pageIndex,
  pageSize: recordPage.pageSize,
  total: recordPage.totalCount,
  showTotal: true,
  showPageSize: false,
}));

const recordColumns = [
  { title: 'ID', dataIndex: 'id', width: 90 },
  { title: t('业务编号'), dataIndex: 'bizId', width: 150 },
  { title: t('渠道'), dataIndex: 'channel', width: 90 },
  { title: t('标题'), dataIndex: 'title', width: 180, ellipsis: true, tooltip: true },
  { title: t('notify.status'), dataIndex: 'success', slotName: 'success', width: 100 },
  { title: t('已读'), dataIndex: 'read', width: 70 },
  { title: t('尝试次数'), dataIndex: 'attempts', width: 80, align: 'right' as const },
  { title: t('结果'), dataIndex: 'result', ellipsis: true, tooltip: true },
  { title: t('创建时间'), dataIndex: 'createTime', width: 170 },
  { title: t('操作'), dataIndex: 'operations', slotName: 'operations', width: 90, fixed: 'right' as const },
];

async function loadRecords() {
  loadingRecords.value = true;
  try {
    const res = await cubeApi.client.get('/Admin/NotificationSend/Records', {
      params: { pageIndex: recordPage.pageIndex, pageSize: recordPage.pageSize },
    });
    const payload = (res as { data?: { data?: Record<string, unknown> } }).data?.data ?? {};
    records.value = ((payload.items as unknown[]) ?? []) as Record<string, unknown>[];
    recordPage.totalCount = Number(payload.totalCount ?? records.value.length) || records.value.length;
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('common.failed'));
  } finally {
    loadingRecords.value = false;
  }
}

function onRecordPage(value: number) {
  recordPage.pageIndex = value;
  void loadRecords();
}

async function retry(row: Record<string, unknown>) {
  try {
    await cubeApi.client.post('/Admin/NotificationSend/Retry', null, { params: { id: pick(row, 'id') } });
    Message.success(t('common.success'));
    await loadRecords();
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('common.failed'));
  }
}

watch(tab, (value) => {
  if (value === 'templates') void loadTemplates();
  if (value === 'records') void loadRecords();
});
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

.tab-actions {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 8px;
}
</style>
