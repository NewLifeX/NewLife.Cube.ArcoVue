import { describe, expect, it } from 'vitest';
import { buildPagePresetSnippet } from '@/utils/pagePreset';

describe('页面呈现配置骨架', () => {
  it('生成列表、表单、搜索与工具栏四块扩展入口', () => {
    const text = buildPagePresetSnippet('/Admin/User');
    expect(text).toContain("registerPagePreset('/Admin/User', {");
    expect(text).toContain('list: { order: [] }');
    expect(text).toContain('form: { columns: 2 }');
    expect(text).toContain('search: { remove: [] }');
    expect(text).toContain('toolbar: { remove: [] }');
  });

  it('移除单引号，空路径使用根路径', () => {
    expect(buildPagePresetSnippet("Admin/O'Neil")).not.toContain("'Neil'");
    expect(buildPagePresetSnippet('')).toContain("registerPagePreset('/'");
  });
});
