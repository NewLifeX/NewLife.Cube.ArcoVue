import { describe, expect, it } from 'vitest';
import { hasMapSeries, normalizeMapOption, shouldPlaceholderChart, toProvinceShortName } from '@/utils/chinaMap';

describe('中国地图省名归一（SPA-30r）', () => {
  it('全称归一为 GeoJSON 简称，简称保持不变', () => {
    expect(toProvinceShortName('广东省')).toBe('广东');
    expect(toProvinceShortName('内蒙古自治区')).toBe('内蒙古');
    expect(toProvinceShortName('广西壮族自治区')).toBe('广西');
    expect(toProvinceShortName('香港特别行政区')).toBe('香港');
    expect(toProvinceShortName('广东')).toBe('广东');
    expect(toProvinceShortName(' 北京市 ')).toBe('北京');
  });

  it('无法识别的名称去掉行政区划后缀后返回，空值返回空串', () => {
    expect(toProvinceShortName('南海诸岛')).toBe('南海诸岛');
    expect(toProvinceShortName('')).toBe('');
  });

  it('识别 map 系列并只归一地图数据，其它系列原样保留', () => {
    const option = {
      visualMap: { min: 0, max: 10 },
      series: [
        { type: 'bar', data: [{ name: '广东省', value: 3 }] },
        { type: 'map', map: 'china', data: [{ name: '广东省', value: 5 }, { name: '内蒙古自治区', value: 2 }] },
      ],
    };
    expect(hasMapSeries(option)).toBe(true);
    const next = normalizeMapOption(option) as typeof option;
    // 柱状图数据不被改名
    expect((next.series[0].data as Array<Record<string, unknown>>)[0].name).toBe('广东省');
    // 地图数据归一为简称
    expect((next.series[1].data as Array<Record<string, unknown>>).map((item) => item.name)).toEqual(['广东', '内蒙古']);
    // visualMap 等其余配置保留
    expect(next.visualMap).toEqual({ min: 0, max: 10 });
    // 入参不被修改
    expect((option.series[1].data as Array<Record<string, unknown>>)[0].name).toBe('广东省');
  });

  it('非地图 option 原样返回', () => {
    const option = { series: [{ type: 'line', data: [1, 2] }] };
    expect(hasMapSeries(option)).toBe(false);
    expect(normalizeMapOption(option)).toBe(option);
    expect(hasMapSeries(null)).toBe(false);
  });

  it('底图加载失败时地图图表显示占位，其它图表不受影响', () => {
    const mapOption = { series: [{ type: 'map', map: 'china', data: [] }] };
    const barOption = { series: [{ type: 'bar', data: [1] }] };

    // 加载失败（错误信息非空）：地图图表改渲染占位，而不是对着未注册地图画白
    expect(shouldPlaceholderChart(mapOption, 'Failed to fetch GeoJSON')).toBe(true);
    // 同一个失败不会波及非地图图表
    expect(shouldPlaceholderChart(barOption, 'Failed to fetch GeoJSON')).toBe(false);
    // 无错误时正常渲染
    expect(shouldPlaceholderChart(mapOption, '')).toBe(false);
    expect(shouldPlaceholderChart(mapOption, '   ')).toBe(false);
    expect(shouldPlaceholderChart(null, 'err')).toBe(false);
  });
});
