import { describe, expect, it } from 'vitest';
import {
  cronSegments,
  describeCron,
  describeCronSegment,
  isCompleteCron,
  joinCron,
  normalizeCronWeek,
  splitCron,
  validateCron,
} from '@/utils/cron';

describe('Cron 表达式（SPA-34r）', () => {
  it('段数不足判定为不完整，补齐为六段', () => {
    expect(isCompleteCron('0 0 9 * * *')).toBe(true);
    expect(isCompleteCron('0 0 9 * *')).toBe(false);
    expect(isCompleteCron('')).toBe(false);
    expect(cronSegments('0 0 9')).toEqual(['0', '0', '9', '*', '*', '*']);
    expect(splitCron('  0   0 9 * * *  ')).toEqual(['0', '0', '9', '*', '*', '*']);
  });

  it('星期英文缩写归一为数字，只影响第 6 段', () => {
    expect(normalizeCronWeek('0 0 9 ? * MON-FRI')).toBe('0 0 9 ? * 1-5');
    expect(normalizeCronWeek('0 0 9 ? * mon,sun')).toBe('0 0 9 ? * 1,0');
    // 时间段的字母不参与替换
    expect(normalizeCronWeek('0 0 9 * * SUN')).toBe('0 0 9 * * 0');
  });

  it('joinCron 兜底补 *，空段不产生空位', () => {
    expect(joinCron(['0', '', '9', ' ', '*', '*'])).toBe('0 * 9 * * *');
  });

  it('人话预览覆盖通配 / 步进 / 区间 / 枚举，星期用整词', () => {
    expect(describeCronSegment('minute', '*')).toContain('每');
    expect(describeCronSegment('minute', '*/5')).toContain('5');
    expect(describeCronSegment('week', '*')).toContain('每');
    expect(describeCronSegment('week', '?')).toBe('星期不限');
    // 星期区间用「周一 / 周五」这样的整词，不出现裸数字
    const range = describeCronSegment('week', '1-5');
    expect(range).toContain('周一');
    expect(range).toContain('周五');
    expect(describeCronSegment('week', '1,3')).toContain('周一');

    const whole = describeCron('0 0 9 ? * 1-5');
    expect(whole.length).toBeGreaterThan(0);
    expect(whole).toContain('周一');
    // 不完整表达式不产出预览
    expect(describeCron('0 0 9')).toBe('');
  });

  it('归一不产出倒序区间：数字 7（周日）不参与替换', () => {
    // 后端用 7 表示周日，`a-7` 若把 7 改成 0 会得到 `a-0` 这种倒序区间，必须原样保留
    const cases = ['0 0 9 ? * 5-7', '0 0 9 ? * 1-7', '0 0 9 ? * 7', '0 0 9 ? * MON-FRI', '0 0 9 ? * 1,7'];
    for (const input of cases) {
      const output = normalizeCronWeek(input);
      // 数字写法完全不动
      if (!/[A-Za-z]/.test(input.replace(/^0 0 9 \? \* /, ''))) {
        expect(output).toBe(input);
      }
      // 任何区间都不能是 a-b 且 a > b
      const week = output.split(' ')[5];
      for (const token of week.split(',')) {
        const match = /^(\d+)-(\d+)$/.exec(token);
        if (match) expect(Number(match[1])).toBeLessThanOrEqual(Number(match[2]));
      }
      // 归一早于校验，二者结果必须一致（不把合法表达式判成非法）
      expect(validateCron(input)).toBeUndefined();
    }
    // 字母区间照常归一为数字区间，且仍是正序
    expect(normalizeCronWeek('0 0 9 ? * MON-FRI')).toBe('0 0 9 ? * 1-5');
    expect(validateCron('0 0 9 ? * 5-7')).toBeUndefined();
  });

  it('提交前校验：段数不足会被拒绝', () => {
    expect(validateCron('0 0 9 * *')).toEqual({ code: 'segments', detail: '5' });
    // `?` 占位也算一段
    expect(validateCron('0 0 9 ? * MON')).toBeUndefined();
  });

  it('提交前校验：取值越界会被拒绝（秒 99 / 月 13）', () => {
    const badSecond = validateCron('99 0 9 * * *');
    expect(badSecond?.code).toBe('range');
    expect(badSecond?.detail).toContain('秒');
    expect(badSecond?.detail).toContain('99');

    const badMonth = validateCron('0 0 9 * 13 *');
    expect(badMonth?.code).toBe('range');
    expect(badMonth?.detail).toContain('13');

    // 星期超过 7（后端 0-7，7 等价 0）
    expect(validateCron('0 0 9 ? * 9')?.code).toBe('range');
    // 小时 24
    expect(validateCron('0 0 24 * * *')?.code).toBe('range');
  });

  it('提交前校验：合法写法全部放行，空值交给必填', () => {
    expect(validateCron('* * * * * *')).toBeUndefined();
    expect(validateCron('0 */5 * * * *')).toBeUndefined();
    expect(validateCron('0 0 9 ? * 1-5')).toBeUndefined();
    expect(validateCron('0 0 9 ? * MON-FRI')).toBeUndefined();
    // 秒 分 时 日 月 周：第 2 段用枚举、日/月用区间
    expect(validateCron('0 0,12 9 1-31 1-12 *')).toBeUndefined();
    // 数字 7 = 周日，区间右端点为 7 合法
    expect(validateCron('0 0 9 ? * 5-7')).toBeUndefined();
    expect(validateCron('0 0 9 ? * 1,7')).toBeUndefined();
    // 空值不在这里报错
    expect(validateCron('')).toBeUndefined();
    expect(validateCron(null)).toBeUndefined();
    expect(validateCron('   ')).toBeUndefined();
  });
});
