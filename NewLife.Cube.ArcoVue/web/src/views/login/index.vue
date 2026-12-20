<template>
  <div class="auth-page" :style="backgroundStyle">
    <!-- 品牌区：设计稿左栏（≤992px 隐藏，登录卡占满） -->
    <aside class="login-hero" :aria-label="t('产品介绍')">
      <div class="hero-brand">
        <img v-if="logoSrc" :src="logoSrc" class="hero-logo" alt="" />
        <span v-else class="hero-logo-fallback">{{ t('魔') }}</span>
        <div>
          <div class="hero-name">{{ siteConfig?.name || t('魔方管理平台') }}</div>
          <div class="hero-sub-name">NewLife Cube · ArcoVue</div>
        </div>
      </div>
      <h1 class="hero-title">{{ t('一套账号') }}<br />{{ t('管理所有业务') }}</h1>
      <p class="hero-desc">{{ t('统一权限、多租户隔离与完整审计；登录后直达工作台，常用功能一屏可达。') }}</p>
      <ul class="hero-features">
        <li><icon-safe />{{ t('角色 + 菜单 + 权限位三层校验，按钮按权限渲染') }}</li>
        <li><icon-user-group />{{ t('多租户切换：一个账号可进入多个租户与系统管理后台') }}</li>
        <li><icon-language />{{ t('11 语词表，菜单、字段与界面随语言切换') }}</li>
        <li><icon-robot />{{ t('AI 助手与系统诊断：工作台一键触发，SSE 流式返回报告') }}</li>
      </ul>
      <div class="hero-foot">
        <span v-if="siteConfig?.version">v{{ siteConfig.version }}</span>
        <span>{{ t('© 2002-{0} 新生命团队', year) }}</span>
      </div>
    </aside>

    <div class="login-panel-wrap">
      <a-card class="login-card" :bordered="false">
      <div class="login-header">
        <div class="login-tools">
          <a-button
            class="theme-toggle"
            type="text"
            size="small"
            shape="circle"
            :aria-label="t('切换主题')"
            @click="appStore.toggleDarkMode()"
          >
            <template #icon>
              <icon-sun v-if="appStore.darkMode" />
              <icon-moon v-else />
            </template>
          </a-button>
          <LanguageSwitch />
        </div>
        <img v-if="logoSrc" :src="logoSrc" class="login-logo" alt="" />
        <h2>{{ siteConfig?.name || t('魔方管理平台') }}</h2>
        <p class="login-sub">{{ t('使用用户名、手机号或邮箱登录') }}</p>
        <p v-if="siteConfig?.loginTip" class="login-tip">{{ siteConfig.loginTip }}</p>
      </div>

      <!-- 登录前租户上下文：租户名与表单上下排布，切换只重拉登录配置与站点品牌 -->
      <div v-if="showTenantContext" class="tenant-context" data-testid="login-tenant-context">
        <span class="tenant-context-text">
          {{ currentTenantName ? t('tenant.signingIn', currentTenantName) : t('layout.tenant') }}
        </span>
        <a-select
          v-if="showTenantSwitch"
          :model-value="currentTenantId ?? undefined"
          class="tenant-context-switch"
          :loading="tenantSwitching"
          :disabled="tenantSwitching"
          data-testid="login-tenant-switch"
          @change="handleTenantSwitch"
        >
          <a-option v-for="item in tenantOptions" :key="item.id" :value="item.id" :label="item.name || item.code || `#${item.id}`" />
        </a-select>
      </div>
      <a-alert v-if="configError" type="error" class="login-alert" :title="configError" />
      <a-alert v-if="unboundMessage" type="warning" class="login-alert" :title="unboundMessage">
        <template #action>
          <a-link @click="goRegister">{{ t('去注册并绑定') }}</a-link>
        </template>
      </a-alert>
      <a-alert v-if="pendingMessage" type="warning" class="login-alert" :title="pendingMessage">
        <template #action>
          <a-link @click="resendActivation">{{ t('重新发送') }}</a-link>
        </template>
      </a-alert>
      <a-alert v-if="rateLimitedUntil" type="warning" class="login-alert" :title="rateLimitText" />
      <a-alert v-if="errorMessage" type="error" class="login-alert" :title="errorMessage" />
      <a-alert v-if="!localLoginEnabled" type="info" show-icon class="login-alert" :title="t('本站已关闭本地登录，请使用下方第三方账号登录')" />

      <a-tabs v-model:active-key="activeTab">
        <!-- 密码登录 -->
        <a-tab-pane v-if="passwordEnabled" key="password" :title="t('密码登录')">
          <a-form :model="form" layout="vertical" @submit="handlePasswordLogin">
            <a-form-item field="username" :label="t('用户名')">
              <a-input v-model="form.username" :placeholder="t('请输入用户名')" allow-clear />
            </a-form-item>
            <a-form-item field="password" :label="t('密码')">
              <a-input-password v-model="form.password" :placeholder="t('请输入密码')" allow-clear />
            </a-form-item>
            <a-form-item v-if="showCaptcha" :label="t('验证码')">
              <div class="captcha-row">
                <a-input v-model="captchaCode" :placeholder="t('请输入验证码')" class="captcha-input" allow-clear />
                <div class="captcha-image" :title="t('点击刷新')" @click="loadCaptcha">
                  <img v-if="captchaImageSrc" :src="captchaImageSrc" :alt="t('验证码')" />
                  <span v-else v-html="captchaSvg"></span>
                </div>
              </div>
            </a-form-item>
            <a-form-item v-if="enableTenant && !showTenantSwitch" :label="t('租户编码')">
              <a-input v-model="tenantCode" :placeholder="t('请输入租户编码')" allow-clear />
            </a-form-item>
            <a-form-item>
              <a-checkbox v-model="remember">{{ t('记住登录状态') }}</a-checkbox>
            </a-form-item>
            <a-form-item>
              <a-button type="primary" html-type="submit" long :loading="loading" :disabled="loginDisabled">{{ t('登录') }}</a-button>
            </a-form-item>
          </a-form>
        </a-tab-pane>

        <!-- 手机验证码登录 -->
        <a-tab-pane v-if="smsEnabled" key="sms" :title="t('手机验证码')">
          <a-form :model="codeForm" layout="vertical">
            <a-form-item :label="t('手机号')">
              <a-input v-model="codeForm.username" :placeholder="t('请输入手机号')" allow-clear />
            </a-form-item>
            <a-form-item v-if="showCaptcha" :label="t('图形验证码')">
              <div class="captcha-row">
                <a-input v-model="captchaCode" :placeholder="t('请输入验证码')" class="captcha-input" allow-clear />
                <div class="captcha-image" :title="t('点击刷新')" @click="loadCaptcha">
                  <img v-if="captchaImageSrc" :src="captchaImageSrc" :alt="t('验证码')" />
                  <span v-else v-html="captchaSvg"></span>
                </div>
              </div>
            </a-form-item>
            <a-form-item :label="t('验证码')">
              <a-input-group>
                <a-input v-model="codeForm.code" :placeholder="t('请输入验证码')" style="flex: 1" allow-clear />
                <a-button :disabled="smsCountdown > 0" @click="sendLoginCode('Sms')">
                  {{ smsCountdown > 0 ? `${smsCountdown}s 后重发` : t('获取验证码') }}
                </a-button>
              </a-input-group>
            </a-form-item>
            <a-form-item>
              <a-button type="primary" long :loading="codeLoading" @click="handleCodeLogin('mobile')">{{ t('登录') }}</a-button>
            </a-form-item>
          </a-form>
        </a-tab-pane>

        <!-- 邮箱验证码登录 -->
        <a-tab-pane v-if="mailEnabled" key="email" :title="t('邮箱验证码')">
          <a-form :model="emailForm" layout="vertical">
            <a-form-item :label="t('邮箱')">
              <a-input v-model="emailForm.username" :placeholder="t('请输入邮箱地址')" allow-clear />
            </a-form-item>
            <a-form-item v-if="showCaptcha" :label="t('图形验证码')">
              <div class="captcha-row">
                <a-input v-model="captchaCode" :placeholder="t('请输入验证码')" class="captcha-input" allow-clear />
                <div class="captcha-image" :title="t('点击刷新')" @click="loadCaptcha">
                  <img v-if="captchaImageSrc" :src="captchaImageSrc" :alt="t('验证码')" />
                  <span v-else v-html="captchaSvg"></span>
                </div>
              </div>
            </a-form-item>
            <a-form-item :label="t('验证码')">
              <a-input-group>
                <a-input v-model="emailForm.code" :placeholder="t('请输入验证码')" style="flex: 1" allow-clear />
                <a-button :disabled="mailCountdown > 0" @click="sendLoginCode('Mail')">
                  {{ mailCountdown > 0 ? `${mailCountdown}s 后重发` : t('获取验证码') }}
                </a-button>
              </a-input-group>
            </a-form-item>
            <a-form-item>
              <a-button type="primary" long :loading="mailLoading" @click="handleCodeLogin('mail')">{{ t('登录') }}</a-button>
            </a-form-item>
          </a-form>
        </a-tab-pane>
      </a-tabs>

      <!-- OAuth / SSO 第三方登录（A-07：带 source=front-end，回跳锚点取令牌） -->
      <template v-if="oauthProviders.length">
        <a-divider>{{ t('sso.title') }}</a-divider>
        <div class="oauth-list">
          <a
            v-for="provider in oauthProviders"
            :key="provider.name"
            class="oauth-item"
            :title="t('sso.login', provider.nickName || provider.name)"
            @click="oauthLogin(provider.name)"
          >
            <img v-if="provider.logo" :src="provider.logo" class="oauth-logo" :alt="provider.nickName || provider.name" />
            <span v-else class="oauth-fallback">{{ (provider.nickName || provider.name).charAt(0).toUpperCase() }}</span>
            <span class="oauth-name">{{ provider.nickName || provider.name }}</span>
          </a>
        </div>
      </template>

      <div v-if="registerEnabled" class="register-link">
        <span>{{ t('还没有账号？') }}</span>
        <a-link @click="router.push('/register')">{{ t('立即注册') }}</a-link>
      </div>

      <div v-if="forgotEnabled" class="forgot-link">
        <a-link @click="router.push('/forgot-password')">{{ t('忘记密码？') }}</a-link>
      </div>

      <div v-if="siteConfig?.copyright || siteConfig?.registration" class="login-footer">
        <div v-if="siteConfig?.copyright" v-html="siteConfig.copyright" class="login-copyright"></div>
        <div v-if="siteConfig?.registration">
          <a href="https://www.beianx.cn/" target="_blank" rel="noopener noreferrer">{{ siteConfig.registration }}</a>
        </div>
      </div>
    </a-card>
    </div>

    <!-- MFA 二步验证 -->
    <a-modal
      v-if="mfaVisible"
      v-model:visible="mfaVisible"
      :title="t('二步验证')"
      :ok-loading="mfaLoading"
      :on-before-ok="submitMfa"
      :mask-closable="false"
    >
      <a-alert v-if="mfaError" type="error" :title="mfaError" class="login-alert" />
      <a-form :model="{}" layout="vertical">
        <a-form-item :label="t('验证码')">
          <a-input v-model="mfaCode" :placeholder="t('请输入 Authenticator 验证码或备用码')" allow-clear @press-enter="submitMfa" />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Message } from '@arco-design/web-vue';
