<template>
  <div class="permission-page">
    <a-card :bordered="false">
      <template #title>{{ t('admin.permission.title') }}</template>
      <template #extra>
        <a-space>
          <a-select v-model="roleId" :placeholder="t('选择角色')" style="width: 220px" :loading="rolesLoading" @change="loadTree">
            <a-option v-for="role in roles" :key="role.id" :value="role.id">
              {{ role.name }}{{ role.isSystem ? t('（系统）') : '' }}
            </a-option>
          </a-select>
          <a-button type="primary" :loading="saving" :disabled="!roleId" @click="save">
            {{ t('admin.permission.save') }}
          </a-button>
          <a-button :disabled="!roleId" @click="loadTree">{{ t('common.refresh') }}</a-button>
        </a-space>
      </template>

      <!-- SPA-49r：整菜单快捷操作（全部 / 只读 / 清空） -->
      <div class="bulk-bar" data-testid="permission-bulk">
        <a-space wrap>
          <a-button size="small" :disabled="!roleId || !bulkEnabled.all" data-testid="permission-bulk-all" @click="applyBulkToAll('all')">
            {{ t('permission.grantAll') }}
          </a-button>
          <a-button size="small" :disabled="!roleId || !bulkEnabled.read" data-testid="permission-bulk-read" @click="applyBulkToAll('read')">
            {{ t('permission.grantReadOnly') }}
          </a-button>
          <a-button size="small" status="danger" :disabled="!roleId || !bulkEnabled.none" data-testid="permission-bulk-none" @click="applyBulkToAll('none')">
            {{ t('permission.revokeAll') }}
          </a-button>
        </a-space>
        <span v-if="restricted" class="restricted-hint" data-testid="permission-restricted">
          {{ t('permission.restrictedHint') }}
        </span>
      </div>

      <a-alert class="hint" type="info" show-icon :title="t('勾选菜单与权限位。父级勾选会同步到所有子菜单；部分勾选显示为半选。')" />

      <a-spin :loading="loading" style="width: 100%">
        <a-table
          :columns="columns"
          :data="rows"
          :pagination="false"
          size="small"
          row-key="id"
          :bordered="{ cell: true }"
          :scroll="{ x: 880 }"
        >
          <template #menu="{ record }">
            <span :style="{ paddingLeft: record.depth * 16 + 'px' }">
              <icon-down v-if="record.children?.length" class="tree-mark" />
              {{ record.displayName || record.name }}
            </span>
          </template>
          <template v-for="flag in flagColumns" :key="flag.value" #[`flag-${flag.value}`]="{ record }">
            <a-checkbox
              :model-value="hasFlag(record.id, flag.value)"
              :indeterminate="isIndeterminate(record, flag.value)"
              :disabled="!canToggle(record, flag.value)"
              @change="(checked: any) => toggle(record, flag.value, !!checked)"
            />
          </template>
        </a-table>
      </a-spin>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { Message } from '@arco-design/web-vue';
import { IconDown } from '@arco-design/web-vue/es/icon';
import cubeApi from '@/api';
import { t } from '@/utils/i18n';
import {
  applyBulk,
  bulkAvailability,
  canToggleFlag,
  toPermissionString,
  type PermissionBulkKind,
  type PermissionMenuNode,
} from '@/utils/permission';

interface PermissionFlagItem {
  value: number;
  name: string;
}

interface PermissionNode extends PermissionMenuNode {
  flags?: PermissionFlagItem[];
  depth?: number;
}

interface RoleRow {
  id: number;
  name: string;
  isSystem?: boolean;
}

const roles = ref<RoleRow[]>([]);
const rolesLoading = ref(false);
const roleId = ref<number | undefined>();
const loading = ref(false);
const saving = ref(false);
const tree = ref<PermissionNode[]>([]);
/** 角色对各菜单的授权位 */
const grants = reactive<Map<number, number>>(new Map());
/** 受限模式（租户管理员）：只能改动自己拥有的权限位 */
const restricted = ref(false);

const flagNames = computed(() => {
  const map = new Map<number, string>();
  const walk = (nodes: PermissionNode[]) => {
    for (const node of nodes) {
      for (const flag of node.flags ?? []) {
        if (!map.has(flag.value)) map.set(flag.value, flag.name);
      }
      if (node.children?.length) walk(node.children);
    }
  };
  walk(tree.value);
  return map;
});

const flagColumns = computed(() =>
  Array.from(flagNames.value.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([value, name]) => ({ value, name })),
);

const columns = computed(() => [
  { title: t('admin.permission.menu'), dataIndex: 'displayName', slotName: 'menu', width: 260 },
  ...flagColumns.value.map((flag) => ({
    title: flag.name,
    dataIndex: `flag-${flag.value}`,
    slotName: `flag-${flag.value}`,
    width: 96,
    align: 'center' as const,
  })),
]);

