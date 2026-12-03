<template>
  <div class="login-wrap" :style="backgroundStyle">
    <a-card class="login-card" :bordered="false">
      <div class="login-header">
        <img v-if="logoSrc" :src="logoSrc" class="login-logo" alt="" />
        <h2>{{ siteConfig?.name || '魔方管理平台' }}</h2>
        <p v-if="siteConfig?.loginTip" class="login-tip">{{ siteConfig.loginTip }}</p>
      </div>

      <a-alert v-if="pendingMessage" type="warning" class="login-alert" :title="pendingMessage">
        <template #action>
          <a-link @click="resendActivation">重新发送</a-link>
        </template>
      </a-alert>
      <a-alert v-if="errorMessage" type="error" class="login-alert" :title="errorMessage" />

      <a-tabs v-model:active-key="activeTab">
        <!-- 密码登录 -->
        <a-tab-pane v-if="passwordEnabled" key="password" title="密码登录">
          <a-form :model="form" layout="vertical" @submit="handlePasswordLogin">
            <a-form-item field="username" label="用户名">
              <a-input v-model="form.username" placeholder="请输入用户名" allow-clear />
            </a-form-item>
            <a-form-item field="password" label="密码">
              <a-input-password v-model="form.password" placeholder="请输入密码" allow-clear />
            </a-form-item>
            <a-form-item v-if="showCaptcha" label="验证码">
              <div class="captcha-row">
                <a-input v-model="captchaCode" placeholder="请输入验证码" class="captcha-input" allow-clear />
                <div class="captcha-image" title="点击刷新" @click="loadCaptcha">
                  <img v-if="captchaImageSrc" :src="captchaImageSrc" alt="验证码" />
                  <span v-else v-html="captchaSvg"></span>
                </div>
              </div>
            </a-form-item>
            <a-form-item v-if="enableTenant" label="租户编码">
              <a-input v-model="tenantCode" placeholder="请输入租户编码" allow-clear />
            </a-form-item>
            <a-form-item>
              <a-checkbox v-model="remember">记住登录状态</a-checkbox>
            </a-form-item>
            <a-form-item>
              <a-button type="primary" html-type="submit" long :loading="loading">登录</a-button>
            </a-form-item>
          </a-form>
        </a-tab-pane>

        <!-- 手机验证码登录 -->
        <a-tab-pane v-if="smsEnabled" key="sms" title="手机验证码">
          <a-form :model="codeForm" layout="vertical">
            <a-form-item label="手机号">
              <a-input v-model="codeForm.username" placeholder="请输入手机号" allow-clear />
            </a-form-item>
            <a-form-item label="验证码">
              <a-input-group>
                <a-input v-model="codeForm.code" placeholder="请输入验证码" style="flex: 1" allow-clear />
                <a-button :disabled="smsCountdown > 0" @click="sendLoginCode('Sms')">
                  {{ smsCountdown > 0 ? `${smsCountdown}s 后重发` : '获取验证码' }}
                </a-button>
              </a-input-group>
            </a-form-item>
            <a-form-item>
              <a-button type="primary" long :loading="codeLoading" @click="handleCodeLogin('mobile')">登录</a-button>
            </a-form-item>
          </a-form>
        </a-tab-pane>

        <!-- 邮箱验证码登录 -->
        <a-tab-pane v-if="mailEnabled" key="email" title="邮箱验证码">
          <a-form :model="emailForm" layout="vertical">
            <a-form-item label="邮箱">
              <a-input v-model="emailForm.username" placeholder="请输入邮箱地址" allow-clear />
            </a-form-item>
            <a-form-item label="验证码">
              <a-input-group>
                <a-input v-model="emailForm.code" placeholder="请输入验证码" style="flex: 1" allow-clear />
                <a-button :disabled="mailCountdown > 0" @click="sendLoginCode('Mail')">
                  {{ mailCountdown > 0 ? `${mailCountdown}s 后重发` : '获取验证码' }}
                </a-button>
              </a-input-group>
            </a-form-item>
            <a-form-item>
              <a-button type="primary" long :loading="mailLoading" @click="handleCodeLogin('mail')">登录</a-button>
            </a-form-item>
          </a-form>
        </a-tab-pane>
      </a-tabs>

      <!-- OAuth 第三方登录 -->
      <template v-if="oauthProviders.length">
        <a-divider>第三方登录</a-divider>
        <div class="oauth-list">
          <a
            v-for="provider in oauthProviders"
            :key="provider.name"
            class="oauth-item"
            :title="provider.nickName || provider.name"
            @click="oauthLogin(provider.name)"
          >
            <img v-if="provider.logo" :src="provider.logo" class="oauth-logo" :alt="provider.nickName || provider.name" />
            <span v-else class="oauth-fallback">{{ (provider.nickName || provider.name).charAt(0).toUpperCase() }}</span>
            <span class="oauth-name">{{ provider.nickName || provider.name }}</span>
          </a>
        </div>
      </template>

      <div v-if="registerEnabled" class="register-link">
        <span>还没有账号？</span>
        <a-link @click="router.push('/register')">立即注册</a-link>
      </div>

      <div v-if="forgotEnabled" class="forgot-link">
        <a-link @click="router.push('/forgot-password')">忘记密码？</a-link>
      </div>

      <div v-if="siteConfig?.copyright || siteConfig?.registration" class="login-footer">
        <div v-if="siteConfig?.copyright" v-html="siteConfig.copyright" class="login-copyright"></div>
        <div v-if="siteConfig?.registration">
          <a href="https://www.beianx.cn/" target="_blank" rel="noopener noreferrer">{{ siteConfig.registration }}</a>
        </div>
      </div>
    </a-card>

    <!-- MFA 二步验证 -->
    <a-modal
      v-if="mfaVisible"
      v-model:visible="mfaVisible"
      title="二步验证"
      :ok-loading="mfaLoading"
      :on-before-ok="submitMfa"
      :mask-closable="false"
    >
      <a-alert v-if="mfaError" type="error" :title="mfaError" class="login-alert" />
      <a-form :model="{}" layout="vertical">
        <a-form-item label="验证码">
          <a-input v-model="mfaCode" placeholder="请输入 Authenticator 验证码或备用码" allow-clear @press-enter="submitMfa" />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Message } from '@arco-design/web-vue';
