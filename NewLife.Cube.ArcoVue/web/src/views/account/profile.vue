<template>
  <div class="profile-page">
    <a-spin :loading="loading" style="width: 100%">
      <a-card title="个人资料" class="profile-card">
        <template #extra>
          <a-space>
            <a-button @click="router.push('/home')">返回首页</a-button>
            <a-button type="primary" :loading="saving" @click="save">保存</a-button>
          </a-space>
        </template>

        <a-alert v-if="error" type="error" :title="error" show-icon class="profile-alert" />

        <div class="avatar-block">
          <a-avatar :size="72" :image-url="form.avatar || undefined">
            {{ (form.displayName || form.name || 'U').charAt(0) }}
          </a-avatar>
          <div class="avatar-actions">
            <a-input v-model="form.avatar" placeholder="头像地址" allow-clear style="width: 320px" />
            <a-button :loading="uploading" @click="chooseAvatar">上传头像</a-button>
            <input ref="avatarInput" type="file" accept="image/*" class="hidden-input" @change="onAvatarFile" />
          </div>
        </div>

        <a-form :model="form" layout="vertical">
          <a-row :gutter="16">
            <a-col :xs="24" :sm="12">
              <a-form-item label="用户名">
                <a-input :model-value="form.name" disabled />
              </a-form-item>
            </a-col>
            <a-col :xs="24" :sm="12">
              <a-form-item label="角色">
                <a-input :model-value="form.roleName || '-'" disabled />
              </a-form-item>
            </a-col>
            <a-col :xs="24" :sm="12">
              <a-form-item label="昵称">
                <a-input v-model="form.displayName" allow-clear />
              </a-form-item>
            </a-col>
            <a-col :xs="24" :sm="12">
              <a-form-item label="性别">
                <a-select v-model="form.sex">
                  <a-option :value="0">未知</a-option>
                  <a-option :value="1">男</a-option>
                  <a-option :value="2">女</a-option>
                </a-select>
              </a-form-item>
            </a-col>
            <a-col :xs="24" :sm="12">
              <a-form-item label="邮箱">
                <a-input v-model="form.mail" placeholder="请输入邮箱" allow-clear />
              </a-form-item>
            </a-col>
            <a-col :xs="24" :sm="12">
              <a-form-item label="手机">
                <a-input v-model="form.mobile" placeholder="请输入手机号" allow-clear />
              </a-form-item>
            </a-col>
            <a-col :xs="24" :sm="12">
              <a-form-item label="生日">
                <a-date-picker v-model="form.birthday" value-format="YYYY-MM-DD" style="width: 100%" />
              </a-form-item>
            </a-col>
            <a-col :xs="24" :sm="12">
              <a-form-item label="注册时间">
                <a-input :model-value="form.registerTime || '-'" disabled />
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item label="备注">
                <a-textarea v-model="form.remark" :auto-size="{ minRows: 2 }" allow-clear />
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
      </a-card>
    </a-spin>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Message } from '@arco-design/web-vue';
import type { UserInfo } from '@newlifex/cube';
import cubeApi from '@/api';
import { useUserStore } from '@/stores/user';

const router = useRouter();
const userStore = useUserStore();
const loading = ref(false);
const saving = ref(false);
const uploading = ref(false);
const error = ref('');
const avatarInput = ref<HTMLInputElement | null>(null);

const form = reactive({
  name: '',
  displayName: '',
  roleName: '',
  sex: 0,
  mail: '',
  mobile: '',
  birthday: '',
  avatar: '',
  remark: '',
  registerTime: '',
});

function applyUser(info: UserInfo | null | undefined) {
  if (!info) return;
  form.name = info.name ?? '';
  form.displayName = info.displayName ?? '';
  form.roleName = info.roleName ?? '';
  form.sex = Number(info.sex ?? 0) || 0;
  form.mail = info.mail ?? '';
  form.mobile = info.mobile ?? '';
  form.birthday = info.birthday && !info.birthday.startsWith('0001') ? String(info.birthday).slice(0, 10) : '';
  form.avatar = info.avatar ?? '';
  form.remark = info.remark ?? '';
  form.registerTime = info.registerTime && !info.registerTime.startsWith('0001') ? String(info.registerTime) : '';
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const res = await cubeApi.user.profile();
    applyUser(res.data);
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : '资料加载失败';
  } finally {
    loading.value = false;
  }
}

function chooseAvatar() {
  avatarInput.value?.click();
}

async function onAvatarFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  uploading.value = true;
  try {
    const res = await cubeApi.page.uploadFile('/Admin/User', file, { id: Number(userStore.userInfo?.id ?? 0), title: '头像' });
    const path = res.data?.filePath;
    if (path) {
      form.avatar = String(path);
      Message.success('头像已上传，保存后生效');
    } else {
      Message.error(res.message || '上传失败');
    }
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : '上传失败');
  } finally {
    uploading.value = false;
  }
}

async function save() {
  saving.value = true;
  error.value = '';
  try {
    const res = await cubeApi.user.updateProfile({
      id: Number(userStore.userInfo?.id ?? 0),
      displayName: form.displayName,
      sex: form.sex,
      mail: form.mail || null,
      mobile: form.mobile || null,
      birthday: form.birthday || null,
      avatar: form.avatar || null,
      remark: form.remark || null,
    });
    if (res.code !== 0) {
      error.value = res.message || '保存失败';
      return;
    }
    Message.success('资料已保存');
    await userStore.fetchUserInfo();
    applyUser(res.data);
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : '保存失败';
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.profile-page {
  padding: 0 16px 16px;
}
.profile-card {
  max-width: 960px;
  margin: 0 auto;
}
.profile-alert {
  margin-bottom: 12px;
}
.avatar-block {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 16px;
}
.avatar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.hidden-input {
  display: none;
}
</style>
