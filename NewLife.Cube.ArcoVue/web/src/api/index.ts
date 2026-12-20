/**
 * API 客户端：统一接入语言头。
 *
 * 服务端按 Accept-Language 解析菜单、元数据与运行时消息语言；
 * 实体接口与服务接口共用同一份附加请求头。
 */
import { createCubeApi } from '@newlifex/cube';
import { Message } from '@arco-design/web-vue';
import { languageHeaders } from '@/utils/language';
import { tenantHeaders } from '@/utils/tenant';
import { t } from '@/utils/i18n';
import { createAuthTokenStorage, createTokenRefreshPolicy } from '@/utils/tokenRefresh';

const cubeApi = createCubeApi({
  baseURL: '',
  // 沿用 Cookie 访问令牌存储；清除访问令牌时同步撤销刷新会话
  tokenStorage: createAuthTokenStorage(),
  // 勾选「记住登录」或 SSO 回跳建立刷新会话后，401 时自动刷新并重放原请求一次
  tokenRefresh: createTokenRefreshPolicy(
    () => cubeApi.tokenManager.getToken(),
    (token, expireIn) => cubeApi.tokenManager.setToken(token, expireIn),
    async (refreshToken, userName) => {
      const res = await cubeApi.user.refreshToken({ refreshToken, userName });
      return res.data;
    },
  ),
  // 服务端按 Accept-Language 解析菜单/元数据/消息语言；X-Tenant 传递多租户编码
  additionalRequestHeaders: () => ({ ...languageHeaders(), ...tenantHeaders() }),
});

/**
 * 统一错误分流（J-03）。
 *
 * 401 由共享请求层触发 `cube:unauthorized` 跳登录；这里只补 429 限流提示，
 * 403 交给页面按上下文提示（避免列表/配置页重复弹窗）。
 */
cubeApi.client.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    if (status === 429) {
      const retryAfter = Number(error?.response?.headers?.['retry-after'] ?? 0);
      const seconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 60;
      Message.warning(t('auth.rateLimited', seconds));
    }
    return Promise.reject(error);
  },
);

export default cubeApi;