import type { LoginConfig, LoginResult, OAuthProvider, SiteConfig } from '@newlifex/cube';
import cubeApi from '@/api';
import { useAppStore } from '@/stores/app';
import { saveTenant } from '@/utils/tenant';
import { resolveLoginRedirect } from '@/utils/redirect';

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
const backgroundStyle = computed(() =>
  siteConfig.value?.loginBackground ? { backgroundImage: `url(${siteConfig.value.loginBackground})`, backgroundSize: 'cover' } : {},
);
const passwordEnabled = computed(() => loginConfig.value?.login?.password !== false);
const smsEnabled = computed(() => loginConfig.value?.login?.sms === true);
const mailEnabled = computed(() => loginConfig.value?.login?.mail === true);
const registerEnabled = computed(() => loginConfig.value?.register?.enabled === true);
const forgotEnabled = computed(() => smsEnabled.value || mailEnabled.value);
const enableTenant = computed(() => loginConfig.value?.enableTenant === true);

onMounted(async () => {
  if (cubeApi.tokenManager.getToken()) {
    void router.replace(resolveLoginRedirect(route.query.redirect));
    return;
  }
  try {
    const [configRes, siteRes] = await Promise.all([
      cubeApi.user.getLoginConfig(),
      cubeApi.site.getSite().catch(() => null),
    ]);
    loginConfig.value = configRes.data;
    siteConfig.value = siteRes?.data ?? null;
    if (siteRes?.data) appStore.siteConfig = siteRes.data;
    oauthProviders.value = configRes.data?.oauth ?? [];
    tenantCode.value = configRes.data?.code ?? '';

    if (configRes.data?.login?.password === false) {
      if (configRes.data.login.sms) activeTab.value = 'sms';
      else if (configRes.data.login.mail) activeTab.value = 'email';
    }
    if (configRes.data?.login?.captcha) {
      showCaptcha.value = true;
      await loadCaptcha();
    }
  } catch {
    /* 配置加载失败不阻塞登录 */
  }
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
    errorMessage.value = message || '请输入图形验证码';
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
    pendingMessage.value = '账号尚未激活，请先完成激活后再登录';
    pendingAccount.value = form.username || codeForm.username || emailForm.username;
    pendingChannel.value = (data.channels ?? [])[0] === 'sms' ? 'Sms' : 'Mail';
    return false;
  }

  if (res.code === 0 && data.accessToken) return true;

  if (showCaptcha.value) void loadCaptcha();
  errorMessage.value = message || '登录失败';
  Message.error(errorMessage.value);
  return false;
}

