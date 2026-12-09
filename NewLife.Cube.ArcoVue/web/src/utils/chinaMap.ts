/**
 * 中国地图（SPA-30r）。
 *
 * 省份名归一与地图 option 组装已上收到 `@newlifex/cube`，各皮肤同一份口径；
 * 本文件只保留 ArcoVue 宿主相关部分：GeoJSON 随包发布（`src/assets/geo/china.json`，MIT）
 * 并按需动态导入，**不引用任何在线地图服务**。
 */
import { isMapSeries } from '@newlifex/cube';

export {
  CHINA_MAP_NAME,
  PROVINCE_FULL_NAMES,
  toProvinceShortName,
  normalizeProvinceName,
  isMapSeries,
  normalizeMapOption,
} from '@newlifex/cube';

/** 全国边界加载结果（同一会话只拉一次） */
let chinaGeoCache: Promise<unknown> | null = null;

/**
 * ECharts option 是否含地图系列。
 *
 * @param option ECharts option
 * @returns 存在 `series.type=map` 时为 true
 */
export function hasMapSeries(option: unknown): boolean {
  if (!option || typeof option !== 'object') return false;
  const series = (option as Record<string, unknown>).series;
  return Array.isArray(series) && series.some((one) => isMapSeries(one));
}

/**
 * 地图图表是否应显示占位而非画布。
 *
 * 底图（`chartMapError` 非空）加载失败后，对着未注册的 `china` 地图 init ECharts 只会得到空白画布，
 * 因此含 map 系列的图表一律改渲染占位说明；非地图图表不受影响。
 *
 * @param option 该图表的 ECharts option
 * @param mapError 底图加载错误信息（空串表示无错误）
 * @returns 需要显示占位时为 true
 */
export function shouldPlaceholderChart(option: unknown, mapError: string): boolean {
  return !!String(mapError ?? '').trim() && hasMapSeries(option);
}

/**
 * 加载全国边界 GeoJSON（随包发布，离线）。
 *
 * @returns 全国 GeoJSON；加载失败时抛出错误，由调用方降级为提示文案
 */
export function loadChinaGeoJson(): Promise<unknown> {
  chinaGeoCache ??= import('@/assets/geo/china.json').then((mod) => {
    const payload = mod as unknown as { default?: unknown };
    return payload.default ?? mod;
  });
  return chinaGeoCache;
}
