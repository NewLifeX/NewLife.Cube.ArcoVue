<template>
  <div class="files-page">
    <a-card :bordered="false">
      <template #title>
        <div class="title-bar">
          <span class="title-text">{{ t('admin.files.title') }}</span>
          <a-breadcrumb>
            <a-breadcrumb-item>
              <a-link @click="openPath('')">{{ t('根目录') }}</a-link>
            </a-breadcrumb-item>
            <a-breadcrumb-item v-for="(part, index) in pathParts" :key="index">
              <a-link @click="openPath(pathParts.slice(0, index + 1).join('/'))">{{ part }}</a-link>
            </a-breadcrumb-item>
          </a-breadcrumb>
        </div>
      </template>
      <template #extra>
        <a-space wrap>
          <a-button size="small" :loading="loading" @click="load">{{ t('common.refresh') }}</a-button>
          <a-button size="small" @click="openMkdir">{{ t('admin.files.newFolder') }}</a-button>
          <a-button size="small" type="primary" @click="chooseUpload">{{ t('admin.files.upload') }}</a-button>
          <a-button v-if="clipboard" size="small" @click="paste">{{ t('admin.files.paste') }}</a-button>
          <a-button v-if="clipboard" size="small" @click="moveHere">{{ t('移动到此处') }}</a-button>
          <a-button v-if="clipboard" size="small" @click="clearClipboard">{{ t('取消复制') }}</a-button>
          <input ref="uploadInput" type="file" class="hidden-input" @change="onUpload" />
        </a-space>
      </template>

      <a-alert v-if="clipboard" class="hint" type="info" show-icon :title="t('已复制：{0}（到目标目录后点“粘贴”）', clipboard)" />
      <a-alert v-if="error" class="hint" type="error" show-icon :title="error" />

      <a-table
        :columns="columns"
        :data="items"
        :loading="loading"
        :pagination="false"
        size="small"
        row-key="fullName"
        :bordered="{ cell: true }"
      >
        <template #name="{ record }">
          <a-link v-if="record.directory" @click="openPath(record.fullName)">
            <icon-folder class="folder-icon" />
            {{ record.name }}
          </a-link>
          <span v-else>
            <icon-file class="file-icon" />
            {{ record.name }}
          </span>
        </template>
        <template #operations="{ record }">
          <a-space size="mini">
            <a-link v-if="!record.directory" @click="download(record)">{{ t('admin.files.download') }}</a-link>
            <a-link @click="openRename(record)">{{ t('admin.files.rename') }}</a-link>
            <a-link v-if="!record.directory" @click="compress(record)">{{ t('admin.files.compress') }}</a-link>
            <a-link v-if="!record.directory && isZip(record)" @click="decompress(record)">
              {{ t('admin.files.decompress') }}
            </a-link>
            <a-link @click="copy(record)">{{ t('admin.files.copy') }}</a-link>
            <a-popconfirm :content="t('确认删除？目录会连同内容一起删除。')" @ok="remove(record)">
              <a-link status="danger">{{ t('admin.files.delete') }}</a-link>
            </a-popconfirm>
          </a-space>
        </template>
      </a-table>

      <a-empty v-if="!loading && !items.length" :description="t('common.empty')" class="empty" />

      <a-modal
        v-model:visible="mkdirVisible"
        :title="t('admin.files.newFolder')"
        :width="420"
        :ok-loading="saving"
        :on-before-ok="createFolder"
      >
        <a-form :model="{ name: folderName }" layout="vertical">
          <a-form-item
            :label="t('名称')"
            :validate-status="folderError ? 'error' : undefined"
            :help="folderError || undefined"
          >
            <a-input v-model="folderName" :placeholder="t('admin.files.namePlaceholder')" allow-clear @press-enter="createFolder" />
          </a-form-item>
        </a-form>
      </a-modal>

      <a-modal
        v-model:visible="renameVisible"
        :title="t('admin.files.rename')"
        :width="420"
        :ok-loading="saving"
        :on-before-ok="submitRename"
      >
        <a-form :model="{ name: renameName }" layout="vertical">
          <a-form-item
            :label="t('名称')"
            :validate-status="renameError ? 'error' : undefined"
            :help="renameError || undefined"
          >
            <a-input v-model="renameName" :placeholder="t('admin.files.renamePlaceholder')" allow-clear @press-enter="submitRename" />
          </a-form-item>
        </a-form>
      </a-modal>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Message } from '@arco-design/web-vue';
import { IconFile, IconFolder } from '@arco-design/web-vue/es/icon';
import cubeApi from '@/api';
import { t } from '@/utils/i18n';

interface FileItem {
  name: string;
  fullName: string;
  raw?: string;
  directory?: boolean;
  size?: string;
  lastWrite?: string;
}

const currentPath = ref('');
const items = ref<FileItem[]>([]);
const loading = ref(false);
const error = ref('');
const clipboard = ref('');
const uploadInput = ref<HTMLInputElement | null>(null);
const saving = ref(false);
const mkdirVisible = ref(false);
const folderName = ref('');
const folderError = ref('');
const renameVisible = ref(false);
const renameName = ref('');
const renameError = ref('');
const renameTarget = ref<FileItem | null>(null);

const pathParts = computed(() => currentPath.value.split('/').filter(Boolean));

const columns = computed(() => [
  { title: t('名称'), dataIndex: 'name', slotName: 'name', ellipsis: true, tooltip: true },
  { title: t('大小'), dataIndex: 'size', width: 110, align: 'right' as const },
  { title: t('修改时间'), dataIndex: 'lastWrite', width: 180 },
  { title: t('操作'), dataIndex: 'operations', slotName: 'operations', width: 360 },
]);

