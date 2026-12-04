/**
 * 自定义渲染器注册表（C-13）。
 *
 * 后端 `meta` 可以通过以下字段声明"前端渲染"：
 * - 列：`field.view` 或 `field.props.renderer`
 * - 工具栏：`item.kind = 'custom'` + `item.renderer`
 * - 整页：`meta.ui.view`
 *
 * 皮肤在这里注册渲染器；未注册的声明按默认渲染处理（自定义工具栏按钮隐藏，避免出现点不动的按钮）。
 */
import type { Component, VNode } from 'vue';
import type { DataField, ToolbarItem } from '@newlifex/cube';

/** 单元格渲染上下文 */
export interface FieldRenderContext {
  /** 字段元数据 */
  field: DataField;
  /** 当前行数据 */
  record: Record<string, unknown>;
  /** 原始值 */
  value: unknown;
  /** 默认格式化文本 */
  text: string;
}

/** 单元格渲染器：返回 VNode / 文本；返回空表示走默认渲染 */
export type FieldRenderer = (ctx: FieldRenderContext) => VNode | string | null | undefined;

/** 工具栏渲染上下文 */
export interface ToolbarRenderContext {
  /** 当前选中主键 */
  selectedKeys: (string | number)[];
  /** 当前查询条件 */
  query: Record<string, unknown>;
  /** 实体路径，如 /Admin/User */
  type: string;
}

/** 工具栏渲染器（自定义批量/行操作） */
export type ToolbarRenderer = (item: ToolbarItem, ctx: ToolbarRenderContext) => void | Promise<void>;

const fieldRenderers = new Map<string, FieldRenderer>();
const toolbarRenderers = new Map<string, ToolbarRenderer>();
const pageRenderers = new Map<string, Component>();

/** 注册单元格渲染器 */
export function registerFieldRenderer(name: string, renderer: FieldRenderer): void {
  if (name) fieldRenderers.set(name, renderer);
}

/** 取单元格渲染器 */
export function getFieldRenderer(name?: string | null): FieldRenderer | undefined {
  return name ? fieldRenderers.get(name) : undefined;
}

/** 注册工具栏渲染器 */
export function registerToolbarRenderer(name: string, renderer: ToolbarRenderer): void {
  if (name) toolbarRenderers.set(name, renderer);
}

/** 取工具栏渲染器 */
export function getToolbarRenderer(name?: string | null): ToolbarRenderer | undefined {
  return name ? toolbarRenderers.get(name) : undefined;
}

/** 注册整页渲染器（M3 自定义页） */
export function registerPageRenderer(name: string, component: Component): void {
  if (name) pageRenderers.set(name, component);
}

/** 取整页渲染器 */
export function getPageRenderer(name?: string | null): Component | undefined {
  return name ? pageRenderers.get(name) : undefined;
}

/** 清空注册表（单测用） */
export function clearRenderers(): void {
  fieldRenderers.clear();
  toolbarRenderers.clear();
  pageRenderers.clear();
}
