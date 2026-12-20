<template>
  <div class="register-wrap">
    <a-card class="register-card" :bordered="false">
      <div class="register-header">
        <h2>{{ t('注册账号') }}</h2>
        <p v-if="siteConfig?.name" class="register-sub">{{ siteConfig.name }}</p>
      </div>

      <a-alert v-if="oauthMode" type="info" class="register-alert">
        {{ t('第三方账号首次登录，请补全密码完成本地账号创建') }}
      </a-alert>
      <a-alert v-if="errorMessage" type="error" class="register-alert" :title="errorMessage" />
      <a-alert v-if="pendingMessage" type="success" class="register-alert" :title="pendingMessage">
        <template #action>
          <a-link @click="router.push('/login')">{{ t('去登录') }}</a-link>
        </template>
      </a-alert>

      <a-radio-group v-if="!oauthMode && tabs.length > 1" v-model="activeTab" type="button" class="register-tabs">
        <a-radio v-for="tab in tabs" :key="tab.key" :value="tab.key">{{ tab.title }}</a-radio>
      </a-radio-group>

      <a-form :model="form" layout="vertical" @submit="onSubmit">
        <a-form-item v-if="needUsername" :label="t('用户名')">
          <a-input v-model="form.username" :readonly="oauthMode" :placeholder="t('请输入用户名')" allow-clear />
        </a-form-item>

        <a-form-item v-if="needMailField" :label="t('邮箱')" :required="mailRequired">
          <a-input v-model="form.email" :placeholder="t('请输入邮箱')" allow-clear />
        </a-form-item>

        <a-form-item v-if="needMobileField" :label="t('手机号')" :required="mobileRequired">
          <a-input v-model="form.mobile" :placeholder="t('请输入手机号')" allow-clear />
        </a-form-item>

        <a-form-item v-if="activeTab === 'mobile' || activeTab === 'mail'" :label="t('验证码')">
          <a-input-group>
            <a-input v-model="form.code" :placeholder="t('请输入验证码')" style="flex: 1" allow-clear />
            <a-button :disabled="countdown > 0" :loading="sending" @click="sendRegisterCode">
              {{ countdown > 0 ? `${countdown}s 后重发` : t('获取验证码') }}
            </a-button>
          </a-input-group>
        </a-form-item>

        <a-form-item v-if="showCaptcha" :label="t('图形验证码')">
          <div class="captcha-row">
            <a-input v-model="captchaCode" :placeholder="t('请输入图形验证码')" class="captcha-input" allow-clear />
            <div class="captcha-image" :title="t('点击刷新')" @click="loadCaptcha">
              <img v-if="captchaImageSrc" :src="captchaImageSrc" :alt="t('验证码')" />
              <span v-else v-html="captchaSvg"></span>
            </div>
          </div>
        </a-form-item>

        <a-form-item :label="t('密码')">
          <a-input-password v-model="form.password" :placeholder="t('请输入密码')" allow-clear />
        </a-form-item>

        <a-form-item :label="t('确认密码')">
          <a-input-password v-model="form.confirmPassword" :placeholder="t('请再次输入密码')" allow-clear />
        </a-form-item>

        <a-form-item v-if="enableTenant" :label="t('租户编码')">
          <a-input v-model="form.tenantCode" :placeholder="t('请输入租户编码')" allow-clear />
        </a-form-item>

        <a-form-item>
          <a-button type="primary" html-type="submit" long :loading="loading">
            {{ oauthMode ? t('完成绑定并登录') : t('立即注册') }}
          </a-button>
        </a-form-item>
      </a-form>

      <div class="register-footer-link">
        <span>{{ t('已有账号？') }}</span>
        <a-link @click="router.push('/login')">{{ t('去登录') }}</a-link>
      </div>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Message } from '@arco-design/web-vue';
import type { AuthCategory, LoginConfig, SiteConfig } from '@newlifex/cube';
import cubeApi from '@/api';
import { validatePassword, validatePasswordConfirm } from '@/utils/password';
import { persistLoginGrant } from '@/utils/tokenRefresh';
import { saveTenant } from '@/utils/tenant';
import { t } from '@/utils/i18n';

const router = useRouter();
const route = useRoute();

