<template>
  <div class="security-page">
    <a-spin :loading="loading" style="width: 100%">
      <a-space direction="vertical" :size="16" fill>
        <a-card :title="t('账号安全')">
          <a-descriptions :column="2" bordered size="medium">
            <a-descriptions-item :label="t('用户名')">{{ profile?.name || '-' }}</a-descriptions-item>
            <a-descriptions-item :label="t('角色')">{{ profile?.roleName || '-' }}</a-descriptions-item>
            <a-descriptions-item :label="t('邮箱')">
              <span>{{ profile?.mail || t('未绑定') }}</span>
              <a-tag v-if="profile?.mail" :color="profile.mailVerified ? 'green' : 'orange'" class="verify-tag">
                {{ profile.mailVerified ? t('已验证') : t('未验证') }}
              </a-tag>
            </a-descriptions-item>
            <a-descriptions-item :label="t('手机')">
              <span>{{ profile?.mobile || t('未绑定') }}</span>
              <a-tag v-if="profile?.mobile" :color="profile.mobileVerified ? 'green' : 'orange'" class="verify-tag">
                {{ profile.mobileVerified ? t('已验证') : t('未验证') }}
              </a-tag>
            </a-descriptions-item>
          </a-descriptions>

          <a-divider orientation="left">{{ t('验证 / 更换联系方式') }}</a-divider>
          <a-form :model="contactForm" layout="inline">
            <a-form-item :label="t('渠道')">
              <a-select v-model="contactForm.channel" style="width: 110px">
                <a-option value="mail">{{ t('邮箱') }}</a-option>
                <a-option value="sms">{{ t('手机') }}</a-option>
              </a-select>
            </a-form-item>
            <a-form-item :label="t('新账号')">
              <a-input v-model="contactForm.account" :placeholder="t('请输入邮箱或手机号')" style="width: 220px" allow-clear />
            </a-form-item>
            <a-form-item :label="t('验证码')">
              <a-input-group>
                <a-input v-model="contactForm.code" :placeholder="t('验证码')" style="width: 120px" allow-clear />
                <a-button :disabled="contactCountdown > 0" @click="sendContactCode">
                  {{ contactCountdown > 0 ? `${contactCountdown}s` : t('获取验证码') }}
                </a-button>
              </a-input-group>
            </a-form-item>
            <a-form-item>
              <a-button type="primary" :loading="verifying" @click="verifyContact">{{ t('提交验证') }}</a-button>
            </a-form-item>
          </a-form>
        </a-card>

        <a-card :title="t('修改密码')">
          <a-alert v-if="passwordError" type="error" :title="passwordError" show-icon class="security-alert" />
          <a-form :model="passwordForm" layout="vertical" @submit="changePassword">
            <a-row :gutter="16">
              <a-col :xs="24" :sm="8">
                <a-form-item v-if="requireOldPass" :label="t('原密码')" required>
                  <a-input-password v-model="passwordForm.oldPassword" :placeholder="t('请输入原密码')" allow-clear />
                </a-form-item>
                <a-form-item v-else :label="t('原密码')">
                  <span class="form-note">{{ t('当前登录方式无需原密码') }}</span>
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="8">
                <a-form-item :label="t('新密码')">
                  <a-input-password v-model="passwordForm.newPassword" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="8">
                <a-form-item :label="t('确认新密码')">
                  <a-input-password v-model="passwordForm.newPassword2" allow-clear />
                </a-form-item>
              </a-col>
            </a-row>
            <a-button type="primary" @click="changePassword" :loading="changing">{{ t('修改密码') }}</a-button>
          </a-form>
        </a-card>

        <a-card :title="t('二步验证（MFA）')">
          <a-space direction="vertical" fill>
            <a-alert v-if="!mfaAvailable" type="info" show-icon :title="t('站点未开放二步验证')" />
            <template v-else>
              <div class="security-row">
                <span>{{ t('状态：') }}</span>
                <a-tag :color="mfaEnabled ? 'green' : 'gray'">{{ mfaEnabled ? t('已开启') : t('未开启') }}</a-tag>
                <a-button v-if="!mfaEnabled" type="primary" size="small" @click="startMfaSetup">{{ t('启用') }}</a-button>
                <a-button v-else status="danger" size="small" @click="mfaDisableVisible = true">{{ t('禁用') }}</a-button>
              </div>

              <a-modal v-model:visible="mfaSetupVisible" :title="t('启用二步验证')" :footer="false" :width="520">
                <a-alert type="info" show-icon class="security-alert" :title="t('使用 Authenticator App 扫描或手动录入密钥后，输入第一个验证码完成启用')" />
                <a-descriptions :column="1" bordered size="small">
                  <a-descriptions-item :label="t('密钥')">{{ mfaSecret }}</a-descriptions-item>
                  <a-descriptions-item :label="t('二维码 URI')">{{ mfaQrCodeUri }}</a-descriptions-item>
                </a-descriptions>
                <a-form :model="{}" layout="vertical" style="margin-top: 12px">
                  <a-form-item :label="t('验证码')">
                    <a-input v-model="mfaCode" :placeholder="t('请输入 6 位验证码')" allow-clear />
                  </a-form-item>
                </a-form>
                <a-space>
                  <a-button type="primary" :loading="mfaActivating" @click="activateMfa">{{ t('确认启用') }}</a-button>
                  <a-button @click="mfaSetupVisible = false">{{ t('取消') }}</a-button>
                </a-space>
              </a-modal>

              <a-modal
                v-if="mfaDisableVisible"
                v-model:visible="mfaDisableVisible"
                :title="t('禁用二步验证')"
                :ok-loading="mfaDisabling"
                :on-before-ok="disableMfa"
              >
                <a-form :model="{}" layout="vertical">
                  <a-form-item :label="t('验证码')">
                    <a-input v-model="mfaCode" :placeholder="t('请输入当前验证码')" allow-clear />
                  </a-form-item>
                </a-form>
              </a-modal>
            </template>
          </a-space>
        </a-card>

        <a-card :title="t('第三方账号绑定')">
          <a-empty v-if="!binds?.connects?.length && !binds?.oAuthItems?.length" :description="t('暂无已绑定账号')" />
          <a-table v-else :columns="bindColumns" :data="binds?.connects ?? []" :pagination="false" size="small">
            <template #cell-operations="{ record }">
              <a-popconfirm :content="t('确认解绑该第三方账号？')" @ok="unbind(record)">
                <a-button type="text" size="mini" status="danger">{{ t('解绑') }}</a-button>
              </a-popconfirm>
            </template>
          </a-table>
          <div v-if="binds?.oAuthItems?.length" class="bind-platforms">
            <span class="bind-label">{{ t('可绑定平台：') }}</span>
            <a-space wrap>
              <a-tag v-for="item in binds.oAuthItems" :key="item.name" color="arcoblue" class="bind-tag">
                {{ item.nickName || item.name }}
                <a-link class="bind-link" @click="bindPlatform(item.name)">{{ t('绑定') }}</a-link>
              </a-tag>
            </a-space>
          </div>
        </a-card>

        <a-card :title="t('注销账号')" class="danger-card">
          <a-alert type="error" show-icon :title="t('注销账号不可恢复：账号将被禁用，个性化数据将被清空')" />
          <a-button status="danger" style="margin-top: 12px" @click="closeAccount">{{ t('注销账号') }}</a-button>
        </a-card>
      </a-space>
    </a-spin>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Message, Modal } from '@arco-design/web-vue';