import { IconLanguage, IconMoon, IconRobot, IconSafe, IconSun, IconUserGroup } from '@arco-design/web-vue/es/icon';
import type { LoginConfig, LoginResult, OAuthProvider, SiteConfig } from '@newlifex/cube';
import cubeApi from '@/api';
import LanguageSwitch from '@/components/LanguageSwitch.vue';
import { useAppStore } from '@/stores/app';
import { t } from '@/utils/i18n';
import { applySiteDefaultLanguage } from '@/utils/language';
import { saveTenant } from '@/utils/tenant';
import { resolveLoginRedirect } from '@/utils/redirect';
import { applyAuthFragment, parseAuthFragment, persistLoginGrant } from '@/utils/tokenRefresh';

const route = useRoute();
const router = useRouter();
const appStore = useAppStore();

const form = reactive({ username: '', password: '' });
const codeForm = reactive({ username: '', code: '' });
const emailForm = reactive({ username: '', code: '' });
const loading = ref(false);
const codeLoading = ref(false);
const mailLoading = ref(false);
const smsCountdown = ref(0);
const mailCountdown = ref(0);
const activeTab = ref('password');
const oauthProviders = ref<OAuthProvider[]>([]);
const loginConfig = ref<LoginConfig | null>(null);
const siteConfig = ref<SiteConfig | null>(null);
const errorMessage = ref('');
const pendingMessage = ref('');
const pendingAccount = ref('');
const pendingChannel = ref('mail');
const remember = ref(false);
const tenantCode = ref('');
const unboundMessage = ref('');
const configError = ref('');
const selectedTenantId = ref<number | null>(null);
const tenantSwitching = ref(false);

