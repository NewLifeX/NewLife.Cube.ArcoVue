<template>
  <div class="user-detail-page" data-testid="user-detail-page">
    <a-spin :loading="loading" style="width: 100%">
      <a-result
        v-if="forbidden"
        status="403"
        :title="t('没有访问权限')"
        :subtitle="t('userDetail.forbidden')"
        data-testid="user-detail-forbidden"
      >
        <template #extra>
          <a-button type="primary" @click="router.push('/home')">{{ t('返回工作台') }}</a-button>
        </template>
      </a-result>

      <a-result
        v-else-if="missingId"
        status="warning"
        :title="t('userDetail.missing')"
        :subtitle="t('userDetail.missingHint')"
        data-testid="user-detail-missing"
      >
        <template #extra>
          <a-button @click="router.push('/home')">{{ t('返回工作台') }}</a-button>
        </template>
      </a-result>

      <a-result v-else-if="error" status="error" :title="t('userDetail.loadFailed')" :subtitle="error" data-testid="user-detail-error">
        <template #extra>
          <a-space>
            <a-button type="primary" @click="load">{{ t('重试') }}</a-button>
            <a-button @click="router.push('/Admin/User')">{{ t('userDetail.backList') }}</a-button>
          </a-space>
        </template>
      </a-result>

      <a-card v-else-if="!loading" :title="t('userDetail.title')" class="detail-card" data-testid="user-detail-card">
        <template #extra>
          <a-space wrap>
            <a-tag color="arcoblue" data-testid="user-detail-target">{{ t('userNav.userId', targetId ?? 0) }}</a-tag>
            <a-button size="small" @click="router.push('/Admin/User')">{{ t('userDetail.backList') }}</a-button>
          </a-space>
        </template>

        <div v-if="detailFields.length" class="detail-grid">
          <div v-for="field in detailFields" :key="field.name" class="detail-item">
            <span class="detail-label">{{ field.displayName || field.header || field.name }}</span>
            <span class="detail-value" :title="displayValue(field)">{{ displayValue(field) }}</span>
          </div>
        </div>
        <a-empty v-else :description="t('userDetail.empty')" />
      </a-card>
    </a-spin>
  </div>
</template>

<script setup lang="ts">
/**
 * 系统管理员查看指定用户的“资料详情”。
 *
 * 字段标签来自后端 `/Admin/User/meta` 的 detail 字段（不在前端手写实体字段名），
 * 数据来自 `GET /api/Admin/User/{id}`；只有 isSystemAdmin === true 才允许加载。
 */
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { DataField } from '@newlifex/cube';
import cubeApi from '@/api';
import { useUserStore } from '@/stores/user';
import { t } from '@/utils/i18n';
import { formatFieldValue, rawFieldValue } from '@/utils/format';
import { matchAdminUserPath, resolveAdminTargetId } from '@/utils/userNav';

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();

const loading = ref(true);
const forbidden = ref(false);
const error = ref('');
const detailFields = ref<DataField[]>([]);
const detailData = ref<Record<string, unknown> | null>(null);

const targetId = computed(() => {
  const match = matchAdminUserPath(route.path);
  if (!match || match.kind !== 'detail') return null;
  return resolveAdminTargetId(match, route.params as Record<string, unknown>, route.query as Record<string, unknown>);
});
const missingId = computed(() => !forbidden.value && targetId.value == null);

function displayValue(field: DataField): string {
  const value = rawFieldValue(detailData.value ?? {}, field);
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'boolean') return value ? t('是') : t('否');
  const text = formatFieldValue(field, value);
  return text === '' || text === null || text === undefined ? '-' : String(text);
}

async function load() {
  loading.value = true;
  error.value = '';
  forbidden.value = false;
  try {
    if (!userStore.userInfo) {
      try {
        await userStore.fetchUserInfo();
      } catch {
        /* 401 由全局统一跳登录 */
      }
    }
    if (userStore.userInfo?.isSystemAdmin !== true) {
      forbidden.value = true;
      return;
    }
    const id = targetId.value;
    if (id == null) return;

    const [metaRes, detailRes] = await Promise.all([
      cubeApi.page.getPage('/Admin/User'),
      cubeApi.page.getDetail<Record<string, unknown>>('/Admin/User', id),
    ]);
    const meta = (metaRes.data ?? {}) as Record<string, unknown> & { fields?: { detail?: DataField[] } };
    const fields = (meta.detail ?? meta.fields?.detail ?? []) as DataField[];
    detailFields.value = fields.filter((field) => field?.name && field.visible !== false);
    detailData.value = detailRes.data ?? null;
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : t('请求失败');
  } finally {
    loading.value = false;
  }
}

watch(targetId, () => {
  void load();
});
onMounted(load);
</script>

<style scoped>
.user-detail-page {
  padding: 0 16px 16px;
}
.detail-card {
  max-width: 1200px;
  margin: 0 auto;
}
.detail-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 12px 20px;
}
.detail-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 8px 10px;
  border-radius: var(--border-radius-medium);
  background: var(--color-fill-1);
}
.detail-label {
  font-size: 12px;
  color: var(--color-text-3);
}
.detail-value {
  font-size: 14px;
  color: var(--color-text-1);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
</style>
