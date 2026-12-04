<template>
  <div class="forgot-wrap">
    <a-card class="forgot-card" :bordered="false">
      <div class="forgot-header">
        <h2>{{ t('重置密码') }}</h2>
        <p v-if="siteConfig?.name" class="forgot-sub">{{ siteConfig.name }}</p>
      </div>

      <a-alert v-if="channels.length === 0" type="warning" show-icon :title="t('站点未开启短信或邮件通道，暂不支持自助重置密码，请联系管理员')" />

      <a-form v-else-if="step === 'input'" :model="form" layout="vertical" @submit="onSendCode">
        <a-form-item :label="t('手机号或邮箱')" field="username">
          <a-input v-model="form.username" :placeholder="t('请输入手机号或邮箱')" allow-clear />
        </a-form-item>
        <a-form-item v-if="channels.length > 1" :label="t('验证渠道')">
          <a-radio-group v-model="form.channel" type="button">
            <a-radio v-for="channel in channels" :key="channel" :value="channel">
              {{ channel === 'Sms' ? t('短信') : t('邮箱') }}
            </a-radio>
          </a-radio-group>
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
        <a-alert v-if="error" type="error" :title="error" class="forgot-alert" />
        <a-form-item>
          <a-button type="primary" long @click="onSendCode" :loading="sending">{{ t('发送验证码') }}</a-button>
        </a-form-item>
        <a-form-item>
          <a-link @click="router.push('/login')">{{ t('返回登录') }}</a-link>
        </a-form-item>
      </a-form>

      <a-form v-else :model="form" layout="vertical" @submit="onConfirmReset">
        <a-form-item :label="t('验证码')">
          <a-input-group>
            <a-input v-model="form.code" :placeholder="t('请输入验证码')" style="flex: 1" allow-clear />
            <a-button :disabled="countdown > 0" :loading="sending" @click="onSendCode">
              {{ countdown > 0 ? `${countdown}s` : t('重新发送') }}
            </a-button>
          </a-input-group>
        </a-form-item>
        <a-form-item :label="t('新密码')">
          <a-input-password v-model="form.newPassword" :placeholder="t('请输入新密码')" allow-clear />
        </a-form-item>
        <a-form-item :label="t('确认密码')">
          <a-input-password v-model="form.confirmPassword" :placeholder="t('请再次输入新密码')" allow-clear />
        </a-form-item>
        <a-alert v-if="error" type="error" :title="error" class="forgot-alert" />
        <a-form-item>
          <a-button type="primary" long @click="onConfirmReset" :loading="submitting">{{ t('确认重置') }}</a-button>
        </a-form-item>
        <a-form-item>
          <a-space>
            <a-link @click="onBack">{{ t('上一步') }}</a-link>
            <a-divider direction="vertical" />
            <a-link @click="router.push('/login')">{{ t('返回登录') }}</a-link>
          </a-space>
        </a-form-item>
      </a-form>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Message } from '@arco-design/web-vue';
import { encryptPassword } from '@newlifex/cube';
import type { LoginConfig, SiteConfig } from '@newlifex/cube';
import cubeApi from '@/api';
import { validatePassword, validatePasswordConfirm } from '@/utils/password';
import { t } from '@/utils/i18n';

const router = useRouter();

const config = ref<LoginConfig | null>(null);
const siteConfig = ref<SiteConfig | null>(null);
const step = ref<'input' | 'verify'>('input');
const sending = ref(false);
const submitting = ref(false);
const countdown = ref(0);
const error = ref('');
const captchaId = ref('');
const captchaCode = ref('');
const captchaSvg = ref('');
const captchaImageSrc = ref('');
let timer: ReturnType<typeof setInterval> | null = null;

const form = reactive({
  username: '',
  channel: 'Sms' as 'Sms' | 'Mail',
  code: '',
  newPassword: '',
  confirmPassword: '',
});