const activeTab = ref<'password' | 'mobile' | 'mail'>('password');
const oauthMode = ref(false);
const loading = ref(false);
const sending = ref(false);
const countdown = ref(0);
const errorMessage = ref('');
const pendingMessage = ref('');
const config = ref<LoginConfig | null>(null);
const siteConfig = ref<SiteConfig | null>(null);

// 图形验证码
const showCaptcha = ref(false);
const captchaId = ref('');
const captchaCode = ref('');
const captchaSvg = ref('');
const captchaImageSrc = ref('');

const form = reactive({
  username: '',
  email: '',
  mobile: '',
  code: '',
  password: '',
  confirmPassword: '',
  oauthToken: '',
  tenantCode: '',
});

let timer: ReturnType<typeof setInterval> | null = null;

const tabs = computed(() => {
  const register = config.value?.register;
  const list: Array<{ key: 'password' | 'mobile' | 'mail'; title: string }> = [];
  if (register?.password !== false) list.push({ key: 'password', title: t('账号注册') });
  if (register?.sms) list.push({ key: 'mobile', title: t('手机注册') });
  if (register?.mail) list.push({ key: 'mail', title: t('邮箱注册') });
  return list;
});

const needUsername = computed(() => activeTab.value === 'password' || oauthMode.value);
const mailRequired = computed(() => config.value?.register?.requireMailVerify === true);
const mobileRequired = computed(() => config.value?.register?.requireMobileVerify === true);
const needMailField = computed(
  () => oauthMode.value || activeTab.value === 'password' || activeTab.value === 'mail' || mailRequired.value || !!form.email,
);
const needMobileField = computed(() => oauthMode.value || activeTab.value === 'mobile' || mobileRequired.value);
const enableTenant = computed(() => config.value?.enableTenant === true);
const channelAccount = computed(() => (activeTab.value === 'mobile' ? form.mobile : form.email));

