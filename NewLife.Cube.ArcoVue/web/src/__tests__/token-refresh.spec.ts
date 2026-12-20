import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyAuthFragment,
  createTokenRefreshPolicy,
  getRefreshGeneration,
  getRefreshUserName,
  getStoredRefreshToken,
  isRefreshSessionEligible,
  parseAuthFragment,
  persistLoginGrant,
  revokeRefreshSession,
} from '@/utils/tokenRefresh';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    clear: () => data.clear(),
    key: (index: number) => Array.from(data.keys())[index] ?? null,
    get length() {
      return data.size;
    },
  };
}

describe('SSO 回跳认证片段', () => {
  it('解析访问令牌、刷新令牌与 URL 编码用户名', () => {
    expect(parseAuthFragment('#token=access-1&refresh_token=refresh-1&u=alice%20smith')).toEqual({
      token: 'access-1',
      refreshToken: 'refresh-1',
      userName: 'alice smith',
    });
  });

  it('支持嵌套路由锚点与不同参数顺序', () => {
    expect(parseAuthFragment('#/Admin/User#u=bob&refresh_token=r2&token=a2')).toEqual({
      token: 'a2',
      refreshToken: 'r2',
      userName: 'bob',
    });
  });

  it('缺少访问令牌返回 null；缺刷新凭据时仍返回访问令牌', () => {
    expect(parseAuthFragment('#other=1')).toBeNull();
    expect(parseAuthFragment('#token=only-access')).toEqual({
      token: 'only-access',
      refreshToken: '',
      userName: '',
    });
    expect(parseAuthFragment('')).toBeNull();
  });
});

describe('刷新会话存储', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
  });

  afterEach(() => {
    revokeRefreshSession();
    vi.unstubAllGlobals();
  });

  it('勾选记住登录时保存刷新凭据和用户名', () => {
    persistLoginGrant({ refreshToken: 'r1' }, { remember: true, userName: 'alice' });
    expect(isRefreshSessionEligible()).toBe(true);
    expect(getStoredRefreshToken()).toBe('r1');
    expect(getRefreshUserName()).toBe('alice');
  });

  it('未勾选记住登录或没有刷新令牌时撤销旧会话', () => {
    persistLoginGrant({ refreshToken: 'r1' }, { remember: true, userName: 'alice' });
    persistLoginGrant({ refreshToken: 'r2' }, { remember: false, userName: 'alice' });
    expect(isRefreshSessionEligible()).toBe(false);
    expect(getStoredRefreshToken()).toBe('');
    expect(getRefreshUserName()).toBe('');
  });

  it('SSO 回填完整刷新凭据时建立自动续期会话，缺少凭据时撤销旧会话', () => {
    const tokens: string[] = [];
    applyAuthFragment(
      { token: 'a1', refreshToken: 'r1', userName: 'alice' },
      (token) => tokens.push(token),
    );
    expect(tokens).toEqual(['a1']);
    expect(isRefreshSessionEligible()).toBe(true);
    expect(getRefreshUserName()).toBe('alice');

    applyAuthFragment({ token: 'a2', refreshToken: '', userName: '' }, (token) => tokens.push(token));
    expect(tokens).toEqual(['a1', 'a2']);
    expect(isRefreshSessionEligible()).toBe(false);
    expect(getStoredRefreshToken()).toBe('');
  });
});

describe('共享请求层刷新策略', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    revokeRefreshSession();
  });

  afterEach(() => {
    revokeRefreshSession();
    vi.unstubAllGlobals();
  });

  it('无刷新会话时关闭自动续期，记住登录后启用', () => {
    let access = 'a0';
    const policy = createTokenRefreshPolicy(
      () => access,
      (token) => {
        access = token;
      },
      async () => ({ accessToken: 'a1' }),
    );
    expect(policy.isEnabled()).toBe(false);
    persistLoginGrant({ refreshToken: 'r0' }, { remember: true, userName: 'alice' });
    expect(policy.isEnabled()).toBe(true);
  });

  it('刷新成功后更新访问令牌并保存轮换后的刷新令牌', async () => {
    persistLoginGrant({ refreshToken: 'r0' }, { remember: true, userName: 'alice' });
    let access = 'a0';
    const calls: Array<[string, string]> = [];
    const policy = createTokenRefreshPolicy(
      () => access,
      (token) => {
        access = token;
      },
      async (refreshToken, userName) => {
        calls.push([refreshToken, userName]);
        return { accessToken: 'a1', refreshToken: 'r1', expireIn: 3600 };
      },
    );

    await policy.refresh();
    expect(calls).toEqual([['r0', 'alice']]);
    expect(access).toBe('a1');
    expect(getStoredRefreshToken()).toBe('r1');
    expect(isRefreshSessionEligible()).toBe(true);
  });

  it('刷新响应没有访问令牌时拒绝且不改写当前令牌', async () => {
    persistLoginGrant({ refreshToken: 'r0' }, { remember: true, userName: 'alice' });
    let access = 'a0';
    const policy = createTokenRefreshPolicy(
      () => access,
      (token) => {
        access = token;
      },
      async () => ({ accessToken: '' }),
    );

    await expect(policy.refresh()).rejects.toThrow('Invalid refresh response');
    expect(access).toBe('a0');
  });

  it('退出或换用户后迟到刷新结果不会覆盖新会话', async () => {
    persistLoginGrant({ refreshToken: 'r0' }, { remember: true, userName: 'alice' });
    let access = 'a0';
    let finish: ((value: { accessToken: string; refreshToken: string }) => void) | undefined;
    const policy = createTokenRefreshPolicy(
      () => access,
      (token) => {
        access = token;
      },
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );

    const pending = policy.refresh();
    const generation = getRefreshGeneration();
    revokeRefreshSession();
    finish!({ accessToken: 'stale', refreshToken: 'stale-refresh' });

    await expect(pending).rejects.toThrow('Refresh session changed');
    expect(access).toBe('a0');
    expect(getRefreshGeneration()).toBeGreaterThan(generation);
    expect(getStoredRefreshToken()).toBe('');
  });
});
