<template>
  <div class="error-page">
    <a-result status="404" title="404" :subtitle="t('页面不存在或已被移除')">
      <template #extra>
        <a-space wrap>
          <a-button type="primary" @click="router.push('/home')">{{ t('返回工作台') }}</a-button>
          <a-button @click="router.push('/notify')">{{ t('消息中心') }}</a-button>
          <a-button @click="router.back()">{{ t('返回上一页') }}</a-button>
        </a-space>
      </template>
      <a-descriptions :column="1" size="small" bordered class="diagnostics">
        <a-descriptions-item :label="t('当前路径')">{{ path }}</a-descriptions-item>
        <a-descriptions-item :label="t('提示')">{{ t('菜单可能已调整，请从左侧菜单重新进入，或用 Ctrl+K 搜索菜单。') }}</a-descriptions-item>
      </a-descriptions>
    </a-result>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { t } from '@/utils/i18n';

const route = useRoute();
const router = useRouter();
const path = computed(() => (typeof window !== 'undefined' ? window.location.pathname + window.location.search : route.fullPath));
</script>

<style scoped>
.error-page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 60vh;
}
.diagnostics {
  max-width: 520px;
  margin: 0 auto;
}
</style>