/** 限流（429）倒计时：按钮禁用并按秒提示 */
const rateLimitedUntil = ref(0);
const now = ref(Date.now());
let rateTimer: ReturnType<typeof setInterval> | null = null;
const rateLimitText = computed(() => t('auth.rateLimited', Math.max(1, Math.ceil((rateLimitedUntil.value - now.value) / 1000))));
const loginDisabled = computed(() => rateLimitedUntil.value > now.value);

function startRateLimit(seconds: number) {
  rateLimitedUntil.value = Date.now() + seconds * 1000;
  now.value = Date.now();
  if (rateTimer) clearInterval(rateTimer);
  rateTimer = setInterval(() => {
    now.value = Date.now();
    if (rateLimitedUntil.value <= now.value && rateTimer) {
      clearInterval(rateTimer);
      rateTimer = null;
    }
  }, 1000);
}

// 图形验证码
const showCaptcha = ref(false);
const captchaId = ref('');
const captchaSvg = ref('');
const captchaImageSrc = ref('');
const captchaCode = ref('');

// MFA
const mfaVisible = ref(false);
const mfaToken = ref('');
const mfaCode = ref('');
const mfaError = ref('');
const mfaLoading = ref(false);

const logoSrc = computed(() => siteConfig.value?.logo || '');
const year = new Date().getFullYear();
const backgroundStyle = computed(() =>
  siteConfig.value?.loginBackground ? { backgroundImage: `url(${siteConfig.value.loginBackground})`, backgroundSize: 'cover' } : {},
);
const passwordEnabled = computed(() => loginConfig.value?.login?.password !== false);
const smsEnabled = computed(() => loginConfig.value?.login?.sms === true);
const mailEnabled = computed(() => loginConfig.value?.login?.mail === true);
const registerEnabled = computed(() => loginConfig.value?.register?.enabled === true);
const forgotEnabled = computed(() => smsEnabled.value || mailEnabled.value);
const enableTenant = computed(() => loginConfig.value?.enableTenant === true);
/** 登录链接可通过 ?tenant={id|code|name} 指定租户，未指定时由当前请求上下文解析 */
const tenant = computed<string | undefined>(() => {
  const value = route.query.tenant;
  const text = Array.isArray(value) ? value[0] : value;
  return text || undefined;
});
const tenantOptions = computed(() => loginConfig.value?.tenants ?? []);
const currentTenantName = computed(() => {
  const cfg = loginConfig.value;
  if (cfg?.tenantName) return cfg.tenantName;
  const hit = tenantOptions.value.find((item) => item.id === currentTenantId.value);
  return hit?.name || hit?.code || '';
});
const currentTenantId = computed<number | null>(() => {
  if (selectedTenantId.value != null) return selectedTenantId.value;
  const code = loginConfig.value?.code;
  if (!code) return null;
  return tenantOptions.value.find((item) => item.code === code)?.id ?? null;
});
const showTenantSwitch = computed(
  () => loginConfig.value?.loginTenantSwitch === true && tenantOptions.value.length > 0,
);
const showTenantContext = computed(
  () => showTenantSwitch.value || (loginConfig.value?.loginShowTenant === true && !!currentTenantName.value),
);
const localLoginEnabled = computed(() => passwordEnabled.value || smsEnabled.value || mailEnabled.value);

