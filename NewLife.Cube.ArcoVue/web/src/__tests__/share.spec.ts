import { describe, expect, it } from 'vitest';
import {
  readSharePayload,
  readShareQuery,
  readShareToken,
  stripShareCredentialParams,
  toAbsoluteShareUrl,
} from '@/utils/share';

describe('列表分享纯逻辑', () => {
  it('读取路由查询中的 token，兼容数组与空白', () => {
    expect(readShareToken({ token: 'abc' })).toBe('abc');
    expect(readShareToken({ token: ['x', 'y'] })).toBe('x');
    expect(readShareToken({ token: '  ' })).toBe('');
    expect(readShareToken({})).toBe('');
    expect(readShareToken(null)).toBe('');
  });

  it('从当前查询生成分享范围时剔除凭据、内部参数和空值', () => {
    expect(
      stripShareCredentialParams({
        Keyword: 'alice',
        Status: 1,
        token: 'secret',
        access_token: 'a',
        refresh_token: 'r',
        share: 'x',
        sharEtenant: 5,
        authorization: 'b',
        act: 'x',
        _query: '{}',
        Empty: '',
        Nil: null,
        Undefined: undefined,
      }),
    ).toEqual({ Keyword: 'alice', Status: 1 });
  });

  it('分享链接的锁定筛选保留业务条件，去掉 token、分页、排序和租户内部字段', () => {
    expect(
      readShareQuery({
        token: 'abc',
        q: 'alice',
        Status: '1',
        pageIndex: '2',
        pageSize: '20',
        sort: 'Id',
        desc: 'true',
        shareTenant: '5',
        ids: ['1', '2'],
      }),
    ).toEqual({ q: 'alice', Status: '1', ids: '1' });
    expect(readShareQuery({ token: 'abc' })).toBeUndefined();
  });

  it('相对分享路径补成当前源站绝对地址，绝对地址保持原样', () => {
    expect(toAbsoluteShareUrl('/Admin/User?q=a&token=t', 'https://example.com/')).toBe(
      'https://example.com/Admin/User?q=a&token=t',
    );
    expect(toAbsoluteShareUrl('https://other.example/x', 'https://example.com')).toBe(
      'https://other.example/x',
    );
    expect(toAbsoluteShareUrl('', 'https://example.com')).toBe('');
  });

  it('分享响应同时兼容 ApiResponse 与已解包对象；缺 url/token 返回 null', () => {
    expect(
      readSharePayload({ code: 0, data: { url: '/Admin/User?q=a&token=t', expire: '2026-12-21 01:00:00', token: 't' } }, 'https://example.com'),
    ).toEqual({
      url: 'https://example.com/Admin/User?q=a&token=t',
      expire: '2026-12-21 01:00:00',
      token: 't',
    });
    expect(readSharePayload({ url: '/Admin/User?token=t', token: 't', expire: null }, 'https://example.com')).toEqual({
      url: 'https://example.com/Admin/User?token=t',
      expire: '',
      token: 't',
    });
    expect(readSharePayload({ data: { url: '/Admin/User' } })).toBeNull();
    expect(readSharePayload(null)).toBeNull();
  });
});
