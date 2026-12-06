import { describe, expect, it } from 'vitest';
import type { MenuItem } from '@newlifex/cube';
import { filterMenus, findMenuChain, findPageMenu, flattenMenus, leafMenus, menuRemark, menuTitle, resolveMenuIcon } from '@/utils/menu';

const menus = [
  {
    id: 1,
    name: 'School',
    displayName: '教务系统',
    parentId: 0,
    url: '/School',
    children: [
      { id: 2, name: 'Class', displayName: '班级', parentId: 1, url: '/School/Class' },
      { id: 3, name: 'Student', displayName: '学生', parentId: 1, url: '/School/Student' },
    ],
  },
  {
    id: 4,
    name: 'Admin',
    displayName: '系统管理',
    parentId: 0,
    url: '/Admin',
    children: [{ id: 5, name: 'User', displayName: '用户', parentId: 4, url: '/Admin/User' }],
  },
] as MenuItem[];

describe('菜单工具', () => {
  it('扁平化包含所有层级', () => {
    expect(flattenMenus(menus).map((item) => item.name)).toEqual(['School', 'Class', 'Student', 'Admin', 'User']);
  });

  it('关键字过滤保留祖先链', () => {
    const result = filterMenus(menus, '学');
    expect(result).toHaveLength(1);
    expect(result[0].displayName).toBe('教务系统');
    expect(result[0].children?.map((item) => item.displayName)).toEqual(['学生']);
  });

  it('目录命中时保留完整子树', () => {
    const result = filterMenus(menus, '教务');
    expect(result[0].children).toHaveLength(2);
  });

  it('空关键字返回原树', () => {
    expect(filterMenus(menus, '  ')).toBe(menus);
  });

  it('面包屑链按路径回溯', () => {
    expect(findMenuChain(menus, '/School/Student').map((item) => item.displayName)).toEqual(['教务系统', '学生']);
    expect(findMenuChain(menus, '/Unknown')).toEqual([]);
  });

  it('findMenuChain 保持原有带前缀路径的后缀匹配', () => {
    expect(findMenuChain(menus, '/Cube/School/Student').map((item) => item.displayName)).toEqual(['教务系统', '学生']);
  });

  it('页头解析优先精确匹配，短路径不会抢占', () => {
    const conflict = [
      { id: 10, name: 'User', displayName: '短路径用户', parentId: 0, url: '/User', children: [] },
      menus[1],
    ] as unknown as MenuItem[];
    expect(findPageMenu(conflict, '/Admin/User')?.displayName).toBe('用户');
  });

  it('页头解析相同 URL 可见优先，全部隐藏时才兜底', () => {
    const duplicated = [
      { id: 20, name: 'HiddenUser', displayName: '隐藏用户', parentId: 0, url: '/Admin/User', visible: false, remark: '隐藏' },
      { id: 21, name: 'VisibleUser', displayName: '可见用户', parentId: 0, url: '/Admin/User', visible: true, remark: '可见' },
    ] as unknown as MenuItem[];
    expect(findPageMenu(duplicated, '/Admin/User')?.displayName).toBe('可见用户');

    const hiddenOnly = [duplicated[0]];
    expect(findPageMenu(hiddenOnly, '/Admin/User')?.displayName).toBe('隐藏用户');
  });

  it('页头解析未精确匹配时按最长后缀兜底', () => {
    const fallback = [
      { id: 30, name: 'StudentShort', displayName: '短路径学生', parentId: 0, url: '/Student', children: [] },
      { id: 31, name: 'Student', displayName: '学生', parentId: 0, url: '/School/Student', children: [] },
    ] as unknown as MenuItem[];
    expect(findPageMenu(fallback, '/Cube/School/Student')?.displayName).toBe('学生');
  });

  it('页头解析不做非完整路径后缀匹配', () => {
    expect(findPageMenu(menus, '/Cube/School/Students')).toBeUndefined();
  });

  it('页头菜单名先 trim displayName，纯空白时回退 name', () => {
    expect(menuTitle({ ...menus[0], displayName: '  用户管理  ' } as unknown as MenuItem)).toBe('用户管理');
    expect(menuTitle({ ...menus[0], displayName: '   ' } as unknown as MenuItem)).toBe('School');
    expect(menuTitle({ ...menus[0], displayName: '', name: '  FallbackName  ' } as unknown as MenuItem)).toBe('FallbackName');
    expect(menuTitle(undefined)).toBe('');
  });

  it('菜单备注缺失或纯空白时返回空串', () => {
    expect(menuRemark({ ...menus[0], remark: '  教务与班级管理  ' } as unknown as MenuItem)).toBe('教务与班级管理');
    expect(menuRemark({ ...menus[0], remark: '   ' } as unknown as MenuItem)).toBe('');
    expect(menuRemark(menus[0])).toBe('');
    expect(menuRemark(undefined)).toBe('');
  });

  it('叶子菜单只含有 URL 的节点', () => {
    expect(leafMenus(menus).map((item) => item.url)).toEqual(['/School', '/School/Class', '/School/Student', '/Admin', '/Admin/User']);
  });

  it('FontAwesome 图标映射', () => {
    expect(resolveMenuIcon('fa-user')).toBe('icon-user');
    expect(resolveMenuIcon('fa-unknown')).toBe('');
    expect(resolveMenuIcon(undefined)).toBe('');
  });
});
