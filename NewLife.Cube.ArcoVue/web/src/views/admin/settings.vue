<template>
  <div class="settings-page">
    <a-card :bordered="false" class="settings-card">
      <template #title>{{ t('admin.settings.title') }}</template>
      <a-alert
        class="hint"
        type="info"
        show-icon
        :title="t('单对象配置直接编辑并保存；列表型配置进入列表页维护。所有页面同样使用后端元数据渲染。')"
      />

      <a-divider orientation="left">{{ t('单对象配置') }}</a-divider>
      <a-grid :cols="{ xs: 1, sm: 2, lg: 3 }" :col-gap="16" :row-gap="16">
        <a-grid-item v-for="item in singleItems" :key="item.path">
          <a-card hoverable class="entry" @click="go(item.path)">
            <div class="entry-head">
              <component :is="item.icon" class="entry-icon" />
              <span class="entry-title">{{ item.title }}</span>
            </div>
            <p class="entry-desc">{{ item.description }}</p>
          </a-card>
        </a-grid-item>
      </a-grid>

      <a-divider orientation="left">{{ t('列表型配置') }}</a-divider>
      <a-grid :cols="{ xs: 1, sm: 2, lg: 3 }" :col-gap="16" :row-gap="16">
        <a-grid-item v-for="item in listItems" :key="item.path">
          <a-card hoverable class="entry" @click="go(item.path)">
            <div class="entry-head">
              <component :is="item.icon" class="entry-icon" />
              <span class="entry-title">{{ item.title }}</span>
            </div>
            <p class="entry-desc">{{ item.description }}</p>
          </a-card>
        </a-grid-item>
      </a-grid>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';
import {
  IconApps,
  IconEmail,
  IconMobile,
  IconNotification,
  IconSafe,
  IconSettings,
  IconSkin,
  IconStorage,
  IconTool,
  IconUserGroup,
} from '@arco-design/web-vue/es/icon';
import { t } from '@/utils/i18n';

const router = useRouter();

const singleItems = [
  { title: t('核心配置'), description: t('NewLife.Core 运行时参数'), path: '/Admin/Core', icon: IconSettings },
  { title: t('魔方配置'), description: t('站点、皮肤、上传与登录安全'), path: '/Admin/Cube', icon: IconApps },
  { title: t('ArcoVue 皮肤设置'), description: t('站点默认明暗主题与 ArcoVue 专属外观'), path: '/Admin/ArcoVue', icon: IconSkin },
  { title: t('星型配置'), description: t('Star 服务与应用参数'), path: '/Admin/Star', icon: IconSafe },
  { title: t('系统配置'), description: t('Sys 系统级参数'), path: '/Admin/Sys', icon: IconStorage },
  { title: t('数据配置'), description: t('XCode 数据中间件参数'), path: '/Admin/XCode', icon: IconTool },
];

const listItems = [
  { title: t('OAuth 应用'), description: t('第三方登录应用与回调'), path: '/Admin/OAuthConfig', icon: IconUserGroup },
  { title: t('邮件配置'), description: t('SMTP 邮件服务器'), path: '/Admin/MailConfig', icon: IconEmail },
  { title: t('短信配置'), description: t('短信通道与签名'), path: '/Admin/SmsConfig', icon: IconMobile },
  { title: t('参数配置'), description: t('键值参数与开关'), path: '/Admin/Parameter', icon: IconNotification },
];

function go(path: string) {
  void router.push(path);
}
</script>

<style scoped>
.settings-page {
  padding: 0 16px 16px;
}
.settings-card {
  margin-bottom: 16px;
}
.hint {
  margin-bottom: 8px;
}
.entry {
  cursor: pointer;
}
.entry-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}
.entry-icon {
  color: rgb(var(--primary-6));
}
.entry-title {
  font-size: 14px;
}
.entry-desc {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--color-text-3);
}
</style>
