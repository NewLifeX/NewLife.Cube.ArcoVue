/**
 * 中国地图（SPA-30r）。
 *
 * 地区库的省名是「广东省」「内蒙古自治区」这类全称，地图 GeoJSON 用「广东」「内蒙古」简称，
 * 两者对不上时地图不会有任何区域被着色，因此这里做一次归一化。
 *
 * GeoJSON 随前端包发布（`src/assets/geo/china.json`，MIT，见同目录 LICENSE.md），
 * 运行时按需动态导入，**不引用任何在线地图服务**。
 */

/** 省全称 → 简称（GeoJSON 使用简称） */
const PROVINCE_SHORT: Record<string, string> = {
  北京市: '北京',
  天津市: '天津',
  上海市: '上海',
  重庆市: '重庆',
  河北省: '河北',
  山西省: '山西',
  辽宁省: '辽宁',
  吉林省: '吉林',
  黑龙江省: '黑龙江',
  江苏省: '江苏',
  浙江省: '浙江',
  安徽省: '安徽',
  福建省: '福建',
  江西省: '江西',
  山东省: '山东',
  河南省: '河南',
  湖北省: '湖北',
  湖南省: '湖南',
  广东省: '广东',
  海南省: '海南',
  四川省: '四川',
  贵州省: '贵州',
  云南省: '云南',
  陕西省: '陕西',
  甘肃省: '甘肃',
  青海省: '青海',
  台湾省: '台湾',
  内蒙古自治区: '内蒙古',
  广西壮族自治区: '广西',
  西藏自治区: '西藏',
  宁夏回族自治区: '宁夏',
  新疆维吾尔自治区: '新疆',
  香港特别行政区: '香港',
  澳门特别行政区: '澳门',
};

/** 行政区划后缀：去掉后得到简称 */
const PROVINCE_SUFFIX = /(特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区|省|市)$/u;

/** 简称集合，用于校验归一结果 */
const SHORT_NAMES = new Set(Object.values(PROVINCE_SHORT));

/** 地图注册名。与 ECharts map 类型、散点 coordinateSystem 共用 */
export const CHINA_MAP_NAME = 'china';

/**
 * 把地区名归一成地图 GeoJSON 使用的省简称。
 *
 * @param name 地区名（全称、简称均可）
 * @returns 省简称；无法识别时返回去后缀后的原文
 */
export function toProvinceShortName(name: string): string {
  const text = String(name ?? '').trim();
  if (!text) return text;

  const mapped = PROVINCE_SHORT[text];
  if (mapped) return mapped;

  // 「南海诸岛」等非省级要素原样保留
  const short = text.replace(PROVINCE_SUFFIX, '');
  if (SHORT_NAMES.has(short)) return short;
  if (SHORT_NAMES.has(text)) return text;
  return short || text;
}

/**
 * 归一 ECharts 配置里的地图数据：把省名替换为简称，让 data 与 GeoJSON 对齐。
 *
 * @param option ECharts option（后端 `charts` 直接下发）
 * @returns 已归一地图系列的新 option；非地图图表原样返回
 */
export function normalizeMapOption<T = Record<string, unknown>>(option: T): T {
  if (!option || typeof option !== 'object') return option;
  const source = option as Record<string, unknown>;
  const series = source.series;
  if (!Array.isArray(series)) return option;

  let touched = false;
  const next = series.map((one) => {
    const item = one as Record<string, unknown> | null;
    if (!item || item.type !== 'map' || !Array.isArray(item.data)) return one;
    touched = true;
    return {
      ...item,
      data: (item.data as Array<Record<string, unknown>>).map((entry) => ({
        ...entry,
        name: toProvinceShortName(String(entry?.name ?? '')),
      })),
    };
  });
  return touched ? ({ ...source, series: next } as T) : option;
}

/**
 * ECharts option 是否含地图系列。
 *
 * @param option ECharts option
 * @returns 存在 `series.type=map` 时为 true
 */
export function hasMapSeries(option: unknown): boolean {
  if (!option || typeof option !== 'object') return false;
  const series = (option as Record<string, unknown>).series;
  return Array.isArray(series) && series.some((one) => (one as Record<string, unknown> | null)?.type === 'map');
}

/** 全国边界加载结果（同一会话只拉一次） */
let chinaGeoCache: Promise<unknown> | null = null;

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
