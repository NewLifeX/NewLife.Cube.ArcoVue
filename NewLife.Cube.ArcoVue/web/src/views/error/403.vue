<template>
  <div class="error-page">
    <a-result status="403" :title="t('没有访问权限')" :subtitle="t('当前账号无权访问该页面，请联系管理员分配权限')">
      <template #extra>
        <a-space wrap>
          <a-button v-if="canSwitchTenant" @click="router.push('/account/tenants')">{{ t('切换租户') }}</a-button>
          <a-button type="primary" @click="router.push('/home')">{{ t('返回工作台') }}</a-button>
          <a-button @click="router.push('/notify')">{{ t('消息中心') }}</a-button>
          <a-button @click="router.push('/login')">{{ t('切换账号') }}</a-button>
          <a-button @click="copyDiagnostics">{{ copied ? t('已复制') : t('复制诊断信息') }}</a-button>
        </a-space>
      </template>
      <a-descriptions :column="1" size="small" bordered class="diagnostics">
        <a-descriptions-item v-if="tenantHint" :label="t('当前租户')">{{ tenantHint }}</a-descriptions-item>
        <a-descriptions-item :label="t('目标路径')">{{ targetPath }}</a-descriptions-item>
        <a-descriptions-item v-if="permission" :label="t('所需权限位')">{{ permission }}</a-descriptions-item>
        <a-descriptions-item :label="t('追踪编号')">
          <span class="trace">{{ traceId }}</span>
        </a-descriptions-item>
      </a-descriptions>
    </a-result>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Message } from '@arco-design/web-vue';
import { t } from '@/utils/i18n';
import { useUserStore } from '@/stores/user';
import { canSwitchFromDenied, deniedTenantHint } from '@/utils/tenantDenied';

const route = useRoute();
const router = useRouter();
const copied = ref(false);
const userStore = useUserStore();

// 多租户：提示与切换入口的判定抽到 utils/tenantDenied（提示受 TenantDeniedTip 控制，
// 切换入口不受它影响，否则关掉提示后用户就没有换租户的出口）
const tenantHint = computed(() => deniedTenantHint(userStore.userInfo));
const canSwitchTenant = computed(() => canSwitchFromDenied(userStore.userInfo));

const targetPath = computed(() => {
  const redirect = route.query.from ?? route.query.redirect;
  return typeof redirect === 'string' && redirect ? redirect : typeof window !== 'undefined' ? window.location.pathname : '';
});
const permission = computed(() => (typeof route.query.permission === 'string' ? route.query.permission : ''));
const traceId = computed(() => {
  if (typeof route.query.traceId === 'string' && route.query.traceId) return route.query.traceId;
  return `local-${Date.now().toString(36)}`;
});

async function copyDiagnostics() {
  const text = [t('403 无权限'), t('路径：{0}', targetPath.value), permission.value ? t('所需权限位：{0}', permission.value) : '', t('追踪编号：{0}', traceId.value)]
    .filter(Boolean)
    .join('\n');
  try {
    await navigator.clipboard.writeText(text);
    copied.value = true;
    Message.success(t('诊断信息已复制'));
    setTimeout(() => (copied.value = false), 2000);
  } catch {
    Message.warning(t('浏览器不支持剪贴板，请手动复制页面信息'));
  }
}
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
.trace {
  font-family: ui-monospace, Consolas, monospace;
  font-size: 12px;
}
</style>