const channels = computed(() => {
  const login = config.value?.login;
  const list: Array<'Sms' | 'Mail'> = [];
  if (login?.sms) list.push('Sms');
  if (login?.mail) list.push('Mail');
  return list;
});

const showCaptcha = computed(() => config.value?.login?.sendCode === true);

function startCountdown(seconds = 60) {
  if (timer) clearInterval(timer);
  countdown.value = seconds;
  timer = setInterval(() => {
    countdown.value -= 1;
    if (countdown.value <= 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  }, 1000);
}

async function loadCaptcha() {
  if (!showCaptcha.value) return;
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

async function onSendCode() {
  if (!form.username) {
    Message.warning(t('请输入手机号或邮箱'));
    return;
  }
  if (showCaptcha.value && !captchaCode.value) {
    Message.warning(t('请输入图形验证码'));
    return;
  }
  if (channels.value.length === 1) form.channel = channels.value[0];
  sending.value = true;
  error.value = '';
  try {
    const res = await cubeApi.user.sendCode({
      channel: form.channel,
      username: form.username,
      action: 'reset',
      captchaId: captchaId.value || undefined,
      captchaCode: captchaCode.value || undefined,
    });
    if (res.code !== 0) {
      error.value = res.message || t('发送失败，请稍后重试');
      if (showCaptcha.value) await loadCaptcha();
      return;
    }
    step.value = 'verify';
    startCountdown();
    Message.success(t('验证码已发送'));
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : t('发送失败，请稍后重试');
  } finally {
    sending.value = false;
  }
}

async function onConfirmReset() {
  if (!form.code) {
    error.value = t('请输入验证码');
    return;
  }
  const passwordError = validatePassword(form.newPassword, config.value?.security);
  if (passwordError) {
    error.value = passwordError;
    return;
  }
  const confirmError = validatePasswordConfirm(form.newPassword, form.confirmPassword);
  if (confirmError) {
    error.value = confirmError;
    return;
  }

  submitting.value = true;
  error.value = '';
  try {
    let finalPassword = form.newPassword;
    let finalConfirm = form.confirmPassword;
    let challengeId: string | undefined;
    try {
      const challenge = (await cubeApi.user.getChallenge()).data;
      if (challenge?.publicKey) {
        finalPassword = await encryptPassword(form.newPassword, challenge.publicKey);
        finalConfirm = await encryptPassword(form.confirmPassword, challenge.publicKey);
        challengeId = challenge.challengeId;
      }
    } catch {
      // 挑战接口不可用时降级明文
    }

    const res = await cubeApi.user.resetPassword({
      username: form.username,
      code: form.code,
      newPassword: finalPassword,
      confirmPassword: finalConfirm,
      challengeId,
    });
    if (res.code !== 0) {
      error.value = res.message || t('重置失败，请重试');
      return;
    }
    Message.success(t('密码重置成功，请使用新密码登录'));
    await router.push('/login');
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : t('重置失败，请重试');
  } finally {
    submitting.value = false;
  }
}

function onBack() {
  step.value = 'input';
  error.value = '';
  form.code = '';
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  countdown.value = 0;
}

onMounted(async () => {
  try {
    const [configRes, siteRes] = await Promise.all([cubeApi.user.getLoginConfig(), cubeApi.site.getSite().catch(() => null)]);
    config.value = configRes.data;
    siteConfig.value = siteRes?.data ?? null;
    if (channels.value.length === 1) form.channel = channels.value[0];
    await loadCaptcha();
  } catch {
    /* ignore */
  }
});

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<style scoped>
.forgot-wrap {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  background: var(--color-bg-2);
}
.forgot-card {
  width: 440px;
  padding: 8px;
}
.forgot-header {
  text-align: center;
  margin-bottom: 16px;
}
.forgot-header h2 {
  margin: 0 0 4px;
  font-size: 20px;
}
.forgot-sub {
  margin: 0;
  color: var(--color-text-3);
  font-size: 13px;
}
.forgot-alert {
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
</style>
