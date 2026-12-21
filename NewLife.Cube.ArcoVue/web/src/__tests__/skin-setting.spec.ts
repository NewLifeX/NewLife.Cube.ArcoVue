import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@/api', () => ({
  default: { client: { get } },
  api: { client: { get } },
}));

import { useAppStore } from '@/stores/app';
import { normalizeDefaultTheme } from '@/utils/theme';

const THEME_KEY = 'cube.arco.theme';

function installStorage(entries: Record<string, string> = {}) {
  const store = new Map(Object.entries(entries));
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear(),
  };
  vi.stubGlobal('window', { localStorage });
  return localStorage;
}

describe('ArcoVue 皮肤默认主题设置', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    get.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('归一化后端主题值，system 映射为 auto，非法值忽略', () => {
    expect(normalizeDefaultTheme('system')).toBe('auto');
    expect(normalizeDefaultTheme('DARK')).toBe('dark');
    expect(normalizeDefaultTheme(' light ')).toBe('light');
    expect(normalizeDefaultTheme('unknown')).toBeNull();
    expect(normalizeDefaultTheme(undefined)).toBeNull();
  });

  it('用户未选择主题时应用站点默认主题且不写入本地偏好', async () => {
    const storage = installStorage();
    get.mockResolvedValue({ data: { code: 0, data: { defaultTheme: 'dark' } } });
    const store = useAppStore();

    await store.fetchSkinSetting();

    expect(get).toHaveBeenCalledWith('/Admin/ArcoVue');
    expect(store.themeMode).toBe('dark');
    expect(store.darkMode).toBe(true);
    expect(storage.getItem(THEME_KEY)).toBeNull();
  });

  it('用户已手动选择主题时不被站点默认值覆盖', async () => {
    const storage = installStorage({ [THEME_KEY]: 'light' });
    get.mockResolvedValue({ data: { code: 0, data: { defaultTheme: 'dark' } } });
    const store = useAppStore();

    await store.fetchSkinSetting();

    expect(store.themeMode).toBe('light');
    expect(storage.getItem(THEME_KEY)).toBe('light');
  });

  it('兼容直接返回配置对象与 PascalCase 字段', async () => {
    installStorage();
    get.mockResolvedValue({ data: { DefaultTheme: 'light' } });
    const store = useAppStore();

    await store.fetchSkinSetting();

    expect(store.themeMode).toBe('light');
  });

  it('读取设置失败不抛出，保持原主题', async () => {
    installStorage({ [THEME_KEY]: 'dark' });
    get.mockRejectedValue(new Error('network'));
    const store = useAppStore();

    await expect(store.fetchSkinSetting()).resolves.toBeUndefined();
    expect(store.themeMode).toBe('dark');
  });
});