function startCountdown() {
  if (timer) clearInterval(timer);
  countdown.value = 60;
  timer = setInterval(() => {
    countdown.value -= 1;
    if (countdown.value <= 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  }, 1000);
}

async function loadCaptcha() {
  try {
    const res = await cubeApi.user.getCaptcha();
    captchaId.value = res.data?.captchaId ?? '';
    const image = String(res.data?.image ?? '');
    if (image.startsWith('data:') || image.startsWith('/')) {
      captchaImageSrc.value = image;
      captchaSvg.value = '';
    } else {
      captchaImageSrc.value = '';
      captchaSvg.value = image;
    }
    captchaCode.value = '';
  } catch {
    /* ignore */
  }
}

async function sendRegisterCode() {
  const account = channelAccount.value;
  const channel = activeTab.value === 'mobile' ? 'Sms' : 'Mail';
  if (!account) {
    Message.warning(channel === 'Sms' ? t('请输入手机号') : t('请输入邮箱'));
    return;
  }
  if (showCaptcha.value && !captchaCode.value) {
    Message.warning(t('请输入图形验证码'));
    return;
  }
  sending.value = true;
  errorMessage.value = '';
  try {
    const res = await cubeApi.user.sendCode({
      channel,
      username: account,
      action: 'register',
      captchaId: captchaId.value || undefined,
      captchaCode: captchaCode.value || undefined,
    });
    if (res.code !== 0) {
      errorMessage.value = res.message || t('验证码发送失败');
      if (showCaptcha.value) await loadCaptcha();
      return;
    }
    Message.success(t('验证码已发送'));
    startCountdown();
  } catch (ex) {
    errorMessage.value = ex instanceof Error ? ex.message : t('发送失败');
  } finally {
    sending.value = false;
  }
}

function buildPayload(): Record<string, unknown> {
  const category: AuthCategory = oauthMode.value ? 'oauth' : activeTab.value === 'mobile' ? 'mobile' : activeTab.value === 'mail' ? 'mail' : '';
  const payload: Record<string, unknown> = {
    category,
    username: form.username || channelAccount.value,
    email: form.email || (activeTab.value === 'mail' ? form.email : undefined),
    mobile: form.mobile || (activeTab.value === 'mobile' ? form.mobile : undefined),
    code: form.code || undefined,
    password: form.password,
    confirmPassword: form.confirmPassword,
    oauthToken: oauthMode.value ? form.oauthToken : undefined,
    tenantCode: form.tenantCode || undefined,
  };
  if (showCaptcha.value) {
    payload.captchaId = captchaId.value;
    payload.captchaCode = captchaCode.value;
  }
  return payload;
}

async function onSubmit() {
  errorMessage.value = '';
  pendingMessage.value = '';

  function fail(message: string) {
    errorMessage.value = message;
    Message.warning(message);
  }

  const passwordError = validatePassword(form.password, config.value?.security);
  if (passwordError) {
    fail(passwordError);
    return;
  }
  const confirmError = validatePasswordConfirm(form.password, form.confirmPassword);
  if (confirmError) {
    fail(confirmError);
    return;
  }
  if (!oauthMode.value && activeTab.value === 'password') {
    if (!form.username) {
      fail(t('请输入用户名'));
      return;
    }
    if (mailRequired.value && !form.email) {
      fail(t('请输入邮箱'));
      return;
    }
    if (mobileRequired.value && !form.mobile) {
      fail(t('请输入手机号'));
      return;
    }
  }
  if (activeTab.value === 'mobile' && (!form.mobile || !form.code)) {
    fail(t('请填写手机号和验证码'));
    return;
  }
  if (activeTab.value === 'mail' && (!form.email || !form.code)) {
    fail(t('请填写邮箱和验证码'));
    return;
  }
  if (showCaptcha.value && !captchaCode.value) {
    fail(t('请输入图形验证码'));
    return;
  }

  loading.value = true;
  try {
    if (enableTenant.value && form.tenantCode) saveTenant(form.tenantCode);
    const res = await cubeApi.user.register(buildPayload() as any);
    const data = (res.data ?? {}) as Record<string, any>;
    if (res.code !== 0) {
      errorMessage.value = res.message || t('注册失败');
      if (showCaptcha.value) await loadCaptcha();
      return;
    }
    if (data.pendingActivation) {
      pendingMessage.value = t('注册成功，请先完成邮箱/手机激活后再登录');
      return;
    }
    if (data.accessToken) {
      cubeApi.tokenManager.setToken(data.accessToken, data.expireIn);
      persistLoginGrant(data, { remember: false });
      Message.success(t('注册成功，已自动登录'));
      await router.push('/home');
      return;
    }
    Message.success(t('注册成功，请登录'));
    await router.push('/login');
  } catch (ex) {
    errorMessage.value = ex instanceof Error ? ex.message : t('注册失败');
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  try {
    const [configRes, siteRes] = await Promise.all([cubeApi.user.getLoginConfig(), cubeApi.site.getSite().catch(() => null)]);
    config.value = configRes.data;
    siteConfig.value = siteRes?.data ?? null;
    form.tenantCode = configRes.data?.code ?? '';
    if (configRes.data?.register?.captcha) {
      showCaptcha.value = true;
      await loadCaptcha();
    }
    if (configRes.data?.register?.password === false) {
      if (configRes.data.register.sms) activeTab.value = 'mobile';
      else if (configRes.data.register.mail) activeTab.value = 'mail';
    }
  } catch {
    /* ignore */
  }

  const oauthToken = (route.query.oauthToken as string) || (route.query.token as string) || '';
  if (!oauthToken) return;
  oauthMode.value = true;
  form.oauthToken = oauthToken;
  try {
    const res = await cubeApi.user.getOAuthPendingInfo(oauthToken);
    form.username = res.data?.username || '';
    form.email = res.data?.email || '';
    form.mobile = res.data?.mobile || '';
  } catch {
    Message.warning(t('OAuth 预填信息已过期，请重新发起登录'));
  }
});
</script>

<style scoped>
.register-wrap {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  background: linear-gradient(135deg, #165dff 0%, #722ed1 100%);
}
.register-card {
  width: 480px;
  border-radius: 8px;
}
.register-header {
  text-align: center;
  margin-bottom: 12px;
}
.register-header h2 {
  margin: 0 0 4px;
  font-size: 20px;
}
.register-sub {
  margin: 0;
  color: var(--color-text-3);
  font-size: 13px;
}
.register-alert {
  margin-bottom: 12px;
}
.register-tabs {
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
.register-footer-link {
  text-align: center;
  margin-top: 8px;
  color: var(--color-text-3);
}
</style>
