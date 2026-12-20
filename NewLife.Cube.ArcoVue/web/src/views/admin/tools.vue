<template>
  <div class="tools-page">
    <div class="page-head">
      <div>
        <h2 class="page-title">{{ t('服务器信息') }}</h2>
        <p class="page-desc">{{ t('服务器变量、会话、缓存、进程模块与程序集概览。敏感值由服务端按名称脱敏。') }}</p>
      </div>
      <a-button :loading="loading" @click="loadServer">{{ t('刷新') }}</a-button>
    </div>

    <a-alert v-if="denied" type="warning" show-icon :title="t('没有权限查看服务器信息')" class="page-alert" />
    <a-alert v-else-if="serverError" type="error" show-icon :title="serverError" class="page-alert">
      <template #action>
        <a-button size="mini" @click="loadServer">{{ t('重试') }}</a-button>
      </template>
    </a-alert>

    <a-card v-if="overviewItems.length" :title="t('系统概览')" :bordered="false" class="tools-card">
      <a-descriptions :column="{ xs: 1, sm: 2, lg: 3 }" bordered size="small" :data="overviewItems" />
    </a-card>

    <a-card :title="t('服务器与工具')" :bordered="false" class="tools-card">
      <a-tabs v-model:active-key="tab" @change="onTabChange">
        <a-tab-pane key="server" :title="t('服务器变量')">
          <a-table :columns="serverColumns" :data="serverVars" :loading="loading" :pagination="{ pageSize: 20 }" size="small" />
        </a-tab-pane>
        <a-tab-pane key="request" :title="t('请求信息')">
          <a-table :columns="serverColumns" :data="requestVars" :loading="loading" :pagination="{ pageSize: 20 }" size="small" />
        </a-tab-pane>
        <a-tab-pane key="session" :title="t('会话')">
          <a-alert type="info" show-icon class="page-alert" :title="t('会话数量：{0}', sessionRows.length)" />
          <a-table :columns="serverColumns" :data="sessionRows" :loading="loading" :pagination="{ pageSize: 20 }" size="small" />
        </a-tab-pane>
        <a-tab-pane key="cache" :title="t('缓存')">
          <a-descriptions :column="1" bordered size="small" :data="[{ label: t('缓存数量'), value: String(cacheCount) }]" />
        </a-tab-pane>
        <a-tab-pane key="process" :title="t('进程模块')">
          <a-space class="tab-actions">
            <a-radio-group v-model="processModel" type="button" size="small" @change="loadProcess">
              <a-radio value="User">{{ t('用户模块') }}</a-radio>
              <a-radio value="All">{{ t('全部模块') }}</a-radio>
            </a-radio-group>
          </a-space>
          <a-table :columns="processColumns" :data="processList" :loading="subLoading" :pagination="{ pageSize: 20 }" size="small" />
        </a-tab-pane>
        <a-tab-pane key="assembly" :title="t('程序集')">
          <a-space class="tab-actions">
            <a-radio-group v-model="assemblyModel" type="button" size="small" @change="loadAssembly">
              <a-radio value="User">{{ t('用户程序集') }}</a-radio>
              <a-radio value="All">{{ t('全部程序集') }}</a-radio>
            </a-radio-group>
          </a-space>
          <a-table :columns="assemblyColumns" :data="assemblyList" :loading="subLoading" :pagination="{ pageSize: 20 }" size="small" />
        </a-tab-pane>
      </a-tabs>
    </a-card>

    <a-card :bordered="false" class="tools-card">
      <template #title>{{ t('管理入口') }}</template>
      <a-grid :cols="{ xs: 1, sm: 2, lg: 4 }" :col-gap="12" :row-gap="12">
        <a-grid-item v-for="link in links" :key="link.path">
          <a-card hoverable class="link-card" @click="go(link.path)">
            <div class="link-title">
              <component :is="link.icon" class="link-icon" />
              {{ link.title }}
            </div>
            <div class="link-desc">{{ link.description }}</div>
          </a-card>
        </a-grid-item>
      </a-grid>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  IconApps,
  IconArchive,
  IconBug,
  IconClockCircle,
  IconCommand,
  IconComputer,
  IconDashboard,
  IconEmail,
  IconFolder,
  IconIdcard,
  IconList,
  IconRobot,
  IconStorage,
  IconTool,
} from '@arco-design/web-vue/es/icon';
import cubeApi from '@/api';
import { t } from '@/utils/i18n';

const router = useRouter();
const tab = ref('server');
const loading = ref(false);
const subLoading = ref(false);
const denied = ref(false);
const serverError = ref('');
const overview = ref<Record<string, unknown> | null>(null);
const sessionRows = ref<Array<Record<string, unknown>>>([]);
const cacheCount = ref(0);

