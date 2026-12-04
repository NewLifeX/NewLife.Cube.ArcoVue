<template>
  <div class="error-page">
    <a-result status="warning" :title="t('操作过于频繁')" :subtitle="subtitle">
      <template #extra>
        <a-space>
          <a-button type="primary" :disabled="remaining > 0" @click="retry">
            {{ remaining > 0 ? `${remaining}s 后可重试` : t('重试') }}
          </a-button>
          <a-button @click="router.push('/home')">{{ t('返回工作台') }}</a-button>
        </a-space>
      </template>
    </a-result>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { t } from '@/utils/i18n';

const route = useRoute();
const router = useRouter();

const retryAfter = computed(() => {
  const value = Number(route.query.retryAfter ?? 60);
  return Number.isFinite(value) && value > 0 ? Math.min(value, 600) : 60;
});
const remaining = ref(retryAfter.value);
let timer: ReturnType<typeof setInterval> | null = null;

const subtitle = computed(() => t('请求太频繁，服务端已限流。请等待 {0} 秒后重试。', remaining.value));

function retry() {
  const target = typeof route.query.from === 'string' && route.query.from ? route.query.from : '/home';
  void router.push(target);
}

onMounted(() => {
  timer = setInterval(() => {
    remaining.value = Math.max(0, remaining.value - 1);
    if (remaining.value === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  }, 1000);
});

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<style scoped>
.error-page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 60vh;
}
</style>
