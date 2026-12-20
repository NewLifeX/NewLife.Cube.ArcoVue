/**
 * 菜单工具：扁平化、关键字搜索（名称 / 拼音 / 首字母）、路径面包屑、图标与跳转目标。
 *
 * 后端 `/Cube/MenuTree` 已下发 `visible`、`newWindow`、`pinYin`、`initials`，
 * 皮肤只负责按这些字段渲染，不重复计算拼音。
 */
import type { MenuItem } from '@newlifex/cube';

/** 菜单元数据（后端可能省略部分可选字段） */
type MenuNode = MenuItem & { icon?: string; newWindow?: boolean; visible?: boolean; remark?: string; searchable?: boolean };

/**
 * 菜单是否参与菜单搜索。
 *
 * 后端 `/Cube/MenuTree` 下发 `searchable`，共享包类型暂未声明。只有显式 `searchable=false` 才排除；
 * 未标记（含 `visible=false` 的隐藏菜单）保持既有行为。被排除的节点仍保留在菜单树中，
 * 继续用于路由、面包屑与列表页头菜单匹配。
 *
 * @param item 菜单节点
 * @returns 是否参与搜索
 */
export function isSearchableMenu(item?: MenuItem | null): boolean {
  return !!item && (item as MenuNode).searchable !== false;
}

/**
 * 归一化菜单地址：去掉仅表示“站点根”的前导 `~`，补前导斜杠。
 *
 * Cube 菜单库中的地址可能是 `~/Admin/User`、`Admin/User` 或 `http(s)://…`；
 * 前端路由只接受 `/Admin/User` 这种站内绝对路径。
 *
 * @param url 菜单地址
 * @returns 站内路径或原样的外链
 */
