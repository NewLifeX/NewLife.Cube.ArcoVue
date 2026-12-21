import { defineStore } from 'pinia';
import type { SiteConfig } from '@newlifex/cube';
import cubeApi from '@/api';
import {
  applyDarkMode,
  applyLayoutMode,
  hasThemeModePreference,
  loadDarkMode,
  loadLayoutMode,
  loadThemeMode,
  normalizeDefaultTheme,
  saveLayoutMode,
  saveThemeMode,
  systemPrefersDark,
  type LayoutMode,
  type ThemeMode,
} from '@/utils/theme';
import { applySiteDefaultLanguage } from '@/utils/language';

export const useAppStore = defineStore('app', {
  state: () => ({
    collapsed: false,
    darkMode: loadDarkMode(),
    themeMode: loadThemeMode(),
    layoutMode: loadLayoutMode(),
    skinSettingLoaded: false,
    siteConfig: null as SiteConfig | null,
  }),
  actions: {
    toggleCollapsed() {
      this.collapsed = !this.collapsed;
    },
    setCollapsed(value: boolean) {
      this.collapsed = value;
    },
    toggleDarkMode() {
      this.setThemeMode(this.darkMode ? 'light' : 'dark');
    },
    /** 设置主题模式并立即应用（浅色/深色/跟随系统） */
    setThemeMode(mode: ThemeMode, persist = true) {
      this.themeMode = mode;
      if (persist) saveThemeMode(mode);
      const dark = mode === 'dark' || (mode === 'auto' && systemPrefersDark());
      this.darkMode = dark;
      applyDarkMode(dark);
    },
    /** 设置导航布局 */
    setLayoutMode(mode: LayoutMode) {
      this.layoutMode = mode;
      saveLayoutMode(mode);
      applyLayoutMode(mode);
    },
    /** 系统主题变化时同步“跟随系统”模式 */
    syncSystemTheme() {
      if (this.themeMode !== 'auto') return;
      const dark = systemPrefersDark();
      this.darkMode = dark;
      applyDarkMode(dark);
    },
    async fetchSiteConfig() {
      const res = await cubeApi.site.getSite();
      if (res.data) {
        this.siteConfig = res.data;
        applySiteDefaultLanguage(res.data.language?.default || res.data.language?.current);
      }
    },
    /** 读取皮肤专属设置，仅当用户尚未手动选择主题时应用站点默认明暗主题 */
    async fetchSkinSetting() {
      if (this.skinSettingLoaded) return;
      this.skinSettingLoaded = true;
      try {
        const res = await cubeApi.client.get('/Admin/ArcoVue');
        const body = res?.data as Record<string, unknown> | undefined;
        const inner = (body?.data ?? body ?? {}) as Record<string, unknown>;
        const mode = normalizeDefaultTheme(inner.defaultTheme ?? inner.DefaultTheme);
        if (mode && !hasThemeModePreference()) this.setThemeMode(mode, false);
      } catch {
        /* 皮肤设置读取失败沿用浏览器主题偏好，不阻塞页面 */
      }
    },
  },
});
