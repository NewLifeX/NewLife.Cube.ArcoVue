import { describe, expect, it } from 'vitest';
import {
  draftPayload,
  formDraftScope,
  readDraft,
  removeDraft,
  removeSavedDraft,
  writeDraft,
} from '@/utils/formDraft';

function store(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    clear: () => map.clear(),
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    get length() {
      return map.size;
    },
  };
}

describe('表单草稿', () => {
  it('不同表单、对象、租户与模式互相隔离', () => {
    expect(formDraftScope({ namespace: 'a', collection: '/A/B', key: 1 })).not.toBe(
      formDraftScope({ namespace: 'a', collection: '/A/B', key: 1, mode: 'add' }),
    );
    expect(formDraftScope({ namespace: 'a', collection: '/A/B', key: 1 })).not.toBe(
      formDraftScope({ namespace: 'a', collection: '/A/B', key: 2 }),
    );
  });

  it('只读出可编辑字段并过滤对象值，损坏内容安全降级', () => {
    const s = store();
    const saved = writeDraft(s, 'x', {
      Name: '草稿',
      Accept: false,
      Tags: ['a'],
      Enabled: true,
      Staff: 2,
      Amount: 0,
      Extra: { x: 1 },
    });
    const draft = readDraft(s, 'x')!;
    expect(draft.revision).toBe(saved.revision);
    expect(
      draftPayload(draft, [
        { name: 'Name' },
        { name: 'Accept' },
        { name: 'Tags' },
        { name: 'Enabled' },
        { name: 'Staff', isReadOnly: true },
        { name: 'Extra' },
      ]),
    ).toEqual({ Name: '草稿', Accept: false, Tags: ['a'], Enabled: true });
    expect(draftPayload(draft, [{ name: 'Name', visibleWhen: () => false }])).toEqual({});
    s.setItem('cube-form-draft:broken', '{bad');
    expect(readDraft(s, 'broken')).toBeNull();
  });

  it('保存期间新写入的草稿不会被旧修订清理，确认放弃才删除', () => {
    const s = store();
    const first = writeDraft(s, 'x', { Name: '旧值' });
    const second = writeDraft(s, 'x', { Name: '新值' });
    expect(removeSavedDraft(s, 'x', first.revision)).toBe(false);
    expect(readDraft(s, 'x')?.values.Name).toBe('新值');
    expect(removeSavedDraft(s, 'x', second.revision)).toBe(true);
    expect(readDraft(s, 'x')).toBeNull();

    writeDraft(s, 'y', { Name: '放弃' });
    removeDraft(s, 'y');
    expect(readDraft(s, 'y')).toBeNull();
  });
});