export function normalizeMenuUrl(url?: string | null): string {
  const text = (url ?? '').trim();
  if (!text) return '';
  if (/^(https?:)?\/\//i.test(text) || /^(mailto|tel):/i.test(text)) return text;
  // 兼容历史菜单里同时出现 `~/` 与 `/~/` 两种根路径前缀
  const withoutHome = text.startsWith('/~/') ? text.slice(3) : text.replace(/^~+/, '');
  return withoutHome.startsWith('/') ? withoutHome : `/${withoutHome}`;
}

/** 是否外部链接 */
export function isExternalUrl(url?: string | null): boolean {
  return /^(https?:)?\/\//i.test((url ?? '').trim()) || /^(mailto|tel):/i.test((url ?? '').trim());
}

/**
 * 按 `visible` 过滤菜单树（隐藏菜单仍由后端返回，用于标签页标题解析）。
 *
 * @param menus 菜单树
 * @returns 过滤后的菜单树；子节点会被递归过滤
 */
export function filterVisibleMenus(menus: MenuItem[]): MenuItem[] {
  const result: MenuItem[] = [];
  for (const item of menus ?? []) {
    const children = filterVisibleMenus((item.children ?? []) as MenuItem[]);
    const visible = (item as MenuNode).visible !== false;
    // 目录节点本身不可见但有可见子节点时仍然保留，否则子菜单会丢失入口
    if (!visible && !children.length) continue;
    result.push({ ...item, children: children as MenuItem[] });
  }
  return result;
}

/**
 * 租户模式下隐藏租户平台管理入口（/Admin/Tenant）；系统管理后台保持原样。
 *
 * @param menus 已过滤的菜单树
 * @param tenantMode 是否处于普通租户上下文
 * @returns 过滤后的菜单树
 */
export function filterTenantPlatformMenus(menus: MenuItem[], tenantMode: boolean): MenuItem[] {
  if (!tenantMode) return menus;
  const result: MenuItem[] = [];
  for (const item of menus ?? []) {
    if (normalizeMenuUrl(item.url).toLowerCase() === '/admin/tenant') continue;
    const children = filterTenantPlatformMenus((item.children ?? []) as MenuItem[], true);
    if ((item.children?.length ?? 0) > 0 && children.length === 0 && !item.url) continue;
    result.push({ ...item, children: children as MenuItem[] });
  }
  return result;
}

/** 扁平化菜单树（深度优先，跳过目录节点无 URL 的情况由调用方判断） */
export function flattenMenus(menus: MenuItem[]): MenuItem[] {
  const result: MenuItem[] = [];
  const walk = (items: MenuItem[]) => {
    for (const item of items) {
      result.push(item);
      if (item.children?.length) walk(item.children as MenuItem[]);
    }
  };
  walk(menus ?? []);
  return result;
}

/** 菜单节点是否命中关键字（名称 / 显示名 / 拼音全拼 / 拼音首字母 / URL） */
export function matchMenu(item: MenuItem, keyword: string): boolean {
  const text = (keyword ?? '').trim().toLowerCase();
  if (!text) return true;
  const node = item as MenuNode;
  // 拼音与首字母按前缀匹配，避免输入单个字母时命中全部菜单
  const pinyin = (node.pinYin ?? '').toLowerCase();
  const initials = (node.initials ?? '').toLowerCase();
  return (
    String(item.name ?? '').toLowerCase().includes(text) ||
    String(item.displayName ?? '').toLowerCase().includes(text) ||
    pinyin.includes(text) ||
    initials.startsWith(text) ||
    normalizeMenuUrl(item.url).toLowerCase().includes(text)
  );
}

/**
 * 按关键字过滤菜单树，保留命中节点的祖先链。
 *
 * 匹配范围：`name`、`displayName`、`pinYin`、`initials`、`url`；显式 `searchable=false` 的节点不算命中。
 *
 * @param menus 菜单树
 * @param keyword 关键字（空则原样返回）
 * @returns 过滤后的菜单树
 */
export function filterMenus(menus: MenuItem[], keyword: string): MenuItem[] {
  const text = (keyword ?? '').trim().toLowerCase();
  if (!text) return menus ?? [];
  /** 命中节点的子树：剔除显式禁搜的节点；禁搜节点仅在仍有可搜后代时作为祖先保留 */
  const stripUnsearchable = (items: MenuItem[]): MenuItem[] => {
    const kept: MenuItem[] = [];
    for (const item of items ?? []) {
      const children = stripUnsearchable((item.children ?? []) as MenuItem[]);
      if (!isSearchableMenu(item) && !children.length) continue;
      kept.push({ ...item, children });
    }
    return kept;
  };
  const walk = (items: MenuItem[]): MenuItem[] => {
    const result: MenuItem[] = [];
    for (const item of items) {
      const hit = isSearchableMenu(item) && matchMenu(item, text);
      const children = item.children?.length ? walk(item.children as MenuItem[]) : [];
      if (hit || children.length) {
        const subtree = item.children?.length ? stripUnsearchable(item.children as MenuItem[]) : item.children;
        result.push({ ...item, children: (children.length ? children : hit ? subtree : []) as MenuItem[] });
      }
    }
    return result;
  };
  return walk(menus ?? []);
}

/**
 * 键盘快捷入口：根层可跳转且参与搜索的菜单（地址可能以 `~` 开头，统一归一化）。
 *
 * @param menus 菜单树
 * @param keyword 关键字
 * @param limit 最大条数
 * @returns 快捷入口列表
 */
export function quickLinks(menus: MenuItem[], keyword = '', limit = 8): MenuItem[] {
  const roots = (menus ?? []).filter((item) => !!normalizeMenuUrl(item.url) && !isExternalUrl(item.url) && isSearchableMenu(item));
  const hits = keyword.trim() ? roots.filter((item) => matchMenu(item, keyword)) : roots;
  return hits.slice(0, limit);
}

/**
 * 搜索面板候选：在菜单树中搜索可跳转项，按层级深度优先；排除显式 `searchable=false` 的节点。
 *
 * @param menus 菜单树
 * @param keyword 关键字
 * @param limit 最大条数
 * @returns 命中菜单
 */
export function searchMenuItems(menus: MenuItem[], keyword: string, limit = 12): MenuItem[] {
  const text = (keyword ?? '').trim();
  if (!text) return [];
  return flattenMenus(menus)
    .filter((item) => isSearchableMenu(item) && !!normalizeMenuUrl(item.url) && !isExternalUrl(item.url) && matchMenu(item, text))
    .slice(0, limit);
}

/** 菜单跳转目标：`newWindow=true` 的菜单在新窗口打开 */
export function menuTarget(item: MenuItem): '_blank' | '_self' {
  return (item as MenuNode).newWindow ? '_blank' : '_self';
}

/** 菜单是否需要在当前窗口内路由跳转（站内且非新窗口） */
export function isRouterMenu(item: MenuItem): boolean {
  const url = normalizeMenuUrl(item.url);
  return !!url && !isExternalUrl(url) && menuTarget(item) === '_self';
}

/** 面包屑文本：从菜单链取显示名（跳过根节点） */
export function breadcrumbOf(chain: MenuItem[]): string[] {
  return (chain ?? []).slice(1).map((item) => item.displayName || item.name);
}

/**
 * 菜单备注：后端 `/Cube/MenuTree` 的 `remark`，缺失或纯空白时返回空串。
 *
 * @param item 菜单节点
 * @returns 去掉首尾空白后的备注
 */
export function menuRemark(item?: MenuItem | null): string {
  return String((item as MenuNode | null | undefined)?.remark ?? '').trim();
}

/**
 * 菜单显示名：先 trim `displayName`，纯空白或缺失时回退 `name`。
 *
 * @param item 菜单节点
 * @returns 去除首尾空白后的显示名；两者都为空时返回空串
 */
export function menuTitle(item?: MenuItem | null): string {
  const node = item as MenuNode | null | undefined;
  const displayName = String(node?.displayName ?? '').trim();
  return displayName || String(node?.name ?? '').trim();
}

/**
 * 查找路径对应的菜单节点链（根 → 当前）。
 *
 * 保持历史行为：菜单地址是当前路径的后缀即命中，供面包屑、菜单高亮等既有页面使用。
 *
 * @param menus 菜单树
 * @param path 当前路径，如 /School/Student
 * @returns 菜单链；未命中返回空数组
 */
export function findMenuChain(menus: MenuItem[], path: string): MenuItem[] {
  const target = normalizeMenuUrl(path).toLowerCase().replace(/\/+$/, '');
  const walk = (items: MenuItem[], chain: MenuItem[]): MenuItem[] | null => {
    for (const item of items) {
      const nextChain = [...chain, item];
      const url = normalizeMenuUrl(item.url).toLowerCase().replace(/\/+$/, '');
      if (url && target.endsWith(url)) return nextChain;
      if (item.children?.length) {
        const found = walk(item.children as MenuItem[], nextChain);
        if (found) return found;
      }
    }
    return null;
  };
  return walk(menus ?? [], []) ?? [];
}

/** 页头候选菜单：记录 URL、可见性与遍历顺序 */
interface PageMenuMatch {
  item: MenuItem;
  url: string;
  visible: boolean;
}

/**
 * 列表页头专用菜单解析，不影响 `findMenuChain` 的既有页面行为。
 *
 * 1. 精确 URL 优先；相同 URL 有多个节点时可见菜单优先、隐藏菜单兜底。
 * 2. 无精确匹配时兼容旧后缀路径（如带站点前缀的路由），按 URL 最长优先，
 *    避免 `/User` 这类短路径抢占 `/Admin/User`。
 *
 * @param menus 菜单树
 * @param path 当前路由路径
 * @returns 匹配到的菜单节点；未命中返回 undefined
 */
export function findPageMenu(menus: MenuItem[], path: string): MenuItem | undefined {
  const target = normalizeMenuUrl(path).toLowerCase().replace(/\/+$/, '');
  if (!target) return undefined;

  const candidates: PageMenuMatch[] = [];
  const walk = (items: MenuItem[]) => {
    for (const item of items) {
      const url = normalizeMenuUrl(item.url).toLowerCase().replace(/\/+$/, '');
      candidates.push({ item, url, visible: (item as MenuNode).visible !== false });
      if (item.children?.length) walk(item.children as MenuItem[]);
    }
  };
  walk(menus ?? []);

  /** 同组候选：可见优先，全部隐藏时再取第一个隐藏节点 */
  const preferVisible = (list: PageMenuMatch[]) => list.find((item) => item.visible) ?? list[0];

  const exact = candidates.filter((item) => item.url && item.url === target);
  if (exact.length) return preferVisible(exact)?.item;

  let best: PageMenuMatch[] = [];
  let bestLength = -1;
  for (const item of candidates) {
    if (!item.url || !target.endsWith(item.url)) continue;
    if (item.url.length > bestLength) {
      bestLength = item.url.length;
      best = [item];
    } else if (item.url.length === bestLength) {
      best.push(item);
    }
  }
  return best.length ? preferVisible(best)?.item : undefined;
}

/** 叶子菜单（有 URL 的可跳转项） */
export function leafMenus(menus: MenuItem[]): MenuItem[] {
  return flattenMenus(menus).filter((item) => !!item.url);
}

/**
 * 将图标名映射为 Arco 图标名（后端多为 FontAwesome 名称）。
 *
 * @param icon 后端图标名
 * @returns Arco 图标名；未识别返回空串
 */
export function resolveMenuIcon(icon?: string): string {
  const name = (icon ?? '').trim().toLowerCase();
  if (!name) return '';
  const map: Record<string, string> = {
    'fa-home': 'icon-home',
    'fa-dashboard': 'icon-dashboard',
    'fa-user': 'icon-user',
    'fa-users': 'icon-user-group',
    'fa-cog': 'icon-settings',
    'fa-cogs': 'icon-settings',
    'fa-gear': 'icon-settings',
    'fa-gears': 'icon-settings',
    'fa-table': 'icon-list',
    'fa-list': 'icon-list',
    'fa-file': 'icon-file',
    'fa-folder': 'icon-folder',
    'fa-chart': 'icon-bar-chart',
    'fa-bar-chart': 'icon-bar-chart',
    'fa-line-chart': 'icon-line-chart',
    'fa-calendar': 'icon-calendar',
    'fa-clock': 'icon-clock-circle',
    'fa-book': 'icon-book',
    'fa-shield': 'icon-safe',
    'fa-lock': 'icon-lock',
    'fa-globe': 'icon-globe',
    'fa-sitemap': 'icon-mind-mapping',
    'fa-database': 'icon-storage',
    'fa-envelope': 'icon-email',
    'fa-bell': 'icon-notification',
    'fa-cube': 'icon-apps',
    'fa-apps': 'icon-apps',
    'fa-plus': 'icon-plus',
    'fa-plus-circle': 'icon-plus',
    'fa-trash': 'icon-delete',
    'fa-trash-o': 'icon-delete',
    'fa-download': 'icon-download',
    'fa-upload': 'icon-upload',
    'fa-refresh': 'icon-refresh',
    'fa-search': 'icon-search',
    'fa-check': 'icon-check',
    'fa-times': 'icon-close',
    'fa-info-circle': 'icon-info-circle',
    'fa-exclamation-circle': 'icon-exclamation-circle',
    // 后端也可能是 Arco 组件名（PascalCase），统一按小写匹配
    home: 'icon-home',
    dashboard: 'icon-dashboard',
    user: 'icon-user',
    users: 'icon-user-group',
    'user-group': 'icon-user-group',
    team: 'icon-user-group',
    setting: 'icon-settings',
    settings: 'icon-settings',
    menu: 'icon-menu',
    list: 'icon-list',
    file: 'icon-file',
    files: 'icon-folder',
    folder: 'icon-folder',
    tree: 'icon-mind-mapping',
    sitemap: 'icon-mind-mapping',
    database: 'icon-storage',
    storage: 'icon-storage',
    safe: 'icon-safe',
    shield: 'icon-safe',
    lock: 'icon-lock',
    globe: 'icon-globe',
    language: 'icon-language',
    email: 'icon-email',
    notification: 'icon-notification',
    message: 'icon-message',
    app: 'icon-apps',
    apps: 'icon-apps',
    'circle-plus': 'icon-plus',
    plus: 'icon-plus',
    delete: 'icon-delete',
    download: 'icon-download',
    upload: 'icon-upload',
    refresh: 'icon-refresh',
    search: 'icon-search',
    calendar: 'icon-calendar',
    clock: 'icon-clock-circle',
    book: 'icon-book',
    'bar-chart': 'icon-bar-chart',
    chart: 'icon-bar-chart',
    'line-chart': 'icon-line-chart',
    'pie-chart': 'icon-pie-chart',
    archive: 'icon-archive',
    bug: 'icon-bug',
    code: 'icon-code',
    command: 'icon-command',
    computer: 'icon-computer',
    cloud: 'icon-cloud',
    desktop: 'icon-desktop',
    drive: 'icon-drive-file',
    edit: 'icon-edit',
    experiment: 'icon-experiment',
    export: 'icon-export',
    filter: 'icon-filter',
    fire: 'icon-fire',
    gift: 'icon-gift',
    idcard: 'icon-idcard',
    import: 'icon-import',
    info: 'icon-info-circle',
    layers: 'icon-layers',
    link: 'icon-link',
    location: 'icon-location',
    mobile: 'icon-mobile',
    moon: 'icon-moon',
    option: 'icon-options',
    pen: 'icon-pen',
    phone: 'icon-phone',
    poweroff: 'icon-poweroff',
    printer: 'icon-printer',
    public: 'icon-public',
    robot: 'icon-robot',
    rocket: 'icon-rocket',
    schedule: 'icon-schedule',
    send: 'icon-send',
    server: 'icon-storage',
    share: 'icon-share-alt',
    skin: 'icon-skin',
    stamp: 'icon-stamp',
    sun: 'icon-sun',
    sync: 'icon-sync',
    tag: 'icon-tag',
    tags: 'icon-tag',
    thunderbolt: 'icon-thunderbolt',
    tool: 'icon-tool',
    video: 'icon-video-camera',
    wifi: 'icon-wifi',
  };
  return map[name] ?? '';
}
