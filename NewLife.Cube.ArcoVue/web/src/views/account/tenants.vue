<template>
  <div class="tenants-page" data-testid="my-tenants-page">
    <a-spin :loading="loading" style="width: 100%">
      <a-card :title="t('layout.myTenants')" class="tenants-card">
        <template #extra>
          <a-button @click="router.push('/account/profile')">{{ t('layout.profile') }}</a-button>
        </template>

        <a-alert v-if="error" type="error" :title="error" show-icon class="tenants-alert" data-testid="tenant-error">
          <a-button v-if="!data" size="mini" type="outline" data-testid="tenant-retry" @click="load">{{ t('common.retry') }}</a-button>
        </a-alert>

        <div v-if="data && !data.enableTenant" class="tenant-empty" data-testid="tenant-not-enabled">
          {{ t('tenant.notEnabled') }}
        </div>

        <template v-else-if="data">
          <div class="tenant-current" data-testid="tenant-current">
            <span class="tenant-label">{{ t('tenant.current') }}</span>
            <a-tag color="green" data-testid="tenant-current-name">{{ currentName }}</a-tag>
            <span v-if="current.code" class="tenant-code">{{ current.code }}</span>
          </div>

          <a-table
            v-if="rows.length"
            :data="rows"
            :pagination="false"
            :bordered="false"
            row-key="tenantId"
            :scroll="{ x: 'max-content' }"
            data-testid="tenant-table"
          >
            <template #columns>
              <a-table-column :title="t('tenant.name')" data-index="name">
                <template #cell="{ record }">
                  <span :data-testid="'tenant-name-' + record.tenantId">{{ tenantNameOf(record) }}</span>
                  <a-tag v-if="record.isCurrent" color="green" size="small" class="tenant-current-tag">{{ t('tenant.current') }}</a-tag>
                </template>
              </a-table-column>
              <a-table-column :title="t('tenant.code')" data-index="code">
                <template #cell="{ record }">{{ record.code || '-' }}</template>
              </a-table-column>
              <a-table-column :title="t('tenant.role')" data-index="roleNames">
                <template #cell="{ record }">{{ record.roleNames || '-' }}</template>
              </a-table-column>
              <a-table-column :title="t('tenant.status')" data-index="enabled">
                <template #cell="{ record }">
                  <a-tag :color="record.enabled ? 'green' : 'gray'" :data-testid="'tenant-status-' + record.tenantId">
                    {{ record.enabled ? t('tenant.enabled') : t('tenant.disabled') }}
                  </a-tag>
                </template>
              </a-table-column>
              <a-table-column :title="t('tenant.reason')" data-index="disabledReasons">
                <template #cell="{ record }">
                  <span :data-testid="'tenant-reason-' + record.tenantId">{{ reasonText(record) }}</span>
                </template>
              </a-table-column>
              <a-table-column :title="t('tenant.joinedAt')" data-index="joinTimeText" />
              <a-table-column :title="t('tenant.actions')" :width="200" fixed="right">
                <template #cell="{ record }">
                  <a-space size="mini" wrap>
                    <a-button
                      v-if="!record.isCurrent && record.canSwitch"
                      type="primary"
                      size="small"
                      :loading="switching === record.tenantId"
                      :disabled="switching !== null"
                      :data-testid="'tenant-switch-' + record.tenantId"
                      @click="onSwitch(record.tenantId)"
                    >
                      {{ t('tenant.switch') }}
                    </a-button>
                    <span v-else-if="record.isCurrent" class="tenant-muted">{{ t('tenant.current') }}</span>
                    <span v-else class="tenant-muted" :data-testid="'tenant-locked-' + record.tenantId">{{ t('tenant.cannotSwitch') }}</span>
                    <!-- SPA-63r：租户列表行必须有进入成员管理的入口 -->
                    <a-link :data-testid="'tenant-members-' + record.tenantId" @click="openMembers(record.tenantId)">
                      {{ t('tenantMember.manage') }}
                    </a-link>
                  </a-space>
                </template>
              </a-table-column>
            </template>
          </a-table>
          <div v-else-if="!loading" class="tenant-empty" data-testid="tenant-empty">{{ t('tenant.empty') }}</div>

          <div v-if="consoleVisible" class="tenant-console">
            <a-button
              type="primary"
              :loading="switching === 0"
              :disabled="switching !== null"
              data-testid="tenant-back-admin"
              @click="onSwitch(0)"
            >
              {{ t('tenant.backToAdmin') }}
            </a-button>
          </div>
        </template>
      </a-card>
    </a-spin>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { fetchTenants, switchTenantAndReload, tenantSwitching } from '@/api/tenants';
import { useUserStore } from '@/stores/user';
import { t } from '@/utils/i18n';
import {
  isUnauthorizedError,
  resolveCurrentTenant,
  showSystemTenantConsole,
  tenantErrorMessage,
  tenantNameOf,
  TenantSwitchBusyError,
  toTenantRows,
  type TenantMembershipResult,
  type TenantRow,
} from '@/utils/myTenants';

const router = useRouter();
const userStore = useUserStore();
const loading = ref(false);
// 与顶栏共用的切换锁
const switching = tenantSwitching;
const error = ref('');
const data = ref<TenantMembershipResult | null>(null);
const rows = ref<TenantRow[]>([]);

const current = computed(() => resolveCurrentTenant(data.value, userStore.userInfo));
const currentName = computed(() => {
  if (current.value.isAdminConsole) {
    const isSystem = data.value?.isSystemAdmin === true || userStore.userInfo?.isSystemAdmin === true;
    return isSystem ? t('layout.tenant.admin') : '-';
  }
  return current.value.name || '-';
});
const consoleVisible = computed(() => showSystemTenantConsole(data.value));

function reasonText(record: TenantRow): string {
  return record.disabledReasons.length ? record.disabledReasons.map((key) => t(key)).join(' / ') : '-';
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    data.value = await fetchTenants();
    rows.value = toTenantRows(data.value);
  } catch (ex) {
    data.value = null;
    rows.value = [];
    // 401 由全局统一跳登录，页面内不再提示
    if (!isUnauthorizedError(ex)) error.value = tenantErrorMessage(ex, t('tenant.loadFailed'));
  } finally {
    loading.value = false;
  }
}

/** 进入该租户的成员管理（SPA-63r）：带 tenantId 查询参数，页面据此加载成员 */
function openMembers(tenantId: number) {
  if (!Number.isFinite(tenantId) || tenantId <= 0) return;
  void router.push({ path: '/admin/tenant-members', query: { tenantId: String(tenantId) } });
}

async function onSwitch(tenantId: number) {
  if (tenantId === (data.value?.currentTenantId ?? 0)) return;
  error.value = '';
  try {
    await switchTenantAndReload(tenantId);
  } catch (ex) {
    // 另一个切换（页内或顶栏）正在进行：静默忽略，锁由进行中的那次负责释放
    if (ex instanceof TenantSwitchBusyError) return;
    if (!isUnauthorizedError(ex)) error.value = tenantErrorMessage(ex, t('tenant.switchFailed'));
  }
}

onMounted(load);
</script>

<style scoped>
.tenants-page {
  padding: 0 16px 16px;
}
.tenants-card {
  max-width: 1100px;
  margin: 0 auto;
}
.tenants-alert {
  margin-bottom: 12px;
}
.tenant-current {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
.tenant-label,
.tenant-code,
.tenant-muted,
.tenant-empty {
  font-size: 13px;
  color: var(--color-text-3);
}
.tenant-current-tag {
  margin-left: 8px;
}
.tenant-console {
  margin-top: 16px;
}
</style>
