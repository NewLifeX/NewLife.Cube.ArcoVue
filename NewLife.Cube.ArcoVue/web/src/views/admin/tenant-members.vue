<script setup lang="ts">
/**
 * 租户成员管理（SPA-63r）。
 *
 * 从租户列表行的「成员管理」入口进入，地址带 `?tenantId=…`。
 * 支持：按用户模糊搜索后加入、启用/停用、移除；管理员与本人受保护（按钮先藏起来）。
 * 同一租户的成员列表由标准列表页 `/Admin/TenantUser?tenantId=…` 承担，这里只做管理动作。
 */
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Message, Modal } from '@arco-design/web-vue';
import cubeApi from '@/api';
import { useUserStore } from '@/stores/user';
import { t } from '@/utils/i18n';
import {
  createRequestSerial,
  filterTenantRoles,
  hasMemberId,
  memberGuard,
  readPageTotal,
  readRecord,
  readRecordList,
  readTenantId,
  shouldLoadNextMemberPage,
  toMemberRow,
  userOptionLabel,
  type TenantMemberRow,
  type TenantRoleOption,
} from '@/utils/tenantMember';

/** 拉全量成员时的分页大小与页数上限（防御性，避免后端不分页导致死循环） */
const PAGE_SIZE = 200;
const MAX_PAGES = 50;

const route = useRoute();
const router = useRouter();

const tenantId = computed(() => readTenantId(route.query as Record<string, unknown>));
const tenantName = ref('');
const managerId = ref(0);
const members = ref<TenantMemberRow[]>([]);
const roles = ref<TenantRoleOption[]>([]);
const loading = ref(false);
const acting = ref(false);

/** 待加入用户 */
const userId = ref<number | string | undefined>();
const userOptions = ref<Array<{ value: number; label: string }>>([]);
const userLoading = ref(false);
const roleIds = ref<number[]>([]);

const userStore = useUserStore();
const loads = createRequestSerial();

/** 当前登录用户编号：优先取已加载的用户信息，缺失时补拉一次；失败退化为 0，不影响列表 */
const selfId = computed(() => Number(userStore.userInfo?.id ?? 0) || 0);

async function ensureSelfId(): Promise<void> {
  if (selfId.value || userStore.userInfo) return;
  try {
    await userStore.fetchUserInfo();
  } catch {
    /* 未登录时由路由守卫处理 */
  }
}

function guardOf(row: TenantMemberRow): 'admin' | 'self' | null {
  return memberGuard(row.userId, managerId.value, selfId.value);
}

/** 按关键字远程检索用户（前 20 条），提交用户编号 */
let userTimer: ReturnType<typeof setTimeout> | null = null;
let userSeq = 0;

async function searchUsers(keyword: string): Promise<void> {
  const seq = ++userSeq;
  userLoading.value = true;
  try {
    const res = await cubeApi.client.get('/Cube/UserSearch', { params: { key: keyword || undefined } });
    if (seq !== userSeq) return;
    const rows = readRecordList(res.data);
    const list = rows
      .map((row) => ({ value: Number(row.Id ?? row.id ?? 0), label: userOptionLabel(row) }))
      .filter((item) => item.value > 0 && !!item.label);
    const current = Number(userId.value);
    const selected = userOptions.value.find((item) => item.value === current);
    if (selected && !list.some((item) => item.value === selected.value)) list.unshift(selected);
    userOptions.value = list;
  } catch {
    if (seq === userSeq) userOptions.value = [];
  } finally {
    if (seq === userSeq) userLoading.value = false;
  }
}

function onUserSearch(keyword: string): void {
  if (userTimer) clearTimeout(userTimer);
  userTimer = setTimeout(() => void searchUsers(keyword.trim()), 300);
}

/** 按页拉完当前租户的成员。接口仍分页，不能只拿第一页就当成全部 */
async function loadAllMembers(id: number, token: number): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  let pageIndex = 1;
  let total: number | null = null;
  while (pageIndex <= MAX_PAGES) {
    if (!loads.isCurrent(token)) return [];
    const res = await cubeApi.client.get('/Admin/TenantUser', { params: { tenantId: id, pageIndex, pageSize: PAGE_SIZE } });
    if (!loads.isCurrent(token)) return [];
    const chunk = readRecordList(res.data);
    total = readPageTotal(res.data) ?? total;
    rows.push(...chunk);
    if (!shouldLoadNextMemberPage(rows.length, chunk.length, PAGE_SIZE, total)) break;
    pageIndex += 1;
  }
  return rows;
}