function syncActiveTab() {
  const ability = loginConfig.value?.login ?? {};
  const available: string[] = [];
  if (ability.password !== false) available.push('password');
  if (ability.sms === true) available.push('sms');
  if (ability.mail === true) available.push('email');
  if (!available.includes(activeTab.value)) activeTab.value = available[0] ?? 'password';
}

async function loadLoginContext(tenantKey?: string): Promise<boolean> {
  configError.value = '';
  try {
    const [configRes, siteRes] = await Promise.all([
      cubeApi.user.getLoginConfig(tenantKey),
      cubeApi.site.getSite(tenantKey).catch(() => null),
    ]);
    if (!configRes?.data) throw new Error(configRes?.message || t('登录配置加载失败'));

    const cfg = configRes.data;
    loginConfig.value = cfg;
    oauthProviders.value = cfg.oauth ?? [];
    tenantCode.value = cfg.code ?? '';
    const hit = (cfg.tenants ?? []).find(
      (item) =>
        (!!cfg.code && item.code === cfg.code) ||
        (!!tenantKey && (item.code === tenantKey || item.name === tenantKey || String(item.id) === tenantKey)),
    );
    selectedTenantId.value = hit?.id ?? null;
    if (siteRes?.data) {
      siteConfig.value = siteRes.data;
      appStore.siteConfig = siteRes.data;
      applySiteDefaultLanguage(siteRes.data.language?.default || siteRes.data.language?.current);
    }

    syncActiveTab();
    showCaptcha.value = cfg.login?.captcha === true || cfg.login?.sendCode === true;
    if (showCaptcha.value) await loadCaptcha();

    // 单点登录：禁用本地登录且仅有一个第三方提供商时直接跳转（与 MVC 行为一致）
    const ability = cfg.login ?? {};
    const localDisabled = ability.password === false && ability.sms !== true && ability.mail !== true;
    if (localDisabled && oauthProviders.value.length === 1) oauthLogin(oauthProviders.value[0].name);
    return true;
  } catch (ex) {
    configError.value = ex instanceof Error ? ex.message : t('登录配置加载失败');
    return false;
  }
}

