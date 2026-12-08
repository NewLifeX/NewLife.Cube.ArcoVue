/**
 * Cron 表达式工具（SPA-34r）。
 *
 * 约定六段式：秒 分 时 日 月 周。
 * - 星期允许英文缩写（MON 等），提交前统一归一为数字，避免后端解析器不认；
 * - 段数不足视为不完整，编辑器只提示不阻断其余字段；
 * - 人话预览只覆盖通配、步进、区间、枚举与星期整词这几种常见写法。
 */
import { t } from '@/utils/i18n';

/** 六段名称，顺序与表达式一致 */
export const CRON_SEGMENTS = ['second', 'minute', 'hour', 'day', 'month', 'week'] as const;

/** 段名 */
export type CronSegment = (typeof CRON_SEGMENTS)[number];

/** 每段的取值范围提示 */
export const CRON_RANGES: Record<CronSegment, string> = {
  second: '0-59',
  minute: '0-59',
  hour: '0-23',
  day: '1-31',
  month: '1-12',
  // 后端把 7 也当周日（等价 0），提示里一并给出
  week: '0-7',
};

/** 星期英文缩写 → 数字（0=周日） */
const WEEK_MAP: Record<string, string> = {
  SUN: '0',
  MON: '1',
  TUE: '2',
  WED: '3',
  THU: '4',
  FRI: '5',
  SAT: '6',
};

/** 数字星期 → 词条键 */
const WEEK_LABEL_KEYS: Record<string, string> = {
  '0': 'cron.weekSun',
  '1': 'cron.weekMon',
  '2': 'cron.weekTue',
  '3': 'cron.weekWed',
  '4': 'cron.weekThu',
  '5': 'cron.weekFri',
  '6': 'cron.weekSat',
};

/**
 * 按空白切分表达式，忽略多余空白。
 *
 * @param expression Cron 表达式
 * @returns 段数组
 */