async function finishLogin(): Promise<void> {
  Message.success('登录成功');
  await router.push(resolveLoginRedirect(route.query.redirect));
}

async function handlePasswordLogin() {
  errorMessage.value = '';
  if (!form.username || !form.password) {
    Message.warning('请输入用户名和密码');
    return;
  }
  if (showCaptcha.value && !captchaCode.value) {
    Message.warning('请输入验证码');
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
    if (handleLoginResult(res)) await finishLogin();
  } catch (ex) {
    errorMessage.value = ex instanceof Error ? ex.message : '登录失败';
    Message.error(errorMessage.value);
  } finally {
    loading.value = false;
  }
}

async function handleCodeLogin(category: 'mobile' | 'mail') {
  errorMessage.value = '';
  const data = category === 'mobile' ? codeForm : emailForm;
  const loadingRef = category === 'mobile' ? codeLoading : mailLoading;
  if (!data.username) {
    Message.warning(category === 'mobile' ? '请输入手机号' : '请输入邮箱地址');
    return;
  }
  if (!data.code) {
    Message.warning('请输入验证码');
    return;
  }
  loadingRef.value = true;
  try {
    if (enableTenant.value) saveTenant(tenantCode.value.trim());
    const res = await cubeApi.user.login({ username: data.username, password: data.code, category });
    if (res.data?.accessToken) cubeApi.tokenManager.setToken(res.data.accessToken, res.data.expireIn);
    if (handleLoginResult(res)) await finishLogin();
  } catch (ex) {
    errorMessage.value = ex instanceof Error ? ex.message : '登录失败';
  } finally {
    loadingRef.value = false;
  }
}

async function submitMfa(): Promise<boolean> {
  if (!mfaCode.value) {
    mfaError.value = '请输入验证码';
    return false;
  }
  mfaLoading.value = true;
  mfaError.value = '';
  try {
    const res = await cubeApi.user.mfaVerify({ mfaToken: mfaToken.value, code: mfaCode.value });
    if (res.data?.accessToken) {
      cubeApi.tokenManager.setToken(res.data.accessToken, res.data.expireIn);
      await finishLogin();
      return true;
    }
    mfaError.value = res.message || '验证码错误';
    return false;
  } catch (ex) {
    mfaError.value = ex instanceof Error ? ex.message : '验证失败';
    return false;
  } finally {
    mfaLoading.value = false;
  }
}

async function resendActivation() {
  if (!pendingAccount.value) return;
  try {
    await cubeApi.user.sendActivateCode(pendingChannel.value, pendingAccount.value);
    Message.success('激活信息已发送');
    pendingMessage.value = '激活信息已发送，请查收后完成激活';
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : '发送失败');
  }
}

async function sendLoginCode(channel: 'Sms' | 'Mail') {
  const name = channel === 'Sms' ? codeForm.username : emailForm.username;
  if (!name) {
    Message.warning(channel === 'Sms' ? '请输入手机号' : '请输入邮箱地址');
    return;
  }
  try {
    await cubeApi.user.sendCode({ channel, username: name, action: 'login' });
    Message.success('验证码已发送');
    const countRef = channel === 'Sms' ? smsCountdown : mailCountdown;
    countRef.value = 60;
    const timer = setInterval(() => {
      countRef.value -= 1;
      if (countRef.value <= 0) clearInterval(timer);
    }, 1000);
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : '发送失败');
  }
}

function oauthLogin(name: string) {
  const redirect = resolveLoginRedirect(route.query.redirect);
  window.location.href = `/Sso/Login/${name}?r=${encodeURIComponent(window.location.origin + redirect)}`;
}
</script>

<style scoped>
.login-wrap {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  background: linear-gradient(135deg, #165dff 0%, #722ed1 100%);
}
.login-card {
  width: 460px;
  border-radius: 8px;
}
.login-header {
  text-align: center;
  margin-bottom: 16px;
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
.login-alert {
  margin-bottom: 12px;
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
