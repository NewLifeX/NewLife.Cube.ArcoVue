/**
 * 页签右键菜单纯逻辑：动作可用状态与视口内定位。
 *
 * 动作始终作用于右键目标页签；固定标签不可单独关闭，但仍可执行「关闭其他/全部」。
 */
import type { TabItem } from '@newlifex/cube';

/** 页签右键菜单动作 */
export type TabMenuAction = 'refresh' | 'close' | 'closeOthers' | 'closeAll';

/** 菜单各项是否可用 */
export interface TabMenuState {
  /** 刷新始终可用（目标存在时） */
  refresh: boolean;
  /** 目标页签可关闭 */
  close: boolean;
  /** 存在其它可关闭的页签 */
  closeOthers: boolean;
  /** 存在可关闭的页签 */
  closeAll: boolean;
}

/** 菜单位置 */
export interface TabMenuPoint {
  left: number;
  top: number;
}

/** 菜单与视口边缘的安全距离 */
export const TAB_MENU_GAP = 8;

/**
 * 计算页签右键菜单各项可用状态。
 *
 * @param tabs 当前页签列表
 * @param id 右键目标页签 id
 * @returns 菜单项可用状态；目标不存在时全部不可用
 */
export function getTabContextMenuState(
  tabs: readonly TabItem[] | null | undefined,
  id: string,
): TabMenuState {
  const list = tabs ?? [];
  const target = list.find((item) => item.id === id);
  if (!target) return { refresh: false, close: false, closeOthers: false, closeAll: false };

  return {
    refresh: true,
    close: target.closable === true,
    closeOthers: list.some((item) => item.closable === true && item.id !== id),
    closeAll: list.some((item) => item.closable === true),
  };
}

/**
 * 将右键菜单位置收拢到视口内，优先保留鼠标坐标。
 *
 * @param x 触发位置横坐标
 * @param y 触发位置纵坐标
 * @param menuWidth 菜单实际宽度
 * @param menuHeight 菜单实际高度
 * @param viewportWidth 视口宽度
 * @param viewportHeight 视口高度
 * @param gap 视口安全边距
 * @returns 不超出视口的菜单位置
 */
export function clampTabMenuPosition(
  x: number,
  y: number,
  menuWidth: number,
  menuHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  gap = TAB_MENU_GAP,
): TabMenuPoint {
  const maxLeft = Math.max(gap, viewportWidth - menuWidth - gap);
  const maxTop = Math.max(gap, viewportHeight - menuHeight - gap);

  return {
    left: Math.min(Math.max(x, gap), maxLeft),
    top: Math.min(Math.max(y, gap), maxTop),
  };
}