export function splitCron(expression?: string | null): string[] {
  return String(expression ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * 表达式是否为完整六段。
 *
 * @param expression Cron 表达式
 * @returns 恰好 6 段时为 true
 */
export function isCompleteCron(expression?: string | null): boolean {
  return splitCron(expression).length === 6;
}

/**
 * 把星期段的英文缩写归一为数字，其余 token 原样保留。
 *
 * 只处理第 6 段（下标 5）；缩写大小写不敏感，`MON-FRI` 这类区间也会逐词替换。
 *
 * @param expression Cron 表达式
 * @returns 星期已归一的表达式
 */
export function normalizeCronWeek(expression?: string | null): string {
  return splitCron(expression)
    .map((part, index) =>
      index === 5 ? part.replace(/[A-Za-z]+/g, (word) => WEEK_MAP[word.toUpperCase()] ?? word) : part,
    )
    .join(' ');
}

/**
 * 补齐/截断到六段，供分段输入框回显。
 *
 * @param expression Cron 表达式
 * @returns 固定 6 个元素的段数组，缺失补 `*`
 */
export function cronSegments(expression?: string | null): string[] {
  const parts = splitCron(expression);
  return CRON_SEGMENTS.map((_, index) => parts[index] ?? '*');
}

/**
 * 由六段拼回表达式。
 *
 * @param parts 段数组（不足补 `*`，空串补 `*`）
 * @returns 六段表达式
 */
export function joinCron(parts: string[]): string {
  return CRON_SEGMENTS.map((_, index) => {
    const value = String(parts[index] ?? '').trim();
    return value || '*';
  }).join(' ');
}

/** 星期段某个 token 的显示名 */
function weekName(value: string): string {
  const key = WEEK_LABEL_KEYS[value];
  return key ? t(key) : value;
}

/**
 * `?` / `??` 在后端解析器里表示不限。
 *
 * @param value 段值
 * @returns 使用占位符时为 true
 */
function isAnyMarker(value: string): boolean {
  return value === '?' || value === '??';
}

/**
 * 把单个段翻译成人话。
 *
 * @param segment 段名
 * @param value 段值
 * @returns 该段的人话描述
 */
export function describeCronSegment(segment: CronSegment, value: string): string {
  const unit = t(`cron.unit.${segment}`);

  if (segment === 'week' && isAnyMarker(value)) return t('cron.anyWeek');
  if (value === '*') return t('cron.everyUnit', unit);
  if (isAnyMarker(value)) return t('cron.anyUnit', unit);

  const step = /^\*\/(\d+)$/.exec(value);
  if (step) return t('cron.everyStep', step[1], unit);

  const range = /^(\S+)-(\S+)$/.exec(value);
  if (range) {
    const from = segment === 'week' ? weekName(range[1]) : range[1];
    const to = segment === 'week' ? weekName(range[2]) : range[2];
    return t('cron.rangeUnit', from, to, unit);
  }

  const list = value.split(',');
  if (list.length > 1) {
    const names = list.map((item) => (segment === 'week' ? weekName(item) : item));
    return t('cron.listUnit', names.join(' / '), unit);
  }

  // 星期用「周一」这样的整词，不再套「第 … 星期」的模板
  if (segment === 'week') return weekName(value);

  return t('cron.atUnit', value, unit);
}

/**
 * 六段各自的数值边界（与 CRON_RANGES 一致）。
 *
 * 星期段额外允许 `?`（不限）；日/月/周也允许 `?`——Quartz 风格里日与周互斥占位。
 * 星期段上界取 7：后端把 **数字 7 也视为周日**（等价 0），`5-7`、`1-7` 这类区间右端点合法。
 * 若按 0-6 校验就会把后端本可解析的表达式判成非法。
 */
const CRON_BOUNDS: Record<CronSegment, { min: number; max: number }> = {
  second: { min: 0, max: 59 },
  minute: { min: 0, max: 59 },
  hour: { min: 0, max: 23 },
  day: { min: 1, max: 31 },
  month: { min: 1, max: 12 },
  week: { min: 0, max: 7 },
};

/**
 * 单个段内数值是否越界（`*`、`?`、步进写法本身合法；区间/枚举逐项校验）。
 *
 * @param segment 段名
 * @param value 段值
 * @returns 越界时返回出错片段；合法返回 undefined
 */
function outOfRange(segment: CronSegment, value: string): string | undefined {
  const bounds = CRON_BOUNDS[segment];
  const text = value.trim();
  if (!text || text === '*' || isAnyMarker(text)) return undefined;
  // 纯步进（*/5）：步长只需为正
  if (/^\*\/\d+$/.test(text)) return Number(text.slice(2)) > 0 ? undefined : text;

  // 区间（1-5）与枚举（1,3,5-6）逐个数字校验
  for (const token of text.split(',')) {
    for (const part of token.split('-')) {
      const piece = part.trim();
      if (!piece) return token;
      const num = Number(piece);
      if (!Number.isInteger(num) || num < bounds.min || num > bounds.max) return token;
    }
  }
  return undefined;
}

/**
 * 校验 Cron 表达式（SPA-34r 提交前阻断）。
 *
 * 空值视为「未填写」，交由必填校验处理；非空时要求恰好 6 段且每段取值在合法范围内，
 * 避免秒=99、月=13 这类非法值直接提交，最后只得到泛化的「保存失败」。
 *
 * @param expression Cron 表达式
 * @returns 错误码：`segments` 段数不是 6 / `range` 有段越界；空值与合法表达式返回 undefined
 */
export function validateCron(expression?: string | null): { code: 'segments' | 'range'; detail: string } | undefined {
  const parts = splitCron(normalizeCronWeek(expression));
  // 空值交给必填校验，这里不重复报「段数不足」
  if (!parts.length) return undefined;
  if (parts.length !== 6) return { code: 'segments', detail: String(parts.length) };

  for (let index = 0; index < parts.length; index++) {
    const segment = CRON_SEGMENTS[index];
    const bad = outOfRange(segment, parts[index]);
    if (bad !== undefined) return { code: 'range', detail: t('cron.seg.' + segment) + ':' + bad };
  }
  return undefined;
}

/**
 * 整个表达式的「人话预览」。
 *
 * @param expression Cron 表达式
 * @returns 六段描述拼接；表达式不完整时返回空串
 */
export function describeCron(expression?: string | null): string {
  if (!isCompleteCron(expression)) return '';
  const parts = cronSegments(expression);
  return CRON_SEGMENTS.map((segment, index) => describeCronSegment(segment, parts[index])).join(t('cron.joiner'));
}
