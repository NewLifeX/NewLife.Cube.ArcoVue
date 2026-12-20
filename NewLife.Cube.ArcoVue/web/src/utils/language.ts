/**
 * 界面语言偏好。
 *
 * 服务端按 Accept-Language 解析请求语言（菜单、元数据与运行时消息随语言变化），
 * 选择结果写入 localStorage，由 API 客户端统一附加请求头；静态文案保持简体中文。
 */
const STORAGE_KEY = 'cube.arco.lang';

/** 从右到左书写的语言 */
const RTL_LANGUAGES = ['ar', 'he', 'fa', 'ur', 'yi'];
/** 当前站点的默认语言，仅在没有显式用户偏好时生效 */
let siteDefaultLanguage = '';

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** 读取已保存的语言；未设置返回空串 */
export function loadLanguage(): string {
  const store = storage();
  if (!store) return '';
  try {
    return store.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

/** 保存语言偏好 */
export function saveLanguage(language: string): void {
  const store = storage();
  if (!store) return;
  try {
    if (language) store.setItem(STORAGE_KEY, language);
    else store.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * 应用站点下发的默认语言。
 *
 * 显式保存的语言偏好优先；未选择时使用站点/租户默认语言并同步 html lang/dir。
 *
 * @param language 站点或租户默认语言
 */
export function applySiteDefaultLanguage(language?: string): void {
  siteDefaultLanguage = (language ?? '').trim();
  const saved = loadLanguage();
  if (saved) {
    applyLanguage(saved);
    return;
  }
  const fallback = siteDefaultLanguage || (typeof navigator !== 'undefined' ? navigator.language : '');
  applyLanguage(fallback || undefined);
}

/** 读取当前站点默认语言 */
export function getSiteDefaultLanguage(): string {
  return siteDefaultLanguage;
}

/** 附加到 API 请求的语言头；未选择时返回空对象（交给浏览器 Accept-Language） */
export function languageHeaders(): Record<string, string> {
  const language = loadLanguage();
  return language ? { 'Accept-Language': language } : {};
}

/** 语言是否从右到左 */
export function isRtlLanguage(language: string): boolean {
  const tag = (language ?? '').trim().toLowerCase();
  if (!tag) return false;
  return RTL_LANGUAGES.some((code) => tag === code || tag.startsWith(`${code}-`));
}

/**
 * 应用语言到 `html`：更新 `lang` 与 `dir`（RTL 语言自动切换书写方向）。
 *
 * 未指定语言时回退浏览器默认语言。
 *
 * @param language 语言代码，如 zh-CN / en-US / ar-SA
 */
export function applyLanguage(language?: string): void {
  const html = typeof document !== 'undefined' ? document.documentElement : null;
  if (!html) return;
  const tag = (language || html.getAttribute('lang') || 'zh-CN').trim();
  html.setAttribute('lang', tag);
  html.setAttribute('dir', isRtlLanguage(tag) ? 'rtl' : 'ltr');
}
