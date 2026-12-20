import { afterEach, describe, expect, it, vi } from 'vitest';
import { t } from '@/utils/i18n';

function stubLanguage(language: string) {
  const data = new Map<string, string>([['cube.arco.lang', language]]);
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
      clear: () => data.clear(),
    },
  });
}

describe('共享 11 语词表', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('非中英语言优先命中共享包的本地化译文', () => {
    stubLanguage('de-DE');
    expect(t('保存')).toBe('Speichern');
    stubLanguage('ja-JP');
    expect(t('搜索')).toBe('検索');
  });

  it('皮肤自有的英文源文仍可作为其它语言的兜底', () => {
    stubLanguage('fr-FR');
    expect(t('layout.tabs.closeOthers')).toBe('Close others');
  });
});
