<template>
  <div class="activate-wrap">
    <a-card class="activate-card" :bordered="false">
      <div class="activate-header">
        <h2>{{ t('账号激活') }}</h2>
        <p v-if="siteConfig?.name" class="activate-sub">{{ siteConfig.name }}</p>
      </div>

      <a-spin :loading="linking" style="width: 100%">
        <a-result v-if="linkResult" :status="linkResult.success ? 'success' : 'error'" :title="linkResult.title" :subtitle="linkResult.subtitle">
          <template #extra>
            <a-button type="primary" @click="router.push('/login')">{{ t('去登录') }}</a-button>
          </template>
        </a-result>

        <template v-else>
          <a-alert v-if="message" :type="success ? 'success' : 'error'" :title="message" class="activate-alert" />
          <a-form :model="form" layout="vertical" @submit="activate">
            <a-form-item :label="t('激活渠道')">
              <a-radio-group v-model="form.channel" type="button">
                <a-radio value="mail">{{ t('邮箱') }}</a-radio>
                <a-radio value="sms">{{ t('手机') }}</a-radio>
              </a-radio-group>
            </a-form-item>
            <a-form-item :label="t('邮箱或手机号')">
              <a-input v-model="form.account" :placeholder="t('请输入注册时使用的邮箱或手机号')" allow-clear />
            </a-form-item>
            <a-form-item :label="t('验证码')">
              <a-input-group>
                <a-input v-model="form.code" :placeholder="t('请输入验证码')" style="flex: 1" allow-clear />
                <a-button :disabled="countdown > 0" :loading="sending" @click="resend">
                  {{ countdown > 0 ? `${countdown}s` : t('获取验证码') }}
                </a-button>
              </a-input-group>
            </a-form-item>
            <a-form-item>
              <a-button type="primary" long @click="activate" :loading="activating">{{ t('激活账号') }}</a-button>
            </a-form-item>
            <a-form-item>
              <a-link @click="router.push('/login')">{{ t('返回登录') }}</a-link>
            </a-form-item>
          </a-form>
        </template>
      </a-spin>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Message } from '@arco-design/web-vue';
import type { SiteConfig } from '@newlifex/cube';
import cubeApi from '@/api';
import { t } from '@/utils/i18n';

const route = useRoute();
const router = useRouter();
const siteConfig = ref<SiteConfig | null>(null);
const linking = ref(false);
const linkResult = ref<{ success: boolean; title: string; subtitle: string } | null>(null);
const activating = ref(false);
const sending = ref(false);
const countdown = ref(0);
const success = ref(false);
const message = ref('');
let timer: ReturnType<typeof setInterval> | null = null;

const form = reactive({
  channel: 'mail' as 'mail' | 'sms',
  account: '',
  code: '',
});

async function activateByLink(token: string, account: string) {
  linking.value = true;
  try {
    const res = await cubeApi.user.activateByLink(token, account);
    const ok = res.code === 0 && !!res.data?.activated;
    linkResult.value = {
      success: ok,
      title: ok ? t('激活成功') : t('激活失败'),
      subtitle: ok ? t('账号已激活，请使用新账号登录') : res.message || t('激活链接无效或已过期'),
    };
  } catch (ex) {
    linkResult.value = { success: false, title: t('激活失败'), subtitle: ex instanceof Error ? ex.message : t('激活链接无效或已过期') };
  } finally {
    linking.value = false;
  }
}

async function activate() {
  if (!form.account || !form.code) {
    Message.warning(t('请填写邮箱/手机号与验证码'));
    return;
  }
  activating.value = true;
  message.value = '';
  try {
    const res = await cubeApi.user.activateByCode({ channel: form.channel, account: form.account, code: form.code });
    success.value = res.code === 0 && !!res.data?.activated;
    message.value = success.value ? t('激活成功，请使用该账号登录') : res.message || t('激活失败');
    if (success.value) {
      Message.success(t('激活成功'));
      await router.push('/login');
    }
  } catch (ex) {
    success.value = false;
    message.value = ex instanceof Error ? ex.message : t('激活失败');
  } finally {
    activating.value = false;
  }
}

async function resend() {
  if (!form.account) {
    Message.warning(t('请输入邮箱或手机号'));
    return;
  }
  sending.value = true;
  try {
    const res = await cubeApi.user.sendActivateCode(form.channel, form.account);
    if (res.code !== 0) {
      Message.error(res.message || t('发送失败'));
      return;
    }
    Message.success(t('激活信息已发送'));
    countdown.value = 60;
    if (timer) clearInterval(timer);
    timer = setInterval(() => {
      countdown.value -= 1;
      if (countdown.value <= 0 && timer) {
        clearInterval(timer);
        timer = null;
      }
    }, 1000);
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('发送失败'));
  } finally {
    sending.value = false;
  }
}

onMounted(async () => {
  try {
    const siteRes = await cubeApi.site.getSite().catch(() => null);
    siteConfig.value = siteRes?.data ?? null;
  } catch {
    /* ignore */
  }

  const token = String(route.query.token ?? '');
  const account = String(route.query.account ?? route.query.user ?? '');
  form.account = account;
  if (token && account) await activateByLink(token, account);
});

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<style scoped>
.activate-wrap {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  background: var(--color-bg-2);
}
.activate-card {
  width: 440px;
}
.activate-header {
  text-align: center;
  margin-bottom: 16px;
}
.activate-header h2 {
  margin: 0 0 4px;
  font-size: 20px;
}
.activate-sub {
  margin: 0;
  color: var(--color-text-3);
  font-size: 13px;
}
.activate-alert {
  margin-bottom: 12px;
}
</style>
