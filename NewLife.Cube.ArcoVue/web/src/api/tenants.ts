/**
 * 租户专用接口：我的租户列表与安全切换。
 *
 * 已安装的共享包 @newlifex/cube 的 switchTenant 把 tenantId 放进 JSON 请求体，且没有租户成员关系接口，
 * 而后端 SwitchTenant(Int32 tenantId) 按查询字符串绑定、tenantId=0 合法，所以这里直连请求层。
 *
 * 两个专用客户端都不注册 onResponseError / onBusinessError：HTTP 400/403/5xx 与网络错误由调用页面
 * 按后端真实 message 提示一次，不与全局拦截器重复；401 仍走共享层的 cube:unauthorized 全局行为。
 * 其它页面使用的 cubeApi 不受影响。
 */
import { ref } from 'vue';
import { clearPageMetaCache, createApiClient, createRequest } from '@newlifex/cube';
import cubeApi from '@/api';
import { languageHeaders } from '@/utils/language';
import { saveTenant, tenantHeaders } from '@/utils/tenant';
import {
  buildSwitchTenantRequest,
  ensureSwitchSucceeded,
  parseTenantResponse,
  TenantSwitchBusyError,
  type TenantMembershipResult,
} from '@/utils/myTenants';

/** 读取使用站点的租户头，与其它接口保持同一租户上下文 */
const readRequest = createRequest(
  createApiClient({
    baseURL: '',
    tokenManager: cubeApi.tokenManager,
    additionalRequestHeaders: () => ({ ...languageHeaders(), ...tenantHeaders() }),
  }),
);

/**
 * 切换请求不带 X-Tenant / X-Tenant-Id：服务端按 X-Tenant > X-Tenant-Id > 查询参数 > Cookie 解析租户，
 * 登录时保存的旧租户头会让本次请求仍按旧租户执行。
 */
const switchRequest = createRequest(
  createApiClient({
    baseURL: '',
    tokenManager: cubeApi.tokenManager,
    additionalRequestHeaders: () => languageHeaders(),
  }),
);

/** 读取当前用户的全部租户成员关系（含停用关系与停用租户）。响应不符合契约时抛 TenantLoadError */
export async function fetchTenants(): Promise<TenantMembershipResult> {
  const res = await readRequest<unknown>({ url: '/Auth/Tenants', method: 'get' });
  return parseTenantResponse(res);
}

/**
 * 页内与顶栏共用的切换锁：值为正在切换的租户编号，null 表示空闲。
 * 进行中所有切换入口都应禁用；成功后持锁直到页面刷新，失败（含参数非法、响应无效）立即释放。
 */
export const tenantSwitching = ref<number | null>(null);

/**
 * 切换租户并整页刷新。
 *
 * 成功后新租户已由服务端写入 HttpOnly Cookie；先清掉本地保存的旧租户编码，
 * 避免后续请求的 X-Tenant 覆盖 Cookie，再刷新让菜单与数据按新租户重建。失败（含 HTTP 200 但响应不是
 * code=0 且 data=true）时抛出错误，不清编码、不刷新。已有切换在进行时拒绝重复调用（TenantSwitchBusyError）。
 *
 * @param tenantId 租户编号；0 表示系统管理员返回管理后台
 */
export async function switchTenantAndReload(tenantId: number): Promise<void> {
  if (tenantSwitching.value !== null) throw new TenantSwitchBusyError();
  const config = buildSwitchTenantRequest(tenantId);
  tenantSwitching.value = tenantId;
  try {
    const res = await switchRequest<boolean>({ url: '/Auth/SwitchTenant', method: 'post', ...config });
    // 只有 code===0 且 data===true 才算成功，否则不清旧编码也不刷新
    ensureSwitchSucceeded(res);
    saveTenant('');
    clearPageMetaCache();
  } catch (error) {
    tenantSwitching.value = null;
    throw error;
  }
  window.location.reload();
}

/**
 * 退出登录前清除服务端租户选择，下次登录不沿用上一个可切换用户的租户。
 *
 * 租户 Cookie 是 HttpOnly，前端无法直接删除；切到编号 0 让服务端覆盖它，
 * 并清理本地 X-Tenant 编码。成功不刷新页面，由退出流程继续清理本地登录态。
 * 失败时释放切换锁并抛出，由调用方决定是否忽略。
 */
export async function resetTenantSelection(): Promise<void> {
  if (tenantSwitching.value !== null) throw new TenantSwitchBusyError();
  const config = buildSwitchTenantRequest(0);
  tenantSwitching.value = 0;
  try {
    const res = await switchRequest<boolean>({ url: '/Auth/SwitchTenant', method: 'post', ...config });
    ensureSwitchSucceeded(res);
    saveTenant('');
    clearPageMetaCache();
  } finally {
    tenantSwitching.value = null;
  }
}
