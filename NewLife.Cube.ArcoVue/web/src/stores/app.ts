import { defineStore } from 'pinia';
import type { SiteConfig } from '@newlifex/cube';
import cubeApi from '@/api';
import {
  applyDarkMode,
  applyLayoutMode,
  loadDarkMode,
  loadLayoutMode,
  loadThemeMode,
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
    setThemeMode(mode: ThemeMode) {
      this.themeMode = mode;
      saveThemeMode(mode);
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
  },
});
