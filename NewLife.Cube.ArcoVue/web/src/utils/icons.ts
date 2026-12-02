/**
 * 图标映射：后端菜单/字段保存的是 FontAwesome 等图标名，
 * 皮肤内统一映射到 Arco 图标组件；无法识别时回退通用图标。
 */
import type { Component } from 'vue';
import {
  IconApps,
  IconBarChart,
  IconBook,
  IconCalendar,
  IconClockCircle,
  IconDashboard,
  IconEmail,
  IconFile,
  IconFolder,
  IconLanguage,
  IconHome,
  IconList,
  IconLock,
  IconMindMapping,
  IconNotification,
  IconSafe,
  IconSettings,
  IconStorage,
  IconUser,
  IconUserGroup,
} from '@arco-design/web-vue/es/icon';

/** 图标名 → Arco 组件 */
const ICON_MAP: Record<string, Component> = {
  'icon-apps': IconApps,
  'icon-bar-chart': IconBarChart,
  'icon-book': IconBook,
  'icon-calendar': IconCalendar,
  'icon-clock-circle': IconClockCircle,
  'icon-dashboard': IconDashboard,
  'icon-email': IconEmail,
  'icon-file': IconFile,
  'icon-folder': IconFolder,
  'icon-globe': IconLanguage,
  'icon-home': IconHome,
  'icon-line-chart': IconBarChart,
  'icon-list': IconList,
  'icon-lock': IconLock,
  'icon-mind-mapping': IconMindMapping,
  'icon-notification': IconNotification,
  'icon-safe': IconSafe,
  'icon-settings': IconSettings,
  'icon-storage': IconStorage,
  'icon-user': IconUser,
  'icon-user-group': IconUserGroup,
};

/** FontAwesome → Arco 名称（与 utils/menu.resolveMenuIcon 保持同一张表） */
const FA_MAP: Record<string, string> = {
  'fa-home': 'icon-home',
  'fa-dashboard': 'icon-dashboard',
  'fa-user': 'icon-user',
  'fa-users': 'icon-user-group',
  'fa-cog': 'icon-settings',
  'fa-cogs': 'icon-settings',
  'fa-gear': 'icon-settings',
  'fa-gears': 'icon-settings',
  'fa-table': 'icon-list',
  'fa-list': 'icon-list',
  'fa-file': 'icon-file',
  'fa-folder': 'icon-folder',
  'fa-chart': 'icon-bar-chart',
  'fa-bar-chart': 'icon-bar-chart',
  'fa-line-chart': 'icon-line-chart',
  'fa-calendar': 'icon-calendar',
  'fa-clock': 'icon-clock-circle',
  'fa-book': 'icon-book',
  'fa-shield': 'icon-safe',
  'fa-lock': 'icon-lock',
  'fa-globe': 'icon-globe',
  'fa-sitemap': 'icon-mind-mapping',
  'fa-database': 'icon-storage',
  'fa-envelope': 'icon-email',
  'fa-bell': 'icon-notification',
  'fa-cube': 'icon-apps',
  'fa-apps': 'icon-apps',
};

/** 图标选择器候选（名称即保存值） */
export const ICON_OPTIONS: string[] = [
  'icon-home',
  'icon-dashboard',
  'icon-apps',
  'icon-user',
  'icon-user-group',
  'icon-settings',
  'icon-list',
  'icon-file',
  'icon-folder',
  'icon-bar-chart',
  'icon-line-chart',
  'icon-calendar',
  'icon-clock-circle',
  'icon-book',
  'icon-safe',
  'icon-lock',
  'icon-globe',
  'icon-mind-mapping',
  'icon-storage',
  'icon-email',
  'icon-notification',
];

/**
 * 解析图标名对应的 Arco 组件。
 *
 * @param name 保存的图标名（icon-* 或 fa-*）
 * @returns 组件；未识别返回 undefined
 */
export function resolveIconComponent(name?: string | null): Component | undefined {
  const text = (name ?? '').trim().toLowerCase();
  if (!text) return undefined;
  const mapped = FA_MAP[text] ?? text;
  return ICON_MAP[mapped];
}

/** 候选图标列表（用于图标选择器） */
export function iconOptions(): string[] {
  return ICON_OPTIONS;
}
