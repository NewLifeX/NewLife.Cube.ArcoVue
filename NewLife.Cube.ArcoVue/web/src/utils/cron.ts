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
  week: '0-6',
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
