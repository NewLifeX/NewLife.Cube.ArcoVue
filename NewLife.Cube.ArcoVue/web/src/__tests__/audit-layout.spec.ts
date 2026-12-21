import { describe, expect, it } from 'vitest';
import {
  AUDIT_DETAIL_MIN_WIDTH,
  decorateAuditColumns,
  isAuditPath,
  isDetailField,
  isOutcomeField,
  orderAuditFields,
  type AuditColumnLike,
} from '@/utils/auditLayout';

describe('审计页面排版（SPA-66r）', () => {
  it('日志类路径识别为审计页面，普通实体不算', () => {
    expect(isAuditPath('/Admin/Log')).toBe(true);
    expect(isAuditPath('/Admin/LoginLog')).toBe(true);
    expect(isAuditPath('/admin/actionlog')).toBe(true);
    expect(isAuditPath('/Admin/User')).toBe(false);
  });

  it('结论列与详情列识别（大小写不敏感）', () => {
    expect(isOutcomeField({ name: 'Success' })).toBe(true);
    expect(isOutcomeField({ dataIndex: 'result' })).toBe(true);
    expect(isDetailField({ name: 'Remark' })).toBe(true);
    expect(isDetailField({ name: 'ErrorMessage' })).toBe(true);
    expect(isOutcomeField({ name: 'Error' })).toBe(true);
    expect(isOutcomeField({ name: 'UserName' })).toBe(false);
  });

  it('列顺序：遵循后端 meta.list 下发的字段顺序', () => {
    const fields = [
      { name: 'Remark' },
      { name: 'UserName' },
      { name: 'Success' },
      { name: 'CreateTime' },
    ];
    expect(orderAuditFields(fields).map((field) => field.name)).toEqual(['Remark', 'UserName', 'Success', 'CreateTime']);
  });

  it('结论列定宽居中加色标，详情列给足宽度且悬浮看全文', () => {
    const columns: AuditColumnLike[] = decorateAuditColumns([
      { dataIndex: 'Success', width: 200 },
      { dataIndex: 'Remark', width: 120 },
      { dataIndex: 'CreateTime' },
      { dataIndex: 'operations' },
    ]);
    expect(columns[0].width).toBe(110);
    expect(columns[0].align).toBe('center');
    expect(columns[0].className).toContain('cell-audit-outcome');
    // 未声明区间的详情列：取消定宽，按审计口径给足最小宽度
    expect(columns[1].width).toBeUndefined();
    expect(columns[1].minWidth).toBe(AUDIT_DETAIL_MIN_WIDTH);
    expect(columns[1].tooltip).toBe(true);
    // 只固定时间列宽度
    expect(columns[2].width).toBe(180);
    // 操作列不参与调整
    expect(columns[3]).toEqual({ dataIndex: 'operations' });
  });

  it('后端已声明宽度区间时沿用后端区间，只补审计语义', () => {
    // 对齐 LogController：Remark 320~640、CreateTime 90~160
    const columns: AuditColumnLike[] = decorateAuditColumns([
      { dataIndex: 'Success', className: 'cell-success' },
      { dataIndex: 'Remark', width: undefined, minWidth: 320 },
      { dataIndex: 'CreateTime', width: undefined, minWidth: 90 },
    ]);
    expect(columns[1].minWidth).toBe(320);
    expect(columns[1].width).toBeUndefined();
    expect(columns[1].tooltip).toBe(true);
    expect(columns[2].minWidth).toBe(90);
    expect(columns[2].width).toBeUndefined();
    expect(columns[0].className).toBe('cell-success cell-audit-outcome');
  });
});
