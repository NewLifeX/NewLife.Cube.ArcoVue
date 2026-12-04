import { describe, expect, it } from 'vitest';
import type { MenuItem } from '@newlifex/cube';
import {
  breadcrumbOf,
  filterMenus,
  filterVisibleMenus,
  matchMenu,
  menuTarget,
  normalizeMenuUrl,
  quickLinks,
  searchMenuItems,
} from '@/utils/menu';

const menus = [
  {
    id: 1,
    name: 'School',
    displayName: '教务系统',
    parentId: 0,
    url: '~/School',
    pinYin: 'jiaowuxitong',
    initials: 'jwxt',
    visible: true,
    children: [
      { id: 2, name: 'Class', displayName: '班级', parentId: 1, url: '/School/Class', pinYin: 'banji', initials: 'bj' },
      { id: 3, name: 'Student', displayName: '学生', parentId: 1, url: '/School/Student', pinYin: 'xuesheng', initials: 'xs' },
    ],
  },
  {
    id: 4,
    name: 'Hidden',
    displayName: '隐藏菜单',
    parentId: 0,
    url: '',
    visible: false,
    children: [{ id: 5, name: 'Report', displayName: '报表', parentId: 4, url: '/Hidden/Report' }],
  },
  {
    id: 6,
    name: 'External',
    displayName: '外部链接',
    parentId: 0,
    url: 'https://example.com/docs',
    newWindow: true,
  },
] as unknown as MenuItem[];

describe('菜单渲染与搜索', () => {
  it('归一化菜单地址：去掉 ~ 前缀并补前导斜杠', () => {
    expect(normalizeMenuUrl('~/Admin/User')).toBe('/Admin/User');
    expect(normalizeMenuUrl('Admin/User')).toBe('/Admin/User');
    expect(normalizeMenuUrl('https://example.com/a')).toBe('https://example.com/a');
    expect(normalizeMenuUrl('')).toBe('');
    expect(normalizeMenuUrl(null)).toBe('');
  });

  it('visible=false 的节点被过滤，但有可见子节点时保留目录入口', () => {
    const result = filterVisibleMenus(menus);
    const names = result.map((item) => item.name);
    expect(names).toContain('School');
    expect(names).toContain('External');
    // 不可见目录仍有可见子节点时保留目录本身，否则子菜单会丢失入口
    const hidden = result.find((item) => item.name === 'Hidden');
    expect(hidden?.children?.map((child) => child.name)).toEqual(['Report']);

    // 既不可见又没有可见子节点的叶子必须被过滤
    const withHiddenLeaf = [
      ...menus,
      { id: 9, name: 'Ghost', displayName: '幽灵', parentId: 0, url: '/Ghost', visible: false },
    ] as unknown as MenuItem[];
    expect(filterVisibleMenus(withHiddenLeaf).map((item) => item.name)).not.toContain('Ghost');
  });

  it('拼音全拼与首字母都能命中菜单', () => {
    expect(matchMenu(menus[0], 'jiaowu')).toBe(true);
    expect(matchMenu(menus[0], 'jwxt')).toBe(true);
    expect(matchMenu(menus[0], '教务')).toBe(true);
    expect(matchMenu(menus[0], 'zzz')).toBe(false);
  });

  it('搜索保留祖先链并支持拼音', () => {
    const byPinyin = filterMenus(menus, 'xs');
    expect(byPinyin).toHaveLength(1);
    expect(byPinyin[0].children?.map((item) => item.name)).toEqual(['Student']);

    const byInitials = searchMenuItems(menus, 'bj');
    expect(byInitials.map((item) => item.name)).toEqual(['Class']);
  });

  it('快捷入口只取可跳转的根菜单，过滤外链', () => {
    const quick = quickLinks(menus);
    expect(quick.map((item) => item.name)).toEqual(['School']);
    expect(quickLinks(menus, 'jwxt').map((item) => item.name)).toEqual(['School']);
  });

  it('newWindow 菜单在新窗口打开', () => {
    expect(menuTarget(menus[2])).toBe('_blank');
    expect(menuTarget(menus[0])).toBe('_self');
  });

  it('面包屑跳过根节点', () => {
    expect(breadcrumbOf([menus[0], ...(menus[0].children as MenuItem[])])).toEqual(['班级', '学生']);
  });
});
