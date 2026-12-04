<template>
  <div class="upload-field">
    <div v-if="isImage && value" class="upload-preview">
      <img :src="String(value)" alt="" />
    </div>
    <div class="upload-actions">
      <a-input
        :model-value="String(value ?? '')"
        :disabled="disabled"
        :placeholder="isImage ? t('图片地址') : t('附件地址')"
        allow-clear
        @update:model-value="(v: string) => emit('update:value', v)"
      >
        <template #prefix>
          <icon-image v-if="isImage" />
          <icon-attachment v-else />
        </template>
      </a-input>
      <a-button v-if="!disabled" :loading="uploading" @click="chooseFile">{{ t('上传') }}</a-button>
      <a-link v-if="value && !isImage" :href="String(value)" target="_blank">{{ t('下载') }}</a-link>
    </div>
    <input ref="inputRef" type="file" class="upload-input" :accept="accept" @change="onFileChange" />
    <div class="upload-tip">{{ limitTip }}</div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { Message } from '@arco-design/web-vue';
import { IconAttachment, IconImage } from '@arco-design/web-vue/es/icon';
import type { DataField } from '@newlifex/cube';
import cubeApi from '@/api';
import { t } from '@/utils/i18n';
import { FILE_EXTENSIONS, IMAGE_EXTENSIONS, UPLOAD_LIMITS, acceptOf, validateUpload } from '@/utils/upload';

const props = defineProps<{
  field: DataField;
  value?: unknown;
  disabled?: boolean;
  /** 实体路径（上传接口 = {typePath}/attachments）；为空时仅允许手填地址 */
  uploadType?: string;
  /** 主记录主键，编辑场景关联附件 */
  recordId?: number | string;
}>();

const emit = defineEmits<{
  (e: 'update:value', v: string): void;
}>();

const inputRef = ref<HTMLInputElement | null>(null);
const uploading = ref(false);

const itemType = computed(() => (props.field.itemType ?? '').trim().toLowerCase());
const isImage = computed(() => itemType.value.startsWith('image') || itemType.value === 'avatar' || itemType.value === 'photo');
const accept = computed(() => acceptOf(isImage.value ? IMAGE_EXTENSIONS : FILE_EXTENSIONS));
const limitTip = computed(() => t('支持 {0}，最大 {1}MB', isImage.value ? t('图片') : t('常用文件'), isImage.value ? UPLOAD_LIMITS.image : UPLOAD_LIMITS.file));

function chooseFile() {
  inputRef.value?.click();
}

async function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (!props.uploadType) {
    Message.warning(t('当前字段不支持上传，请直接填写地址'));
    return;
  }
  // 前端先拦类型与大小，服务端仍会二次校验
  const invalid = validateUpload(file, { image: isImage.value });
  if (invalid) {
    Message.warning(invalid);
    return;
  }
  uploading.value = true;
  try {
    const res = await cubeApi.page.uploadFile(props.uploadType, file, {
      id: props.recordId == null ? undefined : Number(props.recordId),
      title: props.field.displayName,
    });
    const path = (res.data as { filePath?: string } | null)?.filePath;
    if (path) {
      emit('update:value', path);
      Message.success(t('上传成功'));
    } else {
      Message.error(res.message || t('upload.typeRejected', file.name));
    }
  } catch (ex) {
    Message.error(ex instanceof Error ? ex.message : t('上传失败'));
  } finally {
    uploading.value = false;
  }
}
</script>

<style scoped>
.upload-field {
  width: 100%;
}
.upload-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.upload-actions .arco-input-wrapper {
  flex: 1;
}
.upload-preview {
  margin-bottom: 6px;
}
.upload-preview img {
  max-width: 96px;
  max-height: 96px;
  border-radius: 4px;
  border: 1px solid var(--color-border-2);
}
.upload-input {
  display: none;
}
.upload-tip {
  margin-top: 4px;
  font-size: 11px;
  color: var(--color-text-3);
}
</style>
