<script setup lang="ts">
/**
 * 页签右键菜单。
 *
 * 右键任意页签（或按 Shift+F10 / 菜单键）打开，动作只作用于目标页签。
 * 菜单挂到 body 并收拢在视口内；点击外部、Esc、滚动或窗口缩放时关闭。
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import type { TabItem } from '@newlifex/cube';
import { IconClose, IconCloseCircle, IconMinusCircle, IconRefresh } from '@arco-design/web-vue/es/icon';
import { t } from '@/utils/i18n';
import {
  clampTabMenuPosition,
  getTabContextMenuState,
  type TabMenuAction,
  type TabMenuPoint,
} from '@/utils/tabMenu';

type MenuEvent = MouseEvent | KeyboardEvent;

const props = defineProps<{
  tabs: TabItem[];
  activeId: string;
}>();

const emit = defineEmits<{
  (e: 'select', action: TabMenuAction, tab: TabItem): void;
}>();

const visible = ref(false);
const targetId = ref('');
const menuEl = ref<HTMLElement | null>(null);
const position = ref<TabMenuPoint>({ left: 0, top: 0 });
let pointer = { x: 0, y: 0 };
let listening = false;

const target = computed(() => props.tabs.find((tab) => tab.id === targetId.value) ?? null);
const state = computed(() => getTabContextMenuState(props.tabs, targetId.value));
const menuStyle = computed(() => ({
  left: `${position.value.left}px`,
  top: `${position.value.top}px`,
}));

function placeMenu() {
  const el = menuEl.value;
  const width = el?.offsetWidth || 168;
  const height = el?.offsetHeight || 168;
  position.value = clampTabMenuPosition(
    pointer.x,
    pointer.y,
    width,
    height,
    window.innerWidth,
    window.innerHeight,
  );
}

/**
 * 打开菜单。
 *
 * @param event 触发事件；鼠标取坐标，键盘以当前目标元素底边定位
 * @param tab 目标页签
 */
async function open(event: MenuEvent, tab: TabItem) {
  event.preventDefault();
  event.stopPropagation();

  if ('clientX' in event && event.type === 'contextmenu') {
    pointer = { x: event.clientX, y: event.clientY };
  } else {
    const anchor = event.currentTarget as HTMLElement | null;
    const rect = anchor?.getBoundingClientRect();
    pointer = rect ? { x: rect.left + 4, y: rect.bottom } : { x: 0, y: 0 };
  }

  targetId.value = tab.id;
  visible.value = true;
  placeMenu();
  addListeners();
  await nextTick();
  placeMenu();
}

function close() {
  if (!visible.value) return;
  visible.value = false;
  targetId.value = '';
  removeListeners();
}

function select(action: TabMenuAction) {
  const tab = target.value;
  if (!tab) {
    close();
    return;
  }
  close();
  emit('select', action, { ...tab });
}

function onOutsidePointer(event: Event) {
  const node = event.target as Node | null;
  if (node && menuEl.value?.contains(node)) return;
  close();
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') close();
}

function onDismiss() {
  close();
}

function addListeners() {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  document.addEventListener('mousedown', onOutsidePointer, true);
  document.addEventListener('touchstart', onOutsidePointer, true);
  document.addEventListener('keydown', onKeydown, true);
  window.addEventListener('scroll', onDismiss, true);
  window.addEventListener('resize', onDismiss);
  window.addEventListener('blur', onDismiss);
}

function removeListeners() {
  if (!listening || typeof document === 'undefined') return;
  listening = false;
  document.removeEventListener('mousedown', onOutsidePointer, true);
  document.removeEventListener('touchstart', onOutsidePointer, true);
  document.removeEventListener('keydown', onKeydown, true);
  window.removeEventListener('scroll', onDismiss, true);
  window.removeEventListener('resize', onDismiss);
  window.removeEventListener('blur', onDismiss);
}

watch(
  () => props.tabs.map((tab) => tab.id).join('\u0001'),
  () => {
    if (visible.value && !target.value) close();
  },
);

onBeforeUnmount(removeListeners);

defineExpose({ open, close });
</script>

<template>
  <Teleport to="body">
    <div
      v-if="visible && target"
      ref="menuEl"
      class="tab-context-menu"
      role="menu"
      :style="menuStyle"
      @contextmenu.prevent
    >
      <button
        type="button"
        class="tab-context-item"
        role="menuitem"
        data-action="refresh"
        @click="select('refresh')"
      >
        <span class="tab-context-icon" aria-hidden="true"><icon-refresh /></span>
        <span>{{ t('layout.tabs.refreshCurrent') }}</span>
      </button>
      <div class="tab-context-separator" role="separator" />
      <button
        type="button"
        class="tab-context-item"
        role="menuitem"
        data-action="close"
        :disabled="!state.close"
        @click="select('close')"
      >
        <span class="tab-context-icon" aria-hidden="true"><icon-close /></span>
        <span>{{ t('layout.tabs.close') }}</span>
      </button>
      <button
        type="button"
        class="tab-context-item"
        role="menuitem"
        data-action="close-others"
        :disabled="!state.closeOthers"
        @click="select('closeOthers')"
      >
        <span class="tab-context-icon" aria-hidden="true"><icon-minus-circle /></span>
        <span>{{ t('layout.tabs.closeOthers') }}</span>
      </button>
      <button
        type="button"
        class="tab-context-item"
        role="menuitem"
        data-action="close-all"
        :disabled="!state.closeAll"
        @click="select('closeAll')"
      >
        <span class="tab-context-icon" aria-hidden="true"><icon-close-circle /></span>
        <span>{{ t('layout.tabs.closeAll') }}</span>
      </button>
    </div>
  </Teleport>
</template>

<style scoped>
.tab-context-menu {
  position: fixed;
  z-index: 2100;
  min-width: 152px;
  padding: 4px;
  border: 1px solid var(--color-border-2);
  border-radius: 6px;
  background: var(--color-bg-5);
  box-shadow: 0 4px 12px rgb(0 0 0 / 12%);
}

.tab-context-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 12px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--color-text-1);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}

.tab-context-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 16px;
  height: 16px;
  color: currentColor;
  font-size: 16px;
}

.tab-context-icon :deep(svg) {
  width: 16px;
  height: 16px;
}

.tab-context-item:hover:not(:disabled) {
  background: var(--color-fill-2);
  color: rgb(var(--primary-6));
}

.tab-context-item:focus-visible {
  outline: 2px solid rgb(var(--primary-6));
  outline-offset: -2px;
}

.tab-context-item:disabled {
  color: var(--color-text-4);
  cursor: not-allowed;
}

.tab-context-separator {
  height: 1px;
  margin: 4px 0;
  background: var(--color-border-1);
}
</style>
