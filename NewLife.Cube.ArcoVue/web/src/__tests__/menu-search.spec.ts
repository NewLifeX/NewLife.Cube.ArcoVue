import { describe, expect, it } from 'vitest';
import type { MenuItem } from '@newlifex/cube';
import {
  breadcrumbOf,
  filterMenus,
  filterTenantPlatformMenus,
  filterVisibleMenus,
  findMenuChain,
  findPageMenu,
  isSearchableMenu,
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
    expect(normalizeMenuUrl('/~/Admin/User')).toBe('/Admin/User');
    expect(normalizeMenuUrl('/~/Admin/User?Id=1#top')).toBe('/Admin/User?Id=1#top');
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

describe('菜单搜索 searchable 规则', () => {
  const node = (id: number, displayName: string, url: string, extra: Record<string, unknown> = {}) =>
    ({ id, name: `M${id}`, displayName, parentId: 0, url, visible: true, children: [], ...extra }) as unknown as MenuItem;

  it('只排除显式 searchable=false，true 与未标记仍可搜索', () => {
    const list = [
      node(1, '租户成员', '/Admin/TenantUser', { searchable: false }),
      node(2, '显式可搜', '/Admin/Enabled', { searchable: true }),
      node(3, '未标记', '/Admin/Legacy'),
    ];
    expect(isSearchableMenu(list[0])).toBe(false);
    expect(isSearchableMenu(list[1])).toBe(true);
    expect(isSearchableMenu(list[2])).toBe(true);
    expect(searchMenuItems(list, '/Admin').map((item) => item.id)).toEqual([2, 3]);
    expect(searchMenuItems(list, '租户成员')).toEqual([]);
    expect(filterMenus(list, 'TenantUser')).toEqual([]);
  });

  it('父节点显式禁搜不株连未标记的子菜单，且禁搜节点仍可用于页头与路由匹配', () => {
    const tree = [
      node(1, '分组', '/Admin/Group', {
        searchable: false,
        children: [node(2, '可搜子页', '/Admin/Group/Child', { parentId: 1 })],
      }),
    ];
    expect(searchMenuItems(tree, 'Group').map((item) => item.id)).toEqual([2]);
    expect(findPageMenu(tree, '/Admin/Group')?.id).toBe(1);
    expect(findMenuChain(tree, '/Admin/Group').map((item) => item.id)).toEqual([1]);
  });

  it('filterMenus 父节点命中时也剔除禁搜子节点，禁搜节点仅在仍有可搜后代时作为祖先保留', () => {
    const tree = [
      node(1, '分组', '/Admin/Group', {
        children: [
          node(2, '禁搜子页', '/Admin/Group/Off', { parentId: 1, searchable: false }),
          node(3, '普通子页', '/Admin/Group/On', { parentId: 1 }),
          node(4, '禁搜目录', '', {
            parentId: 1,
            searchable: false,
            children: [node(5, '目录下可搜', '/Admin/Group/Deep', { parentId: 4 }), node(6, '目录下禁搜', '/Admin/Group/DeepOff', { parentId: 4, searchable: false })],
          }),
        ],
      }),
      node(7, '全禁搜分组', '/Admin/AllOff', {
        children: [node(8, '禁搜', '/Admin/AllOff/Child', { parentId: 7, searchable: false })],
      }),
    ];

    const [group] = filterMenus(tree, '分组');
    expect(group.id).toBe(1);
    const kids = (group.children ?? []) as MenuItem[];
    expect(kids.map((item) => item.id)).toEqual([3, 4]);
    expect((kids[1].children ?? []).map((item) => item.id)).toEqual([5]);

    const all = filterMenus(tree, '全禁搜分组');
    expect(all.map((item) => item.id)).toEqual([7]);
    expect(all[0].children).toEqual([]);
    // 没有命中的子节点时同样不会带回禁搜子菜单
    expect(filterMenus(tree, '禁搜子页')).toEqual([]);
  });

  it('快捷入口排除显式禁搜的根菜单，隐藏但未标记的菜单行为不变', () => {
    const list = [
      node(1, '禁搜根', '/Admin/Off', { searchable: false }),
      node(2, '隐藏未标记', '/Admin/Hidden', { visible: false }),
      node(3, '普通根', '/Admin/On'),
    ];
    expect(quickLinks(list).map((item) => item.id)).toEqual([2, 3]);
    expect(quickLinks(list, 'Off')).toEqual([]);
    // 隐藏菜单仍在菜单树中，页头匹配不受搜索开关影响
    expect(findPageMenu(list, '/Admin/Off')?.id).toBe(1);
  });

  it('租户模式隐藏 /Admin/Tenant 平台入口并移除空目录，系统管理后台保持原样', () => {
    const platform = node(1, '租户管理', '/Admin/Tenant');
    const adminGroup = node(2, '系统管理', '', { children: [platform, node(3, '用户', '/Admin/User')] });
    const onlyPlatformGroup = node(4, '空分组', '', { children: [platform] });
    const tree = [adminGroup, onlyPlatformGroup, node(5, '首页', '/Admin/Index')];

    const filtered = filterTenantPlatformMenus(tree, true);
    expect(filtered.map((item) => item.id)).toEqual([2, 5]);
    expect((filtered[0].children ?? []).map((item) => item.id)).toEqual([3]);
    expect(filterTenantPlatformMenus(tree, false)).toBe(tree);
  });
});
