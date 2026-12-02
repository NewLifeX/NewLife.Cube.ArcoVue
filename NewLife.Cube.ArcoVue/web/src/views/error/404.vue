<template>
  <div class="error-page">
    <a-result status="404" title="404" subtitle="页面不存在或已被移除">
      <template #extra>
        <a-space>
          <a-button type="primary" @click="router.push('/home')">返回首页</a-button>
          <a-button @click="router.back()">返回上一页</a-button>
        </a-space>
      </template>
    </a-result>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';

const router = useRouter();
</script>

<style scoped>
.error-page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 60vh;
}
</style>