/** 登录页切换租户：只重拉登录配置与站点品牌，不切换登录态，不刷新整页 */
async function handleTenantSwitch(value: unknown) {
  if (tenantSwitching.value) return;
  const id = Number(value);
  if (!Number.isFinite(id) || id <= 0) return;
  const target = tenantOptions.value.find((item) => item.id === id);
  if (!target) return;

  const key = target.code || String(id);
  tenantSwitching.value = true;
  try {
    if (!(await loadLoginContext(key))) return;
    await router.replace({ path: route.path, query: { ...route.query, tenant: key } });
  } finally {
    tenantSwitching.value = false;
  }
}

onMounted(async () => {
  // SSO/OAuth 回跳：令牌放在 URL 锚点（#token=…），立即写 TokenManager 并清掉锚点
  const authFragment = parseAuthFragment(window.location.hash);
  if (authFragment) {
    applyAuthFragment(authFragment, (token) => cubeApi.tokenManager.setToken(token));
    const url = new URL(window.location.href);
    url.hash = '';
    window.history.replaceState({}, document.title, url.toString());
    await finishLogin();
    return;
  }

  if (cubeApi.tokenManager.getToken()) {
    void router.replace(resolveLoginRedirect(route.query.redirect));
    return;
  }

  // 未绑定第三方账号：后端回跳 /Admin/User/Login?autologin=0，提示注册并绑定
  if (route.query.autologin === '0') {
    unboundMessage.value = t('sso.unbound');
  }

  await loadLoginContext(tenant.value);
});

async function loadCaptcha() {
  try {
    const res = await cubeApi.user.getCaptcha();
    const data = res.data;
    captchaId.value = data?.captchaId ?? '';
    const image = String(data?.image ?? '');
    if (image.startsWith('data:') || image.startsWith('/')) {
      captchaImageSrc.value = image;
      captchaSvg.value = '';
    } else {
      captchaImageSrc.value = '';
      captchaSvg.value = image;
    }
    captchaCode.value = '';
  } catch {
    /* 验证码获取失败时保持隐藏 */
  }
}