import type { BindsResult, LoginConfig, UserInfo } from '@newlifex/cube';
import cubeApi from '@/api';
import { validatePassword, validatePasswordConfirm } from '@/utils/password';
import { t } from '@/utils/i18n';

const router = useRouter();
const loading = ref(false);
const profile = ref<UserInfo | null>(null);
const config = ref<LoginConfig | null>(null);

// 联系方式验证
const contactForm = reactive({ channel: 'mail' as 'mail' | 'sms', account: '', code: '' });
const contactCountdown = ref(0);
const verifying = ref(false);
let contactTimer: ReturnType<typeof setInterval> | null = null;

// 修改密码
const passwordForm = reactive({ oldPassword: '', newPassword: '', newPassword2: '' });
const passwordError = ref('');
const changing = ref(false);
/** 当前登录方式是否需要校验原密码；策略接口不可用时按需要处理（保守） */
const requireOldPass = ref(true);

// MFA
const mfaAvailable = ref(false);
const mfaEnabled = ref(false);
const mfaSetupVisible = ref(false);
const mfaDisableVisible = ref(false);
const mfaSecret = ref('');
const mfaQrCodeUri = ref('');
const mfaCode = ref('');
const mfaActivating = ref(false);
const mfaDisabling = ref(false);

// 第三方绑定
const binds = ref<BindsResult | null>(null);
const bindColumns = [
  { title: t('平台'), dataIndex: 'provider' },
  { title: t('昵称'), dataIndex: 'nickName' },
  { title: t('绑定时间'), dataIndex: 'createTime' },
  { title: t('操作'), dataIndex: 'operations', width: 90 },
];

