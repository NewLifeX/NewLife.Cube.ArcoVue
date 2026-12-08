/**
 * 审计类页面的排版规则（SPA-66r）。
 *
 * 「面向特定数据的页面不做千篇一律的增删改查」：日志按审计场景组织，
 * 结论（成功/失败）与详情（备注/错误信息）应当最醒目、宽度最充分。
 *
 * 本模块只做「判定 + 列调整」的纯逻辑，页面模板据此渲染结论列与详情面板。
 */

/** 日志/审计类页面的路径判定（大小写不敏感，允许带 Area 前缀） */
const AUDIT_PATH_PATTERN = /\/(log|logs|actionlog|operationlog|loginlog|oauthattempt)\b/i;

/** 结论类字段名（命中即视为「成功/失败」列） */
const OUTCOME_FIELD_PATTERN = /^(success|succeed|result|status|ok|error|fail|passed)$/i;

/** 详情类字段名（命中即视为「详细信息」列）。与结论列的 error/fail 区分：这里只认明确的详情字段 */
const DETAIL_FIELD_PATTERN = /^(remark|remarks|detail|details|message|errormessage|errorinfo|stack|stacktrace|description|body|content)$/i;

/** 时间类字段名 */
const TIME_FIELD_PATTERN = /^(time|createtime|logtime|datetime|occurtime|starttime)$/i;

/** 审计页面的最小详情列宽（px） */
export const AUDIT_DETAIL_MIN_WIDTH = 320;

/** 审计页面的最大详情列宽（px）：只用于说明「详情可以很宽」，排版时以最小宽度兜底 */
export const AUDIT_DETAIL_MAX_WIDTH = 640;

/**
 * 是否审计类页面。
 *
 * @param path 页面路径（如 /Admin/Log）
 * @returns 命中日志类实体时为 true
 */
export function isAuditPath(path: string): boolean {
  return AUDIT_PATH_PATTERN.test(String(path ?? ''));
}

/** 取字段名（优先 name，其次 dataIndex） */
function fieldNameOf(field: { name?: string; dataIndex?: string }): string {
  return String(field?.name ?? field?.dataIndex ?? '').trim();
}

/**
 * 字段是否为结论列（成功 / 失败 / 结果）。
 *
 * @param field 列表字段
 * @returns 命中时为 true
 */
export function isOutcomeField(field: { name?: string; dataIndex?: string }): boolean {
  return OUTCOME_FIELD_PATTERN.test(fieldNameOf(field));
}

/**
 * 字段是否为详情列（备注 / 错误信息 / 堆栈）。
 *
 * @param field 列表字段
 * @returns 命中时为 true
 */
export function isDetailField(field: { name?: string; dataIndex?: string }): boolean {
  return DETAIL_FIELD_PATTERN.test(fieldNameOf(field));
}

/**
 * 字段是否为时间列。
 *
 * @param field 列表字段
 * @returns 命中时为 true
 */
export function isTimeField(field: { name?: string; dataIndex?: string }): boolean {
  return TIME_FIELD_PATTERN.test(fieldNameOf(field));
}

/** 结论列的定宽：够放一个标签，不浪费版面 */
const OUTCOME_WIDTH = 110;
/** 时间列的定宽 */
const TIME_WIDTH = 180;

/**
 * 审计页面的列顺序：时间 → 结论 → 其余（详情列沉底，给足宽度）。
 *
 * @param fields 列表字段
 * @returns 重排后的字段数组（不修改入参）
 */
export function orderAuditFields<T extends { name?: string; dataIndex?: string }>(fields: T[]): T[] {
  const time: T[] = [];
  const outcome: T[] = [];
  const detail: T[] = [];
  const rest: T[] = [];
  for (const field of fields ?? []) {
    if (isTimeField(field)) time.push(field);
    else if (isOutcomeField(field)) outcome.push(field);
    else if (isDetailField(field)) detail.push(field);
    else rest.push(field);
  }
  return [...time, ...outcome, ...rest, ...detail];
}

/** 可调整的 Arco 列（审计页面只关心这几项） */
export interface AuditColumnLike {
  dataIndex?: string;
  width?: number;
  minWidth?: number;
  ellipsis?: boolean;
  tooltip?: boolean | Record<string, unknown>;
  align?: string;
  className?: string;
}

/**
 * 按审计用途调整列。
 *
 * 后端日志页已经为各列声明了 `minWidth` / `columnMaxWidth` 区间（详情列 320~640、操作列 120~220、
 * 时间列 90~160），这些声明优先，只补审计需要的语义（结论列居中加色标、时间列靠前定宽）；
 * 后端没声明区间的列才按审计口径补齐。
 *
 * @param columns 列定义
 * @returns 调整后的新列数组（不修改入参）
 */
export function decorateAuditColumns<T extends AuditColumnLike>(columns: T[]): T[] {
  return (columns ?? []).map((column) => {
    const name = fieldNameOf(column);
    if (!name || name === 'operations') return column;

    /** 后端已声明宽度区间（自适应列）时保持不动 */
    const declaredRange = typeof column.minWidth === 'number' && column.minWidth > 0;
    /** 去掉定宽，改由最小宽度 + 内容撑开 */
    const adaptive = (column as AuditColumnLike).width !== undefined ? { ...column, width: undefined } : column;

    if (isOutcomeField(column)) {
      return {
        ...column,
        width: OUTCOME_WIDTH,
        minWidth: undefined,
        align: 'center',
        className: [column.className, 'cell-audit-outcome'].filter(Boolean).join(' '),
      } as T;
    }
    if (isDetailField(column)) {
      // 声明了区间就沿用后端的区间；否则取消定宽并按审计口径给足最小宽度
      if (declaredRange) return { ...column, width: undefined, ellipsis: true, tooltip: true } as T;
      return {
          ...adaptive,
          minWidth: AUDIT_DETAIL_MIN_WIDTH,
        ellipsis: true,
        tooltip: true,
      } as T;
    }
    if (isTimeField(column)) {
      if (declaredRange) return { ...column, width: undefined, ellipsis: true, tooltip: true } as T;
      return { ...column, width: (column as AuditColumnLike).width ?? TIME_WIDTH, minWidth: undefined } as T;
    }
    return column;
  });
}