function handleLoginResult(res: { code: number; message?: string; data?: LoginResult | null }): boolean {
  const message = res.message ?? '';
  const data = (res.data ?? {}) as LoginResult & { mfaToken?: string; captchaRequired?: boolean; captchaId?: string; captchaImage?: string };

  // 需要图形验证码
  if (data.captchaRequired || /CaptchaRequired/i.test(message)) {
    showCaptcha.value = true;
    if (data.captchaId) captchaId.value = data.captchaId;
    if (data.captchaImage) {
      const image = String(data.captchaImage);
      captchaImageSrc.value = image.startsWith('data:') || image.startsWith('/') ? image : '';
      captchaSvg.value = captchaImageSrc.value ? '' : image;
    } else {
      void loadCaptcha();
    }
    errorMessage.value = message || t('请输入图形验证码');
    return false;
  }

  // MFA 二步验证
  const token = data.mfaToken ?? /mfa_required:(\S+)/.exec(message)?.[1];
  if (token) {
    mfaToken.value = token;
    mfaCode.value = '';
    mfaError.value = '';
    mfaVisible.value = true;
    return false;
  }

  // 待激活
  if (data.pendingActivation) {
    pendingMessage.value = t('账号尚未激活，请先完成激活后再登录');
    pendingAccount.value = form.username || codeForm.username || emailForm.username;
    pendingChannel.value = (data.channels ?? [])[0] === 'sms' ? 'Sms' : 'Mail';
    return false;
  }

  if (res.code === 0 && data.accessToken) return true;

  if (showCaptcha.value) void loadCaptcha();
  errorMessage.value = message || t('登录失败');
  Message.error(errorMessage.value);
  return false;
}

async function finishLogin(): Promise<void> {
  Message.success(t('登录成功'));
  await router.push(resolveLoginRedirect(route.query.redirect));
}

/** 统一登录错误处理：限流倒计时、验证码刷新、就地提示 */
function handleLoginError(ex: unknown) {
  const response = (ex as { response?: { status?: number; headers?: Record<string, string> } })?.response;
  const status = response?.status;
  if (status === 429) {
    const retry = Number(response?.headers?.['retry-after'] ?? 0);
    startRateLimit(Number.isFinite(retry) && retry > 0 ? retry : 60);
    errorMessage.value = rateLimitText.value;
    return;
  }
  const message = ex instanceof Error ? ex.message : t('登录失败');
  if (/captcha/i.test(message)) {
    showCaptcha.value = true;
    void loadCaptcha();
    errorMessage.value = t('auth.captchaRequired');
    return;
  }
  if (/mfa/i.test(message)) {
    errorMessage.value = message;
    return;
  }
  errorMessage.value = message;
  Message.error(message);
}

function goRegister() {
  const query: Record<string, string> = { category: 'oauth' };
  if (route.query.redirect) query.redirect = String(route.query.redirect);
  void router.push({ path: '/register', query });
}

async function handlePasswordLogin() {
  errorMessage.value = '';
  if (!form.username || !form.password) {
    Message.warning(t('请输入用户名和密码'));
    return;
  }
  if (showCaptcha.value && !captchaCode.value) {
    Message.warning(t('请输入验证码'));
    return;
  }
  loading.value = true;
  try {
    if (enableTenant.value) saveTenant(tenantCode.value.trim());
    const res = await cubeApi.user.loginWithPassword(form.username, form.password, {
      captchaId: captchaId.value || undefined,
      captchaCode: captchaCode.value || undefined,
      remember: remember.value,
    });
    if (res.data?.accessToken) cubeApi.tokenManager.setToken(res.data.accessToken, res.data.expireIn);
    if (handleLoginResult(res)) {
      persistLoginGrant(res.data ?? {}, { remember: remember.value, userName: form.username });
      await finishLogin();
    }
  } catch (ex) {
    handleLoginError(ex);
  } finally {
    loading.value = false;
  }
}

async function handleCodeLogin(category: 'mobile' | 'mail') {
  errorMessage.value = '';
  const data = category === 'mobile' ? codeForm : emailForm;
  const loadingRef = category === 'mobile' ? codeLoading : mailLoading;
  if (!data.username) {
    Message.warning(category === 'mobile' ? t('请输入手机号') : t('请输入邮箱地址'));
    return;
  }
  if (!data.code) {
    Message.warning(t('请输入验证码'));
    return;
  }
  loadingRef.value = true;
  try {
    if (enableTenant.value) saveTenant(tenantCode.value.trim());
    const res = await cubeApi.user.login({
      username: data.username,
      password: data.code,
      category,
      remember: remember.value,
      captchaId: showCaptcha.value ? captchaId.value || undefined : undefined,
      captchaCode: showCaptcha.value ? captchaCode.value || undefined : undefined,
    });
    if (res.data?.accessToken) cubeApi.tokenManager.setToken(res.data.accessToken, res.data.expireIn);
    if (handleLoginResult(res)) {
      persistLoginGrant(res.data ?? {}, { remember: remember.value, userName: data.username });
      await finishLogin();
    }
  } catch (ex) {
    handleLoginError(ex);
  } finally {
    loadingRef.value = false;
  }
}

