<template>
  <a-popover trigger="click" position="bl" @popup-visible-change="onVisibleChange">
    <a-button>
      <template #icon><icon-settings /></template>
      列设置
    </a-button>
    <template #content>
      <div class="column-setting">
        <div class="column-header">
          <span>显示列与顺序</span>
          <a-link @click="reset">恢复默认</a-link>
        </div>
        <div class="column-list">
          <div v-for="(item, index) in orderedFields" :key="item.name" class="column-row">
            <a-checkbox :model-value="!hidden.has(item.name.toLowerCase())" @change="(v: any) => toggle(item.name, !!v)">
              {{ item.header || item.displayName || item.name }}
            </a-checkbox>
            <a-space size="mini">
              <a-button size="mini" type="text" :disabled="index === 0" @click="move(index, -1)">
                <template #icon><icon-up /></template>
              </a-button>
              <a-button size="mini" type="text" :disabled="index === orderedFields.length - 1" @click="move(index, 1)">
                <template #icon><icon-down /></template>
              </a-button>
            </a-space>
          </div>
        </div>
      </div>
    </template>
  </a-popover>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { IconDown, IconSettings, IconUp } from '@arco-design/web-vue/es/icon';
import type { DataField } from '@newlifex/cube';
import type { ColumnPrefs } from '@/utils/prefs';

const props = defineProps<{
  fields: DataField[];
}>();

const prefs = defineModel<ColumnPrefs>({ required: true });

const emit = defineEmits<{
  (e: 'change', prefs: ColumnPrefs): void;
}>();

const names = ref<string[]>([]);
const hidden = ref<Set<string>>(new Set());

function syncFromPrefs() {
  const order = prefs.value.order?.length ? prefs.value.order : props.fields.map((field) => field.name);
  const byName = new Map(props.fields.map((field) => [field.name.toLowerCase(), field]));
  const ordered: string[] = [];
  for (const name of order) {
    const field = byName.get(name.toLowerCase());
    if (field && !ordered.includes(field.name)) ordered.push(field.name);
  }
  for (const field of props.fields) {
    if (!ordered.includes(field.name)) ordered.push(field.name);
  }
  names.value = ordered;

  const nextHidden = new Set((prefs.value.hidden ?? []).map((name) => name.toLowerCase()));
  for (const field of props.fields) {
    // 元数据默认不可见的列保持隐藏，除非用户显式打开
    if (field.visible === false && !(prefs.value.order ?? []).length) nextHidden.add(field.name.toLowerCase());
  }
  hidden.value = nextHidden;
}

watch(() => props.fields, syncFromPrefs, { immediate: true, deep: false });
watch(prefs, syncFromPrefs, { deep: true });

const orderedFields = computed(() => {
  const byName = new Map(props.fields.map((field) => [field.name, field]));
  return names.value.map((name) => byName.get(name)).filter((field): field is DataField => !!field);
});

function publish() {
  const orders = orderedFields.value.map((field) => field.name);
  const hiddenNames = orderedFields.value.filter((field) => hidden.value.has(field.name.toLowerCase())).map((field) => field.name);
  const next: ColumnPrefs = { order: orders, hidden: hiddenNames };
  emit('change', next);
}

function toggle(name: string, checked: boolean) {
  const key = name.toLowerCase();
  if (checked) hidden.value.delete(key);
  else hidden.value.add(key);
  hidden.value = new Set(hidden.value);
  publish();
}

function move(index: number, delta: number) {
  const target = index + delta;
  if (target < 0 || target >= names.value.length) return;
  const next = [...names.value];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  names.value = next;
  publish();
}

function reset() {
  const order = props.fields.map((field) => field.name);
  const defaultHidden = props.fields.filter((field) => field.visible === false).map((field) => field.name);
  emit('change', { order, hidden: defaultHidden });
  names.value = order;
  hidden.value = new Set(defaultHidden.map((name) => name.toLowerCase()));
}

function onVisibleChange() {
  syncFromPrefs();
}
</script>

<style scoped>
.column-setting {
  width: 260px;
}
.column-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  color: var(--color-text-2);
  font-size: 13px;
}
.column-list {
  max-height: 320px;
  overflow-y: auto;
}
.column-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 3px 0;
}
</style>