async function load() {
  loading.value = true;
  try {
    const [profileRes, configRes, bindsRes, statusRes, policyRes] = await Promise.all([
      cubeApi.user.profile(),
      cubeApi.user.getLoginConfig().catch(() => null),
      cubeApi.user.binds().catch(() => null),
      cubeApi.user.mfaStatus().catch(() => null),
      cubeApi.user.changePasswordPolicy().catch(() => null),
    ]);
    profile.value = profileRes.data;
    config.value = configRes?.data ?? null;
    binds.value = bindsRes?.data ?? null;
    mfaAvailable.value = statusRes?.data?.available ?? config.value?.security?.mfaAvailable ?? false;
    mfaEnabled.value = statusRes?.data?.enabled ?? false;
    if (typeof policyRes?.data?.requireOldPass === 'boolean') requireOldPass.value = policyRes.data.requireOldPass;
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('安全信息加载失败'));
  } finally {
    loading.value = false;
  }
}

async function sendContactCode() {
  if (!contactForm.account) {
    Message.warning(t('请输入邮箱或手机号'));
    return;
  }
  try {
    const res = await cubeApi.user.sendCode({
      channel: contactForm.channel === 'mail' ? 'Mail' : 'Sms',
      username: contactForm.account,
      action: 'bind',
    });
    if (res.code !== 0) {
      Message.error(res.message || t('发送失败'));
      return;
    }
    Message.success(t('验证码已发送'));
    contactCountdown.value = 60;
    if (contactTimer) clearInterval(contactTimer);
    contactTimer = setInterval(() => {
      contactCountdown.value -= 1;
      if (contactCountdown.value <= 0 && contactTimer) {
        clearInterval(contactTimer);
        contactTimer = null;
      }
    }, 1000);
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('发送失败'));
  }
}

async function verifyContact() {
  if (!contactForm.account || !contactForm.code) {
    Message.warning(t('请填写新账号与验证码'));
    return;
  }
  verifying.value = true;
  try {
    const res = await cubeApi.user.verifyContact({
      channel: contactForm.channel,
      account: contactForm.account,
      code: contactForm.code,
    });
    if (res.code !== 0) {
      Message.error(res.message || t('验证失败'));
      return;
    }
    Message.success(t('联系方式已验证'));
    contactForm.code = '';
    await load();
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('验证失败'));
  } finally {
    verifying.value = false;
  }
}

async function changePassword() {
  if (changing.value) return;
  passwordError.value = '';
  if (requireOldPass.value && !passwordForm.oldPassword) {
    passwordError.value = t('请输入原密码');
    return;
  }
  const passwordRuleError = validatePassword(passwordForm.newPassword, config.value?.security);
  if (passwordRuleError) {
    passwordError.value = passwordRuleError;
    return;
  }
  const confirmError = validatePasswordConfirm(passwordForm.newPassword, passwordForm.newPassword2);
  if (confirmError) {
    passwordError.value = confirmError;
    return;
  }
  changing.value = true;
  try {
    const res = await cubeApi.user.changePassword({
      oldPassword: passwordForm.oldPassword || undefined,
      newPassword: passwordForm.newPassword,
      newPassword2: passwordForm.newPassword2,
    });
    if (res.code !== 0) {
      passwordError.value = res.message || t('修改失败');
      return;
    }
    Message.success(t('密码修改成功'));
    passwordForm.oldPassword = '';
    passwordForm.newPassword = '';
    passwordForm.newPassword2 = '';
  } catch (ex) {
    passwordError.value = ex instanceof Error ? ex.message : t('修改失败');
  } finally {
    changing.value = false;
  }
}