const links = [
  { title: t('数据库'), description: t('库表与执行 SQL'), path: '/Admin/Db', icon: IconStorage },
  { title: t('模型表'), description: t('实体模型表结构'), path: '/Cube/ModelTable', icon: IconList },
  { title: t('模型字段'), description: t('实体模型字段'), path: '/Cube/ModelColumn', icon: IconCommand },
  { title: t('值集管理'), description: t('枚举与列表值集'), path: '/Admin/Lov', icon: IconArchive },
  { title: t('定时作业'), description: t('Cron 调度与日志'), path: '/Cube/CronJob', icon: IconClockCircle },
  { title: t('工作台部件'), description: t('工作台卡片配置'), path: '/Cube/Widget', icon: IconDashboard },
  { title: t('通知发送'), description: t('发送站内信/邮件/短信'), path: '/Admin/NotificationSend', icon: IconEmail },
  { title: t('在线用户'), description: t('当前在线会话'), path: '/Admin/UserOnline', icon: IconIdcard },
  { title: t('用户统计'), description: t('按日登录统计'), path: '/Admin/UserStat', icon: IconRobot },
  { title: t('应用管理'), description: t('应用与密钥'), path: '/Cube/App', icon: IconApps },
  { title: t('应用日志'), description: t('应用调用日志'), path: '/Cube/AppLog', icon: IconBug },
  { title: t('附件管理'), description: t('上传附件'), path: '/Cube/Attachment', icon: IconFolder },
  { title: t('区域管理'), description: t('区域与控制器'), path: '/Cube/Area', icon: IconComputer },
  { title: t('日志'), description: t('系统操作日志'), path: '/Admin/Log', icon: IconTool },
];

const serverColumns = [
  { title: t('名称'), dataIndex: 'name', width: 220 },
  { title: t('值'), dataIndex: 'value' },
];
const processColumns = [
  { title: t('模块'), dataIndex: 'name', width: 200 },
  { title: t('公司'), dataIndex: 'companyName', width: 180 },
  { title: t('版本'), dataIndex: 'version', width: 160 },
  { title: t('大小'), dataIndex: 'size', width: 100, align: 'right' as const },
  { title: t('路径'), dataIndex: 'fileName', ellipsis: true },
];
const assemblyColumns = [
  { title: t('名称'), dataIndex: 'name', width: 220 },
  { title: t('标题'), dataIndex: 'title', width: 200 },
  { title: t('版本'), dataIndex: 'fileVersion', width: 140 },
  { title: t('编译时间'), dataIndex: 'compileTime', width: 170 },
  { title: t('路径'), dataIndex: 'location', ellipsis: true },
];

const overviewFields: Array<[string, string]> = [
  ['system', '请求地址'],
  ['path', '内容根目录'],
  ['applicationTitle', '应用名称'],
  ['application', '进程名称'],
  ['version', '框架'],
  ['runtimeVersion', '运行时版本'],
  ['host', '主机'],
  ['local', '本地地址'],
  ['remote', '远程地址'],
  ['machineUser', '运行用户'],
  ['os', '操作系统'],
  ['osVersion', '系统版本'],
  ['machineProduct', '设备型号'],
  ['machineId', '设备编号'],
  ['processor', '处理器'],
  ['processorCount', '核心数'],
  ['cpuRate', 'CPU 使用率'],
  ['temperature', '温度'],
  ['totalMemory', '总内存'],
  ['availableMemory', '可用内存'],
  ['workingSet', '工作集'],
  ['privateMemory', '私有内存'],
  ['gcMemory', 'GC 内存'],
  ['serverTime', '服务器时间'],
  ['openTime', '运行时长'],
  ['processSeconds', '进程 CPU 时间'],
  ['startedAt', '启动时间'],
  ['gc', 'GC 模式'],
];

function displayValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '-';
  const number = Number(value);
  if (['cpuRate'].includes(key) && Number.isFinite(number)) return `${(number * 100).toFixed(1)}%`;
  if (['totalMemory', 'availableMemory', 'workingSet', 'privateMemory', 'gcMemory'].includes(key)) {
    return Number.isFinite(number) ? `${Math.round(number).toLocaleString()} MB` : String(value);
  }
  if (key === 'temperature') return Number.isFinite(number) && number > 0 ? `${number} ℃` : '-';
  if (key === 'processSeconds') return Number.isFinite(number) ? `${number.toFixed(2)} s` : String(value);
  return String(value);
}

const overviewItems = computed(() => {
  const data = overview.value;
  if (!data) return [];
  return overviewFields
    .filter(([key]) => data[key] !== undefined && data[key] !== null && data[key] !== '')
    .map(([key, label]) => ({ label: t(label), value: displayValue(key, data[key]) }));
});

