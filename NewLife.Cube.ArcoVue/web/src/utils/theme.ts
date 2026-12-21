/**
 * 主题（明/暗/跟随系统）与导航布局持久化与页面应用。
 *
 * 设计稿约定双开关：`html[data-theme=dark]` 驱动自绘结构，`body[arco-theme=dark]`
 * 驱动 Arco 组件；这里一次写入两处，避免"卡片黑了、组件还是白的"。
 */
const STORAGE_KEY = 'cube.arco.theme';
const LAYOUT_KEY = 'cube.arco.layout';

/** 主题模式 */
export type ThemeMode = 'light' | 'dark' | 'auto';
/** 导航布局：侧边 / 顶部 / 混合 */
export type LayoutMode = 'side' | 'top' | 'mix';

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** 系统是否偏好深色 */
export function systemPrefersDark(): boolean {
  try {
    return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

/** 读取主题模式；未设置时按系统偏好返回 light/dark */
export function loadThemeMode(): ThemeMode {
  const store = storage();
  if (store) {
    const saved = store.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light' || saved === 'auto') return saved;
  }
  return systemPrefersDark() ? 'dark' : 'light';
}

/** 是否已有用户主动选择的主题（未选择时允许应用站点默认值） */
export function hasThemeModePreference(): boolean {
  const store = storage();
  if (!store) return false;
  const saved = store.getItem(STORAGE_KEY);
  return saved === 'dark' || saved === 'light' || saved === 'auto';
}

/** 将皮肤设置的 DefaultTheme 归一为界面主题模式；system 映射为 auto */
export function normalizeDefaultTheme(value: unknown): ThemeMode | null {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (text === 'auto' || text === 'system') return 'auto';
  if (text === 'light' || text === 'dark') return text;
  return null;
}

/** 保存主题模式 */
export function saveThemeMode(mode: ThemeMode): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, mode);
  } catch {
    /* ignore */
  }
}

/** 读取主题偏好（兼容旧接口）；缺省跟随系统 */
export function loadDarkMode(): boolean {
  const mode = loadThemeMode();
  return mode === 'dark' || (mode === 'auto' && systemPrefersDark());
}

/** 保存主题偏好（兼容旧接口） */
export function saveDarkMode(dark: boolean): void {
  saveThemeMode(dark ? 'dark' : 'light');
}

/**
 * 应用主题到 body 与 html（Arco 深色主题约定 arco-theme=dark）。
 *
 * @param dark 是否深色
 * @param target 目标元素，默认 document.body
 */
export function applyDarkMode(dark: boolean, target?: HTMLElement | null): void {
  const el = target ?? (typeof document !== 'undefined' ? document.body : null);
  if (!el) return;
  if (dark) el.setAttribute('arco-theme', 'dark');
  else el.removeAttribute('arco-theme');
  const html = typeof document !== 'undefined' ? document.documentElement : null;
  if (html) html.setAttribute('data-theme', dark ? 'dark' : 'light');
}

/** 读取布局模式 */
export function loadLayoutMode(): LayoutMode {
  const store = storage();
  if (store) {
    const saved = store.getItem(LAYOUT_KEY);
    if (saved === 'side' || saved === 'top' || saved === 'mix') return saved;
  }
  return 'side';
}

/** 保存布局模式 */
export function saveLayoutMode(mode: LayoutMode): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(LAYOUT_KEY, mode);
  } catch {
    /* ignore */
  }
}

/** 应用布局模式到 html（供样式选择器使用） */
export function applyLayoutMode(mode: LayoutMode): void {
  const html = typeof document !== 'undefined' ? document.documentElement : null;
  if (html) html.setAttribute('data-layout', mode);
}