/** 树 → 平铺（带层级缩进），便于表格横向对比权限位 */
const rows = computed(() => {
  const result: PermissionNode[] = [];
  const walk = (nodes: PermissionNode[], depth: number) => {
    for (const node of nodes) {
      result.push({ ...node, depth });
      if (node.children?.length) walk(node.children, depth + 1);
    }
  };
  walk(tree.value, 0);
  return result;
});

function flatten(nodes: PermissionNode[]): PermissionNode[] {
  const result: PermissionNode[] = [];
  const walk = (items: PermissionNode[]) => {
    for (const item of items) {
      result.push(item);
      if (item.children?.length) walk(item.children);
    }
  };
  walk(nodes);
  return result;
}

function hasFlag(id: number, flag: number): boolean {
  return ((grants.get(id) ?? 0) & flag) === flag;
}

/** 半选：自身未勾选，但存在已勾选的子菜单 */
function isIndeterminate(node: PermissionNode, flag: number): boolean {
  if (hasFlag(node.id, flag)) return false;
  return flatten(node.children ?? []).some((child) => hasFlag(child.id, flag));
}

/** 勾选联动：父级 → 全部子级（同权限位） */
function toggle(node: PermissionNode, flag: number, checked: boolean) {
  const apply = (item: PermissionNode) => {
    const current = grants.get(item.id) ?? 0;
    grants.set(item.id, checked ? current | flag : current & ~flag);
    for (const child of item.children ?? []) apply(child);
  };
  apply(node);
  grants.set(node.id, grants.get(node.id) ?? 0);
}

/** 受限模式下该位是否可改（未拥有的位置灰，不给点） */
function canToggle(node: PermissionNode, flag: number): boolean {
  return canToggleFlag({ ...node, granted: grants.get(node.id) ?? node.granted ?? 0 }, flag, restricted.value);
}

/** 批量操作按钮的可用性（整树都无从改动时禁用，避免点了没反应） */
const bulkEnabled = computed(() =>
  bulkAvailability(
    tree.value.map((node) => ({ ...node, granted: grants.get(node.id) ?? node.granted ?? 0 })),
    restricted.value,
  ),
);

/**
 * 整菜单快捷操作：全部 / 只读 / 清空。
 *
 * 逐节点计算新掩码后写回 `grants`，受限节点只改动自己拥有的位。
 *
 * @param kind 操作类型
 */
function applyBulkToAll(kind: PermissionBulkKind) {
  if (!roleId.value) return;
  const merged = tree.value.map((node) => ({ ...node, granted: grants.get(node.id) ?? node.granted ?? 0 }));
  for (const [id, mask] of applyBulk(merged, kind, restricted.value)) grants.set(id, mask);
}

async function loadRoles() {
  rolesLoading.value = true;
  try {
    const res = await cubeApi.page.getList('/Admin/Role', { pageSize: 100 });
    roles.value = ((res.data as unknown as RoleRow[]) ?? []);
    if (!roleId.value && roles.value.length) roleId.value = roles.value[0].id;
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('角色列表加载失败'));
  } finally {
    rolesLoading.value = false;
  }
}

async function loadTree() {
  if (!roleId.value) return;
  loading.value = true;
  try {
    const res = await cubeApi.client.get('/api/Admin/Role/PermissionTree', { params: { roleId: roleId.value } });
    const data = res.data?.data ?? res.data ?? {};
    tree.value = data.tree ?? [];
    // 受限标记（SPA-49r）：租户管理员只能改动自己拥有的权限位
    restricted.value = data.restricted === true || data.restricted === 'true';
    grants.clear();
    for (const node of flatten(tree.value)) grants.set(node.id, Number(node.granted ?? 0));
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('权限树加载失败'));
  } finally {
    loading.value = false;
  }
}

async function save() {
  if (!roleId.value) return;
  saving.value = true;
  try {
    // 权限串格式与 MVC SetPermission 一致：`资源ID#权限位`，逗号分隔，0 位不提交
    const permission = toPermissionString(grants);
    const res = await cubeApi.client.post('/api/Admin/Role/SavePermission', { roleId: roleId.value, permission });
    if (res.data?.code && res.data.code !== 0) throw new Error(res.data.message || t('保存失败'));
    Message.success(t('admin.permission.saved'));
    await loadTree();
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('保存失败'));
  } finally {
    saving.value = false;
  }
}

onMounted(async () => {
  await loadRoles();
  await loadTree();
});
</script>

<style scoped>
.permission-page {
  padding: 0 16px 16px;
}
.hint {
  margin-bottom: 12px;
}
.bulk-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.restricted-hint {
  color: var(--color-text-3);
  font-size: 12px;
}
.tree-mark {
  font-size: 12px;
  color: var(--color-text-3);
  margin-right: 4px;
}
</style>
