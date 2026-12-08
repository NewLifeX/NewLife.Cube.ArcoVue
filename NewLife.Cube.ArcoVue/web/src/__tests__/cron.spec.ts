import { describe, expect, it } from 'vitest';
import {
  cronSegments,
  describeCron,
  describeCronSegment,
  isCompleteCron,
  joinCron,
  normalizeCronWeek,
  splitCron,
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
});
