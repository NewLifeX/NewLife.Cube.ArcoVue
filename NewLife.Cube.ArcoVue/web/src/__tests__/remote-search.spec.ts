import { describe, expect, it } from 'vitest';
import { entityApiPath, readEntityRows, resolveLabelKey, toRemoteOption } from '@/utils/remoteSearch';

describe('关联表远程搜索行映射（SPA-20r）', () => {
  it('提交关联键、显示 mapProvider.display 对应的显示名', () => {
    // 真实响应（admin 实测 /api/Admin/Tenant）：{id, code, name, enable, ...}
    const row = { id: 1, code: 'Default', name: '默认租户', enable: true, type: 3 };
    const option = toRemoteOption(row, 'Id', 'Name');
    expect(option).toEqual({ value: 1, label: '默认租户' });
    // 不能把主键当显示名
    expect(option?.label).not.toBe('1');
  });

  it('显示字段大小写不敏感，PascalCase 行同样能取到', () => {
    expect(toRemoteOption({ Id: 2, Name: '第二租户' }, 'Id', 'Name')).toEqual({ value: 2, label: '第二租户' });
    expect(toRemoteOption({ ID: 3, NAME: 'UPPER' }, 'Id', 'Name')).toEqual({ value: 3, label: 'UPPER' });
    // display 声明的字段在行里不存在时，退回 DisplayName / Name / Code
    expect(toRemoteOption({ id: 4, displayName: '显示名' }, 'Id', 'Title')).toEqual({ value: 4, label: '显示名' });
  });

  it('显示名缺失才退回主键；缺少关联键返回 null', () => {
    // 退回主键时 label 仍是字符串，避免下拉里出现数字类型
    expect(toRemoteOption({ id: 5 }, 'Id', 'Name')).toEqual({ value: 5, label: '5' });
    expect(toRemoteOption({ name: '没有主键' }, 'Id', 'Name')).toBeNull();
    expect(toRemoteOption(null, 'Id', 'Name')).toBeNull();
    expect(toRemoteOption({ id: '' }, 'Id', 'Name')).toBeNull();
  });

  it('resolveLabelKey 按 display → DisplayName → Name → Code 顺序命中真实键名', () => {
    expect(resolveLabelKey({ id: 1, name: 'n' }, 'Name')).toBe('name');
    expect(resolveLabelKey({ id: 1, title: 't' }, 'Title')).toBe('title');
    expect(resolveLabelKey({ id: 1 }, 'Title')).toBeUndefined();
    expect(resolveLabelKey(null, 'Name')).toBeUndefined();
  });

  it('实体列表响应解包：{code,data} / 裸数组 / 再包一层 data', () => {
    expect(readEntityRows({ code: 0, data: [{ id: 1 }] })).toEqual([{ id: 1 }]);
    expect(readEntityRows([{ id: 2 }])).toEqual([{ id: 2 }]);
    expect(readEntityRows({ data: { data: [{ id: 3 }] } })).toEqual([{ id: 3 }]);
    expect(readEntityRows({ code: 500, message: 'err' })).toEqual([]);
    expect(readEntityRows(null)).toEqual([]);
  });
});

describe('关联实体接口区域（SPA-20r 支持 mapProvider.area）', () => {
  it('area=Cube 时拼 /api/Cube/Area（Area 控制器在 Cube 区，Admin 区没有）', () => {
    expect(entityApiPath('Area', 'Cube')).toBe('/api/Cube/Area');
  });

  it('area=Admin 时拼 /api/Admin/Tenant', () => {
    expect(entityApiPath('Tenant', 'Admin')).toBe('/api/Admin/Tenant');
  });

  it('area 缺失或空白时回退 Admin，兼容旧后端', () => {
    expect(entityApiPath('Tenant', undefined)).toBe('/api/Admin/Tenant');
    expect(entityApiPath('Tenant', '')).toBe('/api/Admin/Tenant');
    expect(entityApiPath('Tenant', '   ')).toBe('/api/Admin/Tenant');
  });

  it('不拼 /Index（会被当成数据名而报 500），并兼容带 Area 后缀的区域名', () => {
    for (const path of [entityApiPath('Tenant', 'Admin'), entityApiPath('Area', 'Cube')]) {
      expect(path).not.toContain('/Index');
    }
    expect(entityApiPath('Tenant', 'AdminArea')).toBe('/api/Admin/Tenant');
    expect(entityApiPath('Area', 'NewLife.Cube.Areas.Cube')).toBe('/api/Cube/Area');
    // 实体名缺失时不产生 /api/Admin/ 这种半截地址
    expect(entityApiPath(undefined, 'Admin')).toBe('');
  });
});