async function load(): Promise<void> {
  const token = loads.next();
  const id = tenantId.value;
  if (id <= 0) {
    members.value = [];
    tenantName.value = '';
    managerId.value = 0;
    roles.value = [];
    loading.value = false;
    return;
  }
  loading.value = true;
  try {
    const [tenantRes, roleRes] = await Promise.all([
      cubeApi.client.get(`/Admin/Tenant/${id}`),
      cubeApi.client.get('/Admin/Role', { params: { pageSize: 200 } }),
    ]);
    const memberRows = await loadAllMembers(id, token);
    if (!loads.isCurrent(token) || tenantId.value !== id) return;
    const tenant = readRecord(tenantRes.data);
    tenantName.value = String(tenant.name ?? tenant.Name ?? '');
    managerId.value = Number(tenant.managerId ?? tenant.ManagerId ?? 0) || 0;
    members.value = memberRows.map(toMemberRow);
    roles.value = filterTenantRoles(readRecordList(roleRes.data), tenant.roleIds ?? tenant.RoleIds);
  } catch {
    if (!loads.isCurrent(token)) return;
    members.value = [];
    Message.error(t('common.loadFailed'));
  } finally {
    if (loads.isCurrent(token)) loading.value = false;
  }
}

async function addMember(): Promise<void> {
  if (!userId.value) {
    Message.warning(t('tenantMember.needUser'));
    return;
  }
  acting.value = true;
  try {
    await cubeApi.client.post('/Admin/TenantUser/AddMember', null, {
      params: { tenantId: tenantId.value, userId: userId.value, roleIds: roleIds.value.join(',') },
    });
    Message.success(t('tenantMember.addSuccess'));
    userId.value = undefined;
    roleIds.value = [];
    await load();
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('common.operationFailed'));
  } finally {
    acting.value = false;
  }
}

async function toggleMember(row: TenantMemberRow): Promise<void> {
  if (!hasMemberId(row)) {
    Message.error(t('common.operationFailed'));
    return;
  }
  if (guardOf(row) === 'admin' && row.enable) return;
  acting.value = true;
  try {
    await cubeApi.client.post('/Admin/TenantUser/ToggleMember', null, { params: { id: row.id, enable: !row.enable } });
    await load();
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('common.operationFailed'));
  } finally {
    acting.value = false;
  }
}

/** 移除成员：二次确认后提交 */
function removeMember(row: TenantMemberRow): void {
  if (!hasMemberId(row) || guardOf(row)) {
    Message.error(t('common.operationFailed'));
    return;
  }
  Modal.confirm({
    title: t('tenantMember.remove'),
    content: t('tenantMember.removeConfirm', row.userName),
    okText: t('common.delete'),
    cancelText: t('common.cancel'),
    onOk: async () => {
      acting.value = true;
      try {
        await cubeApi.client.post('/Admin/TenantUser/RemoveMember', null, { params: { id: row.id } });
        await load();
      } catch (ex) {
        Message.error(ex instanceof Error ? ex.message : t('common.operationFailed'));
      } finally {
        acting.value = false;
      }
    },
  });
}

function backToTenants(): void {
  router.push('/Admin/Tenant');
}

/**
 * 标准列表页：带 `tenantId` 进入，便于在标准增删改查里查看/新增成员。
 *
 * 动态页已在新增表单按查询参数预填 `tenantId`（SPA-63r），这里的入口只是把用户带到标准列表。
 */
function openStandardList(): void {
  router.push({ path: '/Admin/TenantUser', query: { tenantId: String(tenantId.value) } });
}

watch(tenantId, (id, prev) => {
  if (id === prev) return;
  userId.value = undefined;
  roleIds.value = [];
  members.value = [];
  tenantName.value = '';
  managerId.value = 0;
  roles.value = [];
  void load();
});

onMounted(async () => {
  void searchUsers('');
  await Promise.all([ensureSelfId(), load()]);
});
</script>