function isDeniedError(ex: unknown): boolean {
  const error = ex as { status?: number; code?: number; response?: { status?: number } };
  return error?.status === 403 || error?.code === 403 || error?.response?.status === 403;
}

function serverVarsFrom(res: { data?: { data?: { server?: unknown; request?: unknown } } }): {
  server: Array<Record<string, unknown>>;
  request: Array<Record<string, unknown>>;
} {
  const data = res?.data?.data ?? {};
  return {
    server: Array.isArray(data.server) ? (data.server as Array<Record<string, unknown>>) : [],
    request: Array.isArray(data.request) ? (data.request as Array<Record<string, unknown>>) : [],
  };
}

const serverVars = ref<Array<Record<string, unknown>>>([]);
const requestVars = ref<Array<Record<string, unknown>>>([]);
const processList = ref<Array<Record<string, unknown>>>([]);
const assemblyList = ref<Array<Record<string, unknown>>>([]);
const processModel = ref('User');
const assemblyModel = ref('User');

function go(path: string) {
  void router.push(path);
}

async function loadServer() {
  loading.value = true;
  denied.value = false;
  serverError.value = '';
  try {
    const [mainRes, varsRes, sessionRes, cacheRes] = await Promise.all([
      cubeApi.client.get('/api/Admin/Index/Main'),
      cubeApi.client.get('/api/Admin/Index/ServerVarList'),
      cubeApi.client.get('/api/Admin/Index/SessionList'),
      cubeApi.client.get('/api/Admin/Index/CacheList'),
    ]);
    overview.value = (mainRes.data?.data as Record<string, unknown> | null) ?? null;
    const vars = serverVarsFrom(varsRes);
    serverVars.value = vars.server;
    requestVars.value = vars.request;
    const sessionData = (sessionRes.data?.data ?? {}) as { items?: unknown; extra?: unknown; count?: number };
    const rows = [
      ...(Array.isArray(sessionData.items) ? sessionData.items : []),
      ...(Array.isArray(sessionData.extra) ? sessionData.extra : []),
    ] as Array<Record<string, unknown>>;
    sessionRows.value = rows;
    cacheCount.value = Number((cacheRes.data?.data as { count?: number } | undefined)?.count ?? 0) || 0;
  } catch (ex) {
    if (isDeniedError(ex)) denied.value = true;
    else serverError.value = ex instanceof Error ? ex.message : t('服务器信息加载失败');
  } finally {
    loading.value = false;
  }
}

async function loadProcess() {
  subLoading.value = true;
  try {
    const res = await cubeApi.client.get('/api/Admin/Index/ProcessList', { params: { model: processModel.value } });
    processList.value = Array.isArray(res.data?.data) ? res.data.data : [];
  } catch (ex) {
    if (isDeniedError(ex)) denied.value = true;
    else serverError.value = ex instanceof Error ? ex.message : t('进程模块加载失败');
  } finally {
    subLoading.value = false;
  }
}

async function loadAssembly() {
  subLoading.value = true;
  try {
    const res = await cubeApi.client.get('/api/Admin/Index/AssemblyList', { params: { model: assemblyModel.value } });
    assemblyList.value = Array.isArray(res.data?.data) ? res.data.data : [];
  } catch (ex) {
    if (isDeniedError(ex)) denied.value = true;
    else serverError.value = ex instanceof Error ? ex.message : t('程序集加载失败');
  } finally {
    subLoading.value = false;
  }
}

function onTabChange(key: string | number) {
  if (key === 'process' && !processList.value.length) void loadProcess();
  else if (key === 'assembly' && !assemblyList.value.length) void loadAssembly();
}

onMounted(loadServer);
</script>

<style scoped>
.tools-page {
  padding: 0 16px 16px;
}
.page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
}
.page-title {
  margin: 0;
  font-size: 20px;
  line-height: 28px;
  font-weight: 600;
  color: var(--color-text-1);
}
.page-desc {
  margin: 4px 0 0;
  color: var(--color-text-3);
  font-size: 12px;
}
.page-alert {
  margin-bottom: 12px;
}
.tools-card {
  margin-bottom: 16px;
}
.link-card {
  cursor: pointer;
}
.link-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
  font-size: 13px;
}
.link-icon {
  color: rgb(var(--primary-6));
}
.link-desc {
  margin-top: 4px;
  font-size: 12px;
  color: var(--color-text-3);
}
.tab-actions {
  margin-bottom: 8px;
}
@media (max-width: 767px) {
  .tools-page {
    padding: 0 8px 8px;
  }
  .page-head {
    flex-direction: column;
    gap: 8px;
  }
}
</style>