async function submitMfa(): Promise<boolean> {
  if (!mfaCode.value) {
    mfaError.value = t('请输入验证码');
    return false;
  }
  mfaLoading.value = true;
  mfaError.value = '';
  try {
    const res = await cubeApi.user.mfaVerify({ mfaToken: mfaToken.value, code: mfaCode.value });
    if (res.data?.accessToken) {
      cubeApi.tokenManager.setToken(res.data.accessToken, res.data.expireIn);
      persistLoginGrant(res.data, { remember: remember.value, userName: form.username });
      await finishLogin();
      return true;
    }
    mfaError.value = res.message || t('验证码错误');
    return false;
  } catch (ex) {
    mfaError.value = ex instanceof Error ? ex.message : t('验证失败');
    return false;
  } finally {
    mfaLoading.value = false;
  }
}

async function resendActivation() {
  if (!pendingAccount.value) return;
  try {
    await cubeApi.user.sendActivateCode(pendingChannel.value, pendingAccount.value);
    Message.success(t('激活信息已发送'));
    pendingMessage.value = t('激活信息已发送，请查收后完成激活');
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('发送失败'));
  }
}

async function sendLoginCode(channel: 'Sms' | 'Mail') {
  const name = channel === 'Sms' ? codeForm.username : emailForm.username;
  if (!name) {
    Message.warning(channel === 'Sms' ? t('请输入手机号') : t('请输入邮箱地址'));
    return;
  }
  try {
    await cubeApi.user.sendCode({
      channel,
      username: name,
      action: 'login',
      captchaId: showCaptcha.value ? captchaId.value || undefined : undefined,
      captchaCode: showCaptcha.value ? captchaCode.value || undefined : undefined,
    });
    Message.success(t('验证码已发送'));
    const countRef = channel === 'Sms' ? smsCountdown : mailCountdown;
    countRef.value = 60;
    if (showCaptcha.value) void loadCaptcha();
    const timer = setInterval(() => {
      countRef.value -= 1;
      if (countRef.value <= 0) clearInterval(timer);
    }, 1000);
  } catch (ex) {
    if (showCaptcha.value) void loadCaptcha();
    handleLoginError(ex);
  }
}

function oauthLogin(name: string) {
  const redirect = resolveLoginRedirect(route.query.redirect);
  // 前后端分离：source=front-end 让回跳地址带上 #token=… 锚点，由 SPA 解析写 TokenManager
  const target = `${window.location.origin}${redirect}`;
  window.location.href = `/Sso/Login/${encodeURIComponent(name)}?source=front-end&redirect_uri=${encodeURIComponent(target)}`;
}

onBeforeUnmount(() => {
  if (rateTimer) clearInterval(rateTimer);
});
</script>

<style scoped>
.auth-page {
  display: flex;
  align-items: stretch;
  gap: 12px;
  min-height: 100vh;
  padding: 12px;
  background: var(--color-bg-1, #f7f8fa);
  background-size: cover;
}
.login-hero {
  position: relative;
  overflow: hidden;
  flex: 1 1 54%;
  padding: 64px 56px;
  border-radius: 8px;
  color: #fff;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 18px;
  background: linear-gradient(150deg, #165dff 0%, #2f6bff 46%, #722ed1 100%);
}

.login-hero::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 0;
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.07) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.07) 1px, transparent 1px);
  background-size: 32px 32px;
  pointer-events: none;
}

.login-hero::after {
  content: '';
  position: absolute;
  inset-inline-end: -160px;
  inset-block-end: -200px;
  z-index: 0;
  width: 520px;
  height: 520px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 255, 255, 0.18) 0, rgba(255, 255, 255, 0) 68%);
  pointer-events: none;
}

