/**
 * 上传限制（J-04）。
 *
 * 设计稿约定：图片 5MB、普通文件 20MB；类型白名单在浏览器侧先拦一次，
 * 服务端仍会二次校验（前端提示不能替代后端校验）。
 */
import { t } from '@/utils/i18n';

/** 大小上限（MB） */
export const UPLOAD_LIMITS = {
  /** 图片 */
  image: 5,
  /** 普通文件 */
  file: 20,
} as const;

/** 图片扩展名白名单 */
export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'];

/** 普通文件扩展名白名单（含附件常用类型） */
export const FILE_EXTENSIONS = [
  ...IMAGE_EXTENSIONS,
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
  'txt', 'csv', 'json', 'xml', 'zip', 'rar', '7z', 'gz', 'tar',
  'md', 'html', 'css', 'js', 'ts', 'log', 'yaml', 'yml',
];

/** 文件扩展名（小写，不含点） */
export function extensionOf(name: string): string {
  const text = (name ?? '').trim();
  const index = text.lastIndexOf('.');
  return index >= 0 ? text.slice(index + 1).toLowerCase() : '';
}

/** 文件大小展示（MB，保留两位） */
export function fileSizeMb(size: number): string {
  return (Number(size || 0) / 1024 / 1024).toFixed(2);
}

/**
 * 校验上传文件。
 *
 * @param file 文件
 * @param options.image 是否图片字段（图片限制 5MB，其它 20MB）
 * @param options.accept 自定义扩展名白名单（不含点）
 * @returns 错误提示；通过返回空串
 */
export function validateUpload(
  file: Pick<File, 'name' | 'size'>,
  options: { image?: boolean; accept?: string[] } = {},
): string {
  const image = options.image === true;
  const limitMb = image ? UPLOAD_LIMITS.image : UPLOAD_LIMITS.file;
  const ext = extensionOf(file.name);
  const allowed = options.accept?.length ? options.accept.map((item) => item.replace(/^\./, '').toLowerCase()) : image ? IMAGE_EXTENSIONS : FILE_EXTENSIONS;

  if (ext && !allowed.includes(ext)) return t('upload.typeRejected', ext);
  if (Number(file.size) > limitMb * 1024 * 1024) return t('upload.tooLarge', limitMb);
  return '';
}

/** 上传控件的 accept 属性 */
export function acceptOf(accept?: string[]): string | undefined {
  if (!accept?.length) return undefined;
  return accept.map((item) => (item.startsWith('.') ? item : `.${item}`)).join(',');
}
