<template>
  <div class="tools-page">
    <a-card :bordered="false" class="tools-card">
      <template #title>{{ t('admin.tools.title') }}</template>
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

    <a-card :bordered="false">
      <a-tabs v-model:active-key="tab" @change="onTabChange">
        <a-tab-pane key="server" :title="t('服务器变量')">
          <a-table :columns="serverColumns" :data="serverVars" :loading="loading" :pagination="{ pageSize: 20 }" size="small" />
        </a-tab-pane>
        <a-tab-pane key="request" :title="t('请求信息')">
          <a-table :columns="serverColumns" :data="requestVars" :loading="loading" :pagination="{ pageSize: 20 }" size="small" />
        </a-tab-pane>
        <a-tab-pane key="process" :title="t('进程模块')">
          <a-space class="tab-actions">
            <a-radio-group v-model="processModel" type="button" size="small" @change="loadProcess">
              <a-radio value="User">{{ t('用户模块') }}</a-radio>
              <a-radio value="All">{{ t('全部模块') }}</a-radio>
            </a-radio-group>
          </a-space>
          <a-table :columns="processColumns" :data="processList" :loading="loading" :pagination="{ pageSize: 20 }" size="small" />
        </a-tab-pane>
        <a-tab-pane key="assembly" :title="t('程序集')">
          <a-space class="tab-actions">
            <a-radio-group v-model="assemblyModel" type="button" size="small" @change="loadAssembly">
              <a-radio value="User">{{ t('用户程序集') }}</a-radio>
              <a-radio value="All">{{ t('全部程序集') }}</a-radio>
            </a-radio-group>
          </a-space>
          <a-table :columns="assemblyColumns" :data="assemblyList" :loading="loading" :pagination="{ pageSize: 20 }" size="small" />
        </a-tab-pane>
      </a-tabs>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Message } from '@arco-design/web-vue';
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
  try {
    const res = await cubeApi.client.get('/api/Admin/Index/ServerVarList');
    const data = res.data?.data ?? {};
    serverVars.value = data.server ?? [];
    requestVars.value = data.request ?? [];
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('服务器信息加载失败'));
  } finally {
    loading.value = false;
  }
}

async function loadProcess() {
  loading.value = true;
  try {
    const res = await cubeApi.client.get('/api/Admin/Index/ProcessList', { params: { model: processModel.value } });
    processList.value = res.data?.data ?? [];
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('进程模块加载失败'));
  } finally {
    loading.value = false;
  }
}

async function loadAssembly() {
  loading.value = true;
  try {
    const res = await cubeApi.client.get('/api/Admin/Index/AssemblyList', { params: { model: assemblyModel.value } });
    assemblyList.value = res.data?.data ?? [];
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('程序集加载失败'));
  } finally {
    loading.value = false;
  }
}

function onTabChange(key: string | number) {
  if (key === 'process') void loadProcess();
  else if (key === 'assembly') void loadAssembly();
}

onMounted(loadServer);
</script>

<style scoped>
.tools-page {
  padding: 0 16px 16px;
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
</style>
