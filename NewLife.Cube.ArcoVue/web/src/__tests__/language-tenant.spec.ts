import { afterEach, describe, expect, it, vi } from 'vitest';
import { languageHeaders, loadLanguage, saveLanguage } from '@/utils/language';
import { t } from '@/utils/i18n';
import { loadTenant, saveTenant, tenantHeaders } from '@/utils/tenant';

function installStorage() {
  const store = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear(),
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  };
  vi.stubGlobal('window', { localStorage });
  return localStorage;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('语言偏好', () => {
  it('保存后可读取并附加 Accept-Language', () => {
    installStorage();
    expect(loadLanguage()).toBe('');
    expect(languageHeaders()).toEqual({});
    saveLanguage('en-US');
    expect(loadLanguage()).toBe('en-US');
    expect(languageHeaders()).toEqual({ 'Accept-Language': 'en-US' });
  });

  it('空值清除偏好', () => {
    installStorage();
    saveLanguage('zh-CN');
    saveLanguage('');
    expect(loadLanguage()).toBe('');
  });

  it('无 localStorage 时安全降级', () => {
    expect(loadLanguage()).toBe('');
    expect(() => saveLanguage('en-US')).not.toThrow();
  });
});

describe('皮肤词表', () => {
  it('以中文源文为键，按当前语言回退到英文并替换占位符', () => {
    installStorage();
    saveLanguage('zh-CN');
    expect(t('保存')).toBe('保存');
    saveLanguage('en-US');
    expect(t('保存')).toBe('Save');
    expect(t('支持 {0}，最大 {1}MB', 'Images', 5)).toBe('Supports Images, up to 5MB');
  });

  it('语义键与中文源文键共存', () => {
    installStorage();
    saveLanguage('en-US');
    expect(t('common.ok')).toBe('OK');
    expect(t('list.import.result', 2, 1)).toBe('Import done: 2 succeeded, 1 failed');
  });
});

describe('多租户标识', () => {
  it('保存后附加 X-Tenant 请求头', () => {
    installStorage();
    expect(loadTenant()).toBe('');
    expect(tenantHeaders()).toEqual({});
    saveTenant('acme');
    expect(loadTenant()).toBe('acme');
    expect(tenantHeaders()).toEqual({ 'X-Tenant': 'acme' });
  });

  it('清空租户后不再附加请求头', () => {
    installStorage();
    saveTenant('acme');
    saveTenant('');
    expect(tenantHeaders()).toEqual({});
  });
});