async function startMfaSetup() {
  try {
    const res = await cubeApi.user.mfaSetup();
    if (res.code !== 0 || !res.data) {
      Message.error(res.message || t('初始化失败'));
      return;
    }
    mfaSecret.value = res.data.secret;
    mfaQrCodeUri.value = res.data.qrCodeUri;
    mfaCode.value = '';
    mfaSetupVisible.value = true;
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('初始化失败'));
  }
}

async function activateMfa() {
  if (!mfaCode.value) {
    Message.warning(t('请输入验证码'));
    return;
  }
  mfaActivating.value = true;
  try {
    const res = await cubeApi.user.mfaActivate(mfaCode.value);
    if (res.code !== 0) {
      Message.error(res.message || t('启用失败'));
      return;
    }
    mfaSetupVisible.value = false;
    mfaEnabled.value = true;
    const codes = res.data?.backupCodes ?? [];
    Modal.info({
      title: t('二步验证已启用'),
      content: codes.length ? t('备用码（请妥善保存，每个只能使用一次）：{0}', codes.join('、')) : t('二步验证已启用'),
    });
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('启用失败'));
  } finally {
    mfaActivating.value = false;
  }
}

async function disableMfa(): Promise<boolean> {
  if (!mfaCode.value) {
    Message.warning(t('请输入验证码'));
    return false;
  }
  mfaDisabling.value = true;
  try {
    const res = await cubeApi.user.mfaDisable(mfaCode.value);
    if (res.code !== 0) {
      Message.error(res.message || t('禁用失败'));
      return false;
    }
    mfaEnabled.value = false;
    mfaCode.value = '';
    Message.success(t('二步验证已禁用'));
    return true;
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('禁用失败'));
    return false;
  } finally {
    mfaDisabling.value = false;
  }
}

async function unbind(record: Record<string, unknown>) {
  const provider = String(record.provider ?? '');
  if (!provider) return;
  try {
    const res = await cubeApi.user.unbind(provider);
    if (res.code !== 0) {
      Message.error(res.message || t('解绑失败'));
      return;
    }
    Message.success(t('已解绑'));
    await load();
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('解绑失败'));
  }
}

/** 跳转第三方绑定：/Sso/Bind/{provider} 完成后回到当前页 */
function bindPlatform(provider?: string) {
  if (!provider) return;
  const back = window.location.origin + window.location.pathname;
  window.location.href = `/Sso/Bind/${encodeURIComponent(provider)}?r=${encodeURIComponent(back)}`;
}

function closeAccount() {
  Modal.confirm({
    title: t('注销账号'),
    content: t('注销后账号将被禁用且数据不可恢复，确认继续？'),
    okButtonProps: { status: 'danger' },
    onOk: async () => {
      try {
        const res = await cubeApi.user.closeAccount();
        if (res.code !== 0) {
          Message.error(res.message || t('注销失败'));
          return;
        }
        cubeApi.tokenManager.clearToken();
        Message.success(t('账号已注销'));
        await router.push('/login');
      } catch (ex) {
        Message.error(ex instanceof Error ? ex.message : t('注销失败'));
      }
    },
  });
}

onMounted(load);

onBeforeUnmount(() => {
  if (contactTimer) clearInterval(contactTimer);
});
</script>

<style scoped>
.form-note {
  color: var(--color-text-3);
  font-size: 13px;
}
.security-page {
  padding: 0 16px 16px;
  max-width: 1000px;
  margin: 0 auto;
}
.security-alert {
  margin-bottom: 12px;
}
.verify-tag {
  margin-left: 8px;
}
.security-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.bind-platforms {
  margin-top: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.bind-label {
  color: var(--color-text-3);
  font-size: 13px;
}
.bind-link {
  margin-left: 6px;
  font-size: 12px;
}
.danger-card {
  border-color: rgb(var(--danger-6));
}
</style>
