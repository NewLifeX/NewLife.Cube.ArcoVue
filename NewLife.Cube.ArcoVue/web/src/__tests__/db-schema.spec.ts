import { describe, expect, it } from 'vitest';
import { columnFlag, normalizeDbList, normalizeDiffList, normalizeSchemaList, precisionText } from '@/utils/dbSchema';

describe('数据库管理归一化', () => {
  it('解包 ApiResponse 并兼容裸数组，缺失字段归一为空/零', () => {
    expect(normalizeDbList({ code: 0, data: [{ name: 'Cube', type: 3, typeName: 'SQLite', tables: '12', connStr: 'Data Source=***' }] })).toEqual([
      {
        name: 'Cube',
        type: '3',
        typeName: 'SQLite',
        version: '',
        driver: '',
        driverVersion: '',
        entities: 0,
        tables: 12,
        backups: 0,
        connStr: 'Data Source=***',
      },
    ]);
    expect(normalizeDbList(null)).toEqual([]);
    expect(normalizeDbList({ data: [{ name: 'Log', ConnStr: 'a' }] })[0].connStr).toBe('a');
  });

  it('表结构保留列类型、键标记和精度', () => {
    const rows = normalizeSchemaList([
      {
        name: 'User',
        tableName: 'User',
        displayName: '用户',
        count: '9',
        columns: [{ name: 'Id', type: 'Int32', identity: true, nullable: false, precision: 10, scale: 0 }],
      },
    ]);
    expect(rows[0].count).toBe(9);
    expect(rows[0].columns[0]).toMatchObject({ name: 'Id', type: 'Int32', identity: true, nullable: false });
    expect(columnFlag(rows[0].columns[0])).toBe('AI');
    expect(precisionText(rows[0].columns[0])).toBe('(10, 0)');
    expect(columnFlag({ primaryKey: true, identity: false, unique: false })).toBe('PK');
    expect(columnFlag({ primaryKey: false, identity: false, unique: true })).toBe('UQ');
    expect(columnFlag({ primaryKey: false, identity: false, unique: false })).toBe('');
  });

  it('模型差异保留缺失实体模型标记、额外列与 XML 片段', () => {
    expect(
      normalizeDiffList({ data: [{ name: 'Order', tableName: 'Order', extraColumns: ['Ex1'], xmlFragment: '<Table/>' }] })[0],
    ).toEqual({
      name: 'Order',
      tableName: 'Order',
      displayName: '',
      hasEntityModel: false,
      extraColumns: ['Ex1'],
      xmlFragment: '<Table/>',
    });
  });
});