<template>
  <div class="tenant-members" data-testid="tenant-members-page">
    <div class="page-head">
      <div>
        <h2 class="page-title">{{ t('tenantMember.title', tenantName || '#' + tenantId) }}</h2>
        <p class="page-desc">{{ t('tenantMember.subtitle') }}</p>
      </div>
      <a-space wrap>
        <a-button @click="backToTenants">{{ t('tenantMember.back') }}</a-button>
        <a-button :disabled="tenantId <= 0" @click="openStandardList">{{ t('tenantMember.standardList') }}</a-button>
        <a-button :loading="loading" @click="load">{{ t('common.refresh') }}</a-button>
      </a-space>
    </div>

    <a-alert v-if="tenantId <= 0" type="warning" show-icon :title="t('tenantMember.needTenant')" />

    <a-card v-else class="add-card" :bordered="false">
      <div class="add-row">
        <a-select
          v-model="userId"
          class="add-user"
          allow-search
          allow-clear
          :loading="userLoading"
          :filter-option="false"
          :options="userOptions"
          :placeholder="t('tenantMember.searchUser')"
          data-testid="tenant-member-user"
          @search="onUserSearch"
        />
        <a-select
          v-model="roleIds"
          class="add-roles"
          multiple
          allow-clear
          :max-tag-count="1"
          :placeholder="t('tenantMember.roles')"
          data-testid="tenant-member-roles"
        >
          <a-option v-for="role in roles" :key="role.id" :value="role.id">{{ role.name }}</a-option>
        </a-select>
        <a-button type="primary" :loading="acting" data-testid="tenant-member-add" @click="addMember">
          {{ t('tenantMember.add') }}
        </a-button>
      </div>
    </a-card>

    <a-card :bordered="false">
      <a-table
        :data="members"
        :loading="loading"
        :pagination="false"
        :bordered="{ cell: true }"
        size="small"
        row-key="id"
        :scroll="{ x: 760 }"
        data-testid="tenant-member-table"
      >
        <template #columns>
          <a-table-column :title="t('tenantMember.user')" data-index="userName" :min-width="160">
            <template #cell="{ record }">
              <span>{{ record.userName }}</span>
            </template>
          </a-table-column>
          <a-table-column :title="t('tenantMember.roles')" data-index="roleNames" :min-width="160">
            <template #cell="{ record }">{{ record.roleNames || '-' }}</template>
          </a-table-column>
          <a-table-column :title="t('tenantMember.status')" data-index="enable" :width="120">
            <template #cell="{ record }">
              <a-tag :color="record.enable ? 'green' : 'gray'">
                {{ record.enable ? t('tenantMember.enable') : t('tenantMember.disable') }}
              </a-tag>
            </template>
          </a-table-column>
          <a-table-column :title="t('tenantMember.joined')" data-index="joinedAt" :width="180" />
          <a-table-column :title="t('tenantMember.actions')" :width="220">
            <template #cell="{ record }">
              <a-space size="mini">
                <a-link
                  v-if="guardOf(record) !== 'admin' || !record.enable"
                  :disabled="acting"
                  @click="toggleMember(record)"
                >
                  {{ record.enable ? t('tenantMember.disable') : t('tenantMember.enable') }}
                </a-link>
                <a-link v-if="!guardOf(record)" status="danger" :disabled="acting" @click="removeMember(record)">
                  {{ t('tenantMember.remove') }}
                </a-link>
                <span v-if="guardOf(record) === 'admin'" class="muted">{{ t('tenantMember.admin') }}</span>
                <span v-else-if="guardOf(record) === 'self'" class="muted">{{ t('tenantMember.self') }}</span>
              </a-space>
            </template>
          </a-table-column>
        </template>
        <!-- 空状态放在表格插槽中（不放进 #columns，避免 slot 内嵌 slot 的编译歧义） -->
        <template #empty>
          <a-empty :description="t('tenantMember.empty')" />
        </template>
      </a-table>
    </a-card>
  </div>
</template>

<style scoped>
.tenant-members {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 0 16px 16px;
}
.page-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
  flex-wrap: wrap;
}
.page-title {
  margin: 0;
  font-size: 20px;
}
.page-desc,
.muted {
  margin: 4px 0 0;
  color: var(--color-text-3);
  font-size: 13px;
}
.add-row {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}
.add-user {
  width: 280px;
}
.add-roles {
  width: 280px;
}
@media (max-width: 768px) {
  .add-row {
    flex-direction: column;
    align-items: stretch;
  }
  .add-user,
  .add-roles {
    width: 100%;
  }
}
</style>