.login-hero > * {
  position: relative;
  z-index: 1;
}
.hero-brand {
  display: flex;
  align-items: center;
  gap: 12px;
}
.hero-logo,
.hero-logo-fallback {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.18);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  object-fit: contain;
}
.hero-name {
  font-size: 15px;
  font-weight: 600;
}
.hero-sub-name {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.62);
}
.hero-title {
  margin: 12px 0 0;
  font-size: 40px;
  line-height: 1.2;
  font-weight: 700;
  letter-spacing: 1px;
}
.hero-desc {
  margin: 0;
  max-width: 460px;
  font-size: 14px;
  line-height: 1.8;
  color: rgba(255, 255, 255, 0.78);
}
.hero-features {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.hero-features li {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.86);
}
.hero-features svg {
  flex: none;
  font-size: 16px;
  opacity: 0.9;
}
.hero-foot {
  margin-top: 24px;
  display: flex;
  gap: 12px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.55);
}
.login-panel-wrap {
  flex: 1 1 46%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 32px;
  background: var(--color-bg-1);
}
.login-card {
  width: 420px;
  border-radius: 8px;
}
@media (max-width: 992px) {
  .auth-page {
    padding: 0;
    gap: 0;
  }
  .login-hero {
    display: none;
  }
  .login-panel-wrap {
    background: transparent;
  }
}
@media (max-width: 480px) {
  .login-panel-wrap {
    padding: 12px;
  }
  .login-card {
    width: 100%;
  }
}
.login-header {
  position: relative;
  text-align: center;
  margin-bottom: 16px;
}
.login-tools {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  margin-bottom: 4px;
}

.theme-toggle {
  color: var(--color-text-3);
}
.login-logo {
  width: 52px;
  height: 52px;
  margin-bottom: 8px;
}
.login-header h2 {
  margin: 0 0 4px;
  font-size: 20px;
}
.login-tip {
  color: #999;
  font-size: 13px;
  margin: 0;
}
.login-sub {
  margin: 0 0 6px;
  color: var(--color-text-3);
  font-size: 12px;
}
.login-alert {
  margin-bottom: 12px;
}
.tenant-context {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
  padding: 8px 10px;
  border: 1px solid rgb(var(--primary-2));
  border-radius: 6px;
  background: rgb(var(--primary-1));
  color: var(--color-text-1);
  font-size: 13px;
}
.tenant-context-text {
  min-width: 0;
  overflow-wrap: anywhere;
}
.tenant-context-switch {
  flex: 0 1 220px;
  min-width: 140px;
}
@media (max-width: 480px) {
  .tenant-context {
    align-items: stretch;
  }
  .tenant-context-switch {
    flex-basis: 100%;
    width: 100%;
  }
}
.captcha-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.captcha-input {
  flex: 1;
}
.captcha-image {
  width: 108px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--color-border-2);
  border-radius: 4px;
  cursor: pointer;
  overflow: hidden;
}
.captcha-image img,
.captcha-image svg {
  width: 100%;
  height: 100%;
}
.oauth-list {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  justify-content: center;
  margin-top: 8px;
}
.oauth-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  cursor: pointer;
  color: inherit;
  text-decoration: none;
}
.oauth-item:hover .oauth-name {
  color: rgb(var(--primary-6));
}
.oauth-logo {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  object-fit: contain;
}
.oauth-fallback {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--color-fill-3);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  font-weight: 600;
}
.oauth-name {
  font-size: 12px;
  margin-top: 4px;
  max-width: 100px;
  text-align: center;
  line-height: 1.3;
  /* 最长两行后省略，避免“新生命…”这类名称被裁成半截 */
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  word-break: break-all;
}
.register-link {
  text-align: center;
  margin-top: 12px;
  font-size: 13px;
  color: var(--color-text-3);
}
.forgot-link {
  text-align: center;
  margin-top: 4px;
}
.login-footer {
  text-align: center;
  margin-top: 16px;
  font-size: 12px;
  color: var(--color-text-3);
}
.login-footer a {
  color: var(--color-text-3);
  text-decoration: none;
}
.login-footer a:hover {
  color: rgb(var(--primary-6));
}
</style>