function isZip(item: FileItem): boolean {
  return /\.zip$/i.test(item.name ?? '');
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const res = await cubeApi.client.get('/api/Admin/File', { params: { r: currentPath.value } });
    items.value = (res.data?.data as FileItem[]) ?? [];
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : t('文件列表加载失败');
    items.value = [];
  } finally {
    loading.value = false;
  }
}

function openPath(path: string) {
  currentPath.value = (path ?? '').replace(/^\/+|\/+$/g, '');
  void load();
}

function chooseUpload() {
  uploadInput.value?.click();
}

async function onUpload(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const form = new FormData();
  form.append('file', file);
  try {
    await cubeApi.client.post('/api/Admin/File/Upload', form, {
      params: { r: currentPath.value },
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    Message.success(t('上传完成'));
    await load();
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('上传失败'));
  }
}

/** 文件管理动作统一走 POST + 查询参数，后端返回重定向后的 JSON 列表 */
async function action(name: string, params: Record<string, unknown>) {
  try {
    await cubeApi.client.post(`/api/Admin/File/${name}`, null, { params });
    return true;
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('操作失败'));
    return false;
  }
}

/** 名称校验：非空且不含 / \ .. */
function validateName(value: string): string {
  const name = value.trim();
  if (!name) return t('admin.files.nameRequired');
  if (name.includes('/') || name.includes('\\') || name.includes('..')) return t('admin.files.nameInvalid');
  return '';
}

/** 新建目录/重命名统一走表单提交（后端按 form 绑定 r、name） */
async function submitForm(actionName: string, r: string, name: string) {
  const form = new FormData();
  form.append('r', r);
  form.append('name', name);
  await cubeApi.client.post(`/api/Admin/File/${actionName}`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
}

function openMkdir() {
  folderName.value = '';
  folderError.value = '';
  mkdirVisible.value = true;
}

async function createFolder(): Promise<boolean> {
  const name = folderName.value.trim();
  const invalid = validateName(name);
  if (invalid) {
    folderError.value = invalid;
    return false;
  }
  saving.value = true;
  folderError.value = '';
  try {
    await submitForm('Mkdir', currentPath.value, name);
    Message.success(t('admin.files.created'));
    mkdirVisible.value = false;
    await load();
    return true;
  } catch (ex) {
    folderError.value = ex instanceof Error ? ex.message : t('操作失败');
    return false;
  } finally {
    saving.value = false;
  }
}

function openRename(item: FileItem) {
  renameTarget.value = item;
  renameName.value = item.name ?? '';
  renameError.value = '';
  renameVisible.value = true;
}

async function submitRename(): Promise<boolean> {
  const item = renameTarget.value;
  if (!item) return false;
  const name = renameName.value.trim();
  const invalid = validateName(name);
  if (invalid) {
    renameError.value = invalid;
    return false;
  }
  if (name === item.name) {
    renameVisible.value = false;
    return false;
  }
  saving.value = true;
  renameError.value = '';
  try {
    await submitForm('Rename', item.fullName, name);
    Message.success(t('admin.files.renamed'));
    renameVisible.value = false;
    await load();
    return true;
  } catch (ex) {
    renameError.value = ex instanceof Error ? ex.message : t('操作失败');
    return false;
  } finally {
    saving.value = false;
  }
}

async function remove(item: FileItem) {
  if (await action('Delete', { r: item.fullName })) {
    Message.success(t('已删除'));
    await load();
  }
}

async function compress(item: FileItem) {
  if (await action('Compress', { r: item.fullName })) {
    Message.success(t('压缩完成'));
    await load();
  }
}

async function decompress(item: FileItem) {
  if (await action('Decompress', { r: item.fullName })) {
    Message.success(t('解压完成'));
    await load();
  }
}

async function copy(item: FileItem) {
  if (await action('Copy', { r: currentPath.value, f: item.fullName })) {
    clipboard.value = item.fullName;
    Message.success(t('已加入剪贴板'));
  }
}

async function clearClipboard() {
  if (await action('ClearClipboard', { r: currentPath.value })) {
    clipboard.value = '';
    Message.success(t('已取消复制'));
  }
}

async function paste() {
  if (await action('Paste', { r: currentPath.value })) {
    Message.success(t('粘贴完成'));
    clipboard.value = '';
    await load();
  }
}

/** 移动：后端 Move 复用剪贴板，把已复制项移动到当前目录 */
async function moveHere() {
  if (await action('Move', { r: currentPath.value })) {
    Message.success(t('移动完成'));
    clipboard.value = '';
    await load();
  }
}

async function download(item: FileItem) {
  try {
    const res = await cubeApi.client.post('/api/Admin/File/Download', null, {
      params: { r: item.fullName },
      responseType: 'blob',
    });
    const blob = res.data as Blob;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = item.name;
    link.click();
    URL.revokeObjectURL(link.href);
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('下载失败'));
  }
}

onMounted(load);
</script>

<style scoped>
.files-page {
  padding: 0 16px 16px;
}
.title-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.title-text {
  font-size: 16px;
  font-weight: 600;
  color: var(--color-text-1);
}
.hint {
  margin-bottom: 12px;
}
.hidden-input {
  display: none;
}
.folder-icon {
  color: rgb(var(--warning-6));
  margin-right: 4px;
}
.file-icon {
  color: var(--color-text-3);
  margin-right: 4px;
}
.empty {
  padding: 32px 0;
}
</style>
