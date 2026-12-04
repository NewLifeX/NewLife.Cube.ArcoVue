import { describe, expect, it, beforeEach } from 'vitest';
import { extensionOf, fileSizeMb, validateUpload } from '@/utils/upload';
import { sanitizeHtml } from '@/utils/xss';
import { clearRenderers, getFieldRenderer, getPageRenderer, getToolbarRenderer, registerFieldRenderer, registerPageRenderer, registerToolbarRenderer } from '@/utils/renderers';
import { normalizeLangCode, t } from '@/utils/i18n';

describe('上传限制（J-04）', () => {
  it('扩展名与大小校验', () => {
    expect(extensionOf('a.b.PNG')).toBe('png');
    expect(fileSizeMb(5 * 1024 * 1024)).toBe('5.00');
    expect(validateUpload({ name: 'photo.png', size: 1024 }, { image: true })).toBe('');
    expect(validateUpload({ name: 'photo.exe', size: 1024 }, { image: true })).toContain('exe');
    expect(validateUpload({ name: 'photo.png', size: 6 * 1024 * 1024 }, { image: true })).toContain('5');
    expect(validateUpload({ name: 'data.csv', size: 1024 })).toBe('');
  });
});

describe('HTML 清理（J-04）', () => {
  it('移除脚本、事件属性与 javascript 链接', () => {
    const clean = sanitizeHtml('<p onclick="alert(1)">hi</p><script>alert(2)</script><a href="javascript:alert(3)">x</a>');
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('hi');
  });
});

describe('自定义渲染器注册表（C-13）', () => {
  beforeEach(() => clearRenderers());

  it('注册后可按名取回，清空后失效', () => {
    const field = () => null;
    const toolbar = () => undefined;
    const page = { template: '<div />' };
    registerFieldRenderer('demo', field);
    registerToolbarRenderer('batch', toolbar);
    registerPageRenderer('custom', page);
    expect(getFieldRenderer('demo')).toBe(field);
    expect(getToolbarRenderer('batch')).toBe(toolbar);
    expect(getPageRenderer('custom')).toBe(page);
    clearRenderers();
    expect(getFieldRenderer('demo')).toBeUndefined();
    expect(getPageRenderer('custom')).toBeUndefined();
  });
});

describe('语言代码归一', () => {
  it('常见语言别名归一', () => {
    expect(normalizeLangCode('zh-Hans')).toBe('zh-CN');
    expect(normalizeLangCode('zh-Hant-TW')).toBe('zh-TW');
    expect(normalizeLangCode('en')).toBe('en-US');
    expect(normalizeLangCode('ja-JP')).toBe('ja-JP');
  });

  it('词条占位符替换，缺失键回退键名', () => {
    expect(t('auth.rateLimited', 30)).toContain('30');
    expect(t('not.exist.key')).toBe('not.exist.key');
    expect(t('layout.home')).not.toBe('layout.home');
  });
});
