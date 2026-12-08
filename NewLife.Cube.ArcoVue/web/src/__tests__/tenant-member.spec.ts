import { describe, expect, it } from 'vitest';
import {
  createRequestSerial,
  filterTenantRoles,
  hasMemberId,
  memberGuard,
  readPageTotal,
  readRecord,
  readRecordList,
  readTenantId,
  shouldLoadNextMemberPage,
  toMemberRow,
  userOptionLabel,
} from '@/utils/tenantMember';

describe('租户成员工具（SPA-63r）', () => {
  it('从入口地址读取租户编号，缺失或非法时为 0', () => {
    expect(readTenantId({ tenantId: '12' })).toBe(12);
    expect(readTenantId({ TenantId: ['7'] })).toBe(7);
    expect(readTenantId({ tenantId: 'abc' })).toBe(0);
    expect(readTenantId({})).toBe(0);
    expect(readTenantId(null)).toBe(0);
  });

  it('响应解包兼容信封 / 裸数组 / 再包一层 data', () => {
    expect(readRecordList([{ id: 1 }])).toEqual([{ id: 1 }]);
    expect(readRecordList({ data: [{ id: 1 }] })).toEqual([{ id: 1 }]);
    expect(readRecordList({ data: { data: [{ id: 2 }] } })).toEqual([{ id: 2 }]);
    expect(readRecordList({ code: 0 })).toEqual([]);
    expect(readRecord({ data: { name: 'A' } })).toEqual({ name: 'A' });
    expect(readRecord({ name: 'B' })).toEqual({ name: 'B' });
  });

  it('成员行归一：名称缺失时退回用户编号', () => {
    expect(toMemberRow({ id: 3, userId: 9, userName: '张三', roleNames: '管理员', enable: true, createTime: '2026-01-01' })).toEqual({
      id: 3,
      userId: 9,
      userName: '张三',
      roleNames: '管理员',
      enable: true,
      joinedAt: '2026-01-01',
    });
    expect(toMemberRow({ Id: 4, UserId: 11 }).userName).toBe('#11');
    expect(toMemberRow({ userId: 11, enable: 'true' }).enable).toBe(true);
  });

  it('角色按租户 RoleIds 过滤；成员保护规则不可越权', () => {
    const roles = [
      { id: 1, name: 'A' },
      { id: 2, name: 'B' },
      { id: 3, name: 'C' },
    ];
    expect(filterTenantRoles(roles, '1,3').map((role) => role.id)).toEqual([1, 3]);
    expect(filterTenantRoles(roles, '').map((role) => role.id)).toEqual([1, 2, 3]);

    expect(memberGuard(5, 5, 9)).toBe('admin');
    expect(memberGuard(9, 5, 9)).toBe('self');
    expect(memberGuard(7, 5, 9)).toBeNull();
    expect(hasMemberId({ id: 1 })).toBe(true);
    expect(hasMemberId({ id: 0 })).toBe(false);
  });

  it('分页拉取：满页且未到总数才继续', () => {
    expect(shouldLoadNextMemberPage(200, 200, 200, 450)).toBe(true);
    expect(shouldLoadNextMemberPage(450, 200, 200, 450)).toBe(false);
    expect(shouldLoadNextMemberPage(50, 50, 200, null)).toBe(false);
    expect(readPageTotal({ page: { totalCount: 450 } })).toBe(450);
    expect(readPageTotal({})).toBeNull();
  });

  it('请求序号只会认最新一次', () => {
    const serial = createRequestSerial();
    const first = serial.next();
    const second = serial.next();
    expect(serial.isCurrent(first)).toBe(false);
    expect(serial.isCurrent(second)).toBe(true);
  });

  it('用户搜索显示名：名称与编码不同时并列', () => {
    expect(userOptionLabel({ DisplayName: '张三', Code: 'zhangsan' })).toBe('张三（zhangsan）');
    expect(userOptionLabel({ Name: '李四', Code: '李四' })).toBe('李四');
    expect(userOptionLabel({})).toBe('');
  });
});
