import { describe, expect, it } from 'vitest';
import type { TabItem } from '@newlifex/cube';
import { clampTabMenuPosition, getTabContextMenuState } from '@/utils/tabMenu';

const home: TabItem = { id: '/home', path: '/home', fullPath: '/home', title: '首页', closable: false };
const tabA: TabItem = { id: '/a', path: '/a', fullPath: '/a', title: 'A', closable: true };
const tabB: TabItem = { id: '/b', path: '/b', fullPath: '/b', title: 'B', closable: true };

describe('页签右键菜单状态', () => {
  it('右键固定首页：可刷新和关闭其他，关闭当前置灰', () => {
    expect(getTabContextMenuState([home, tabA, tabB], '/home')).toEqual({
      refresh: true,
      close: false,
      closeOthers: true,
      closeAll: true,
    });
  });

  it('仅剩首页时关闭类菜单全部置灰', () => {
    expect(getTabContextMenuState([home], '/home')).toEqual({
      refresh: true,
      close: false,
      closeOthers: false,
      closeAll: false,
    });
  });

  it('普通页签：关闭当前、关闭其他和关闭全部均可用', () => {
    expect(getTabContextMenuState([home, tabA], '/a')).toEqual({
      refresh: true,
      close: true,
      closeOthers: false,
      closeAll: true,
    });
  });

  it('目标不存在或列表为空时全部不可用', () => {
    const empty = { refresh: false, close: false, closeOthers: false, closeAll: false };
    expect(getTabContextMenuState([home], '/missing')).toEqual(empty);
    expect(getTabContextMenuState(null, '/home')).toEqual(empty);
    expect(getTabContextMenuState([], '/home')).toEqual(empty);
  });
});

describe('页签右键菜单位置', () => {
  it('靠近右下角时回收到视口内', () => {
    expect(clampTabMenuPosition(1010, 790, 160, 170, 1024, 768)).toEqual({ left: 856, top: 590 });
  });

  it('常规位置保留鼠标坐标', () => {
    expect(clampTabMenuPosition(40, 50, 160, 170, 1024, 768)).toEqual({ left: 40, top: 50 });
  });

  it('视口小于菜单时仍保留安全边距', () => {
    expect(clampTabMenuPosition(-20, -10, 160, 170, 120, 100)).toEqual({ left: 8, top: 8 });
  });
});
