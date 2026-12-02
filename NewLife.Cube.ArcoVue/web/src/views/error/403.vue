<template>
  <div class="error-page">
    <a-result status="403" title="没有访问权限" subtitle="当前账号无权访问该页面，请联系管理员分配权限">
      <template #extra>
        <a-space>
          <a-button type="primary" @click="router.push('/home')">返回首页</a-button>
          <a-button @click="router.push('/login')">切换账号</a-button>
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
