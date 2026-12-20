/**
 * 访问令牌自动续期：只在用户勾选「记住登录」或通过 SSO 回跳建立刷新会话时启用。
 *
 * 刷新令牌、资格和用户名只保存在浏览器本地；退出、换用户或续期失败时立即撤销。
 * 刷新请求由共享请求层统一协调，避免并发 401 时重复轮换同一个刷新令牌。
 */
import { extractTokenFromHash, type LoginResult, type TokenRefreshOptions, type TokenStorage } from '@newlifex/cube';

const REMEMBER_KEY = 'cube.arco.rememberLogin';
const ELIGIBLE_KEY = 'cube.arco.tokenRefreshEligible';
const USER_KEY = 'cube.arco.tokenRefreshUser';
const REFRESH_KEY = 'cube.arco.refreshToken';
const ACCESS_COOKIE = 'token';
let generation = 0;

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function read(key: string): string {
  try {
    return storage()?.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function write(key: string, value: string): void {
  try {
    const store = storage();
    if (!store) return;
    if (value) store.setItem(key, value);
    else store.removeItem(key);
  } catch {
    /* 存储不可用时保持无会话状态 */
  }
}

/** 是否记住登录状态 */
export function getRememberLogin(): boolean {
  return read(REMEMBER_KEY) === 'true';
}

/** 保存「记住登录」偏好 */
export function setRememberLogin(remember: boolean): void {
  write(REMEMBER_KEY, remember ? 'true' : '');
  if (!remember) revokeRefreshSession();
}

/** 撤销刷新资格并使进行中的续期失效 */
export function revokeRefreshSession(): void {
  generation += 1;
  write(ELIGIBLE_KEY, '');
  write(USER_KEY, '');
  write(REFRESH_KEY, '');
}

/**
 * 建立新的刷新会话并更换会话代号，旧会话迟到的刷新结果不能复活新登录。
 *
 * @param remember 是否允许自动续期
 * @param userName 登录用户名（刷新接口必填）
 */
export function rememberLoginSession(remember: boolean, userName?: string): void {
  if (!remember) {
    setRememberLogin(false);
    return;
  }
  generation += 1;
  write(REMEMBER_KEY, 'true');
  write(ELIGIBLE_KEY, 'true');
  write(USER_KEY, userName ?? '');
}

/** 当前是否具备自动续期资格 */
export function isRefreshSessionEligible(): boolean {
  return getRememberLogin() && read(ELIGIBLE_KEY) === 'true';
}

/** 刷新接口使用的用户名 */
export function getRefreshUserName(): string {
  return read(USER_KEY);
}

/** 已保存的刷新令牌（不写入日志或页面） */
export function getStoredRefreshToken(): string {
  return read(REFRESH_KEY);
}

/** 保存刷新令牌 */
export function setStoredRefreshToken(token: string): void {
  write(REFRESH_KEY, token);
}

/** 当前刷新会话代号 */
export function getRefreshGeneration(): number {
  return generation;
}

/**
 * 登录成功后保存刷新凭据。
 *
 * 未勾选「记住登录」或服务端未下发刷新令牌时，清掉上一账号的刷新会话。
 *
 * @param data 登录/注册/MFA 成功结果
 * @param options 记住偏好与用户名
 */
export function persistLoginGrant(
  data: Pick<LoginResult, 'refreshToken'>,
  options: { remember: boolean; userName?: string },
): void {
  if (options.remember && data.refreshToken && options.userName) {
    setStoredRefreshToken(data.refreshToken);
    rememberLoginSession(true, options.userName);
  } else {
    rememberLoginSession(false);
  }
}

/** SSO 回跳锚点解析结果 */
export interface AuthFragment {
  /** 访问令牌 */
  token: string;
  /** 刷新令牌，后端未下发时为空串 */
  refreshToken: string;
  /** 登录用户名（URL 解码后的原始值），后端未下发时为空串 */
  userName: string;
}

function readHashParam(hash: string, key: string): string {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = hash.match(new RegExp(`[#&]${escaped}=([^&]+)`));
  if (!match?.[1]) return '';
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

/**
 * 解析 SSO/OAuth 回跳的认证片段。
 *
 * 支持 `#token=…&refresh_token=…&u=…` 与嵌套 `#/path#token=…` 两种形态。
 *
 * @param hash URL 锚点
 * @returns 认证信息；没有访问令牌时返回 null
 */
export function parseAuthFragment(hash?: string): AuthFragment | null {
  const raw = hash ?? (typeof window !== 'undefined' ? window.location.hash : '');
  if (!raw) return null;
  const token = extractTokenFromHash(raw);
  if (!token) return null;
  return {
    token,
    refreshToken: readHashParam(raw, 'refresh_token'),
    userName: readHashParam(raw, 'u'),
  };
}

/**
 * 把认证片段写入当前会话。
 *
 * SSO 回跳只有同时携带刷新令牌与用户名时才建立自动续期资格。
 *
 * @param fragment 解析后的认证片段
 * @param setAccessToken 写入访问令牌的回调（由 TokenManager 提供）
 */
export function applyAuthFragment(fragment: AuthFragment, setAccessToken: (token: string) => void): void {
  setAccessToken(fragment.token);
  if (fragment.refreshToken && fragment.userName) {
    setStoredRefreshToken(fragment.refreshToken);
    rememberLoginSession(true, fragment.userName);
  } else {
    rememberLoginSession(false);
  }
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

function writeCookie(name: string, value: string, expireIn?: number): void {
  if (typeof document === 'undefined') return;
  const maxAge = expireIn && expireIn > 0 ? `; max-age=${Math.floor(expireIn)}` : '';
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; SameSite=Lax${maxAge}`;
}

/**
 * 访问令牌存储：沿用共享层的 Cookie 语义，并在清除访问令牌时撤销刷新会话。
 *
 * @returns TokenManager 可用的存储实现
 */
export function createAuthTokenStorage(): TokenStorage {
  return {
    getToken: () => readCookie(ACCESS_COOKIE),
    setToken: (token, expireIn) => writeCookie(ACCESS_COOKIE, token, expireIn),
    clearToken: () => {
      writeCookie(ACCESS_COOKIE, '', 0);
      if (typeof document !== 'undefined') {
        document.cookie = `${ACCESS_COOKIE}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
      }
      revokeRefreshSession();
    },
  };
}

/**
 * 创建共享请求层使用的令牌刷新策略。
 *
 * @param getAccessToken 读取当前访问令牌
 * @param setAccessToken 写入轮换后的访问令牌
 * @param refreshRequest 调用 `/Auth/Refresh` 并返回登录结果
 * @returns 可交给 createCubeApi 的刷新策略
 */
export function createTokenRefreshPolicy(
  getAccessToken: () => string | null,
  setAccessToken: (token: string, expireIn?: number) => void,
  refreshRequest: (refreshToken: string, userName: string) => Promise<LoginResult | null | undefined>,
): TokenRefreshOptions {
  return {
    isEnabled: () =>
      isRefreshSessionEligible() && !!getStoredRefreshToken() && !!getRefreshUserName(),
    getSessionKey: getRefreshGeneration,
    async refresh(): Promise<void> {
      const refreshToken = getStoredRefreshToken();
      const userName = getRefreshUserName();
      const previousAccessToken = getAccessToken();
      const previousGeneration = getRefreshGeneration();
      if (!refreshToken || !userName || !isRefreshSessionEligible()) {
        throw new Error('Refresh session unavailable');
      }

      const data = await refreshRequest(refreshToken, userName);
      if (!data?.accessToken) throw new Error('Invalid refresh response');
      // 退出、换用户或取消勾选后，迟到结果不能复活旧登录。
      if (
        previousGeneration !== getRefreshGeneration() ||
        previousAccessToken !== getAccessToken() ||
        refreshToken !== getStoredRefreshToken() ||
        !isRefreshSessionEligible()
      ) {
        throw new Error('Refresh session changed');
      }

      setAccessToken(data.accessToken, data.expireIn);
      if (data.refreshToken) setStoredRefreshToken(data.refreshToken);
    },
  };
}
