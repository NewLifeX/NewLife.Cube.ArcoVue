/**
 * HTML 清理（J-04）。
 *
 * 富文本 / Markdown / Json 预览前先清理：移除脚本、嵌入式框架、事件属性与 javascript: 链接。
 * 浏览器环境用 DOMParser 精确处理；无 DOM（单测、SSR）时退化为正则过滤。
 */

/** 允许保留的标签（其余标签只保留文本内容） */
const ALLOWED_TAGS = new Set([
  'a', 'abbr', 'b', 'blockquote', 'br', 'caption', 'code', 'col', 'colgroup', 'dd', 'del', 'div', 'dl', 'dt',
  'em', 'figure', 'figcaption', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'ins', 'kbd', 'li',
  'ol', 'p', 'pre', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'table', 'tbody', 'td',
  'tfoot', 'th', 'thead', 'tr', 'u', 'ul', 'var',
]);

/** 允许保留的属性 */
const ALLOWED_ATTRS = new Set(['href', 'src', 'alt', 'title', 'class', 'style', 'width', 'height', 'colspan', 'rowspan', 'target', 'rel']);

/** 危险 URL 协议 */
const DANGEROUS_PROTOCOL = /^\s*(javascript|data|vbscript):/i;

/**
 * 清理 HTML 字符串。
 *
 * @param html 原始 HTML
 * @returns 清理后的 HTML
 */
export function sanitizeHtml(html: unknown): string {
  const text = html === null || html === undefined ? '' : String(html);
  if (!text) return '';

  const parser = typeof DOMParser !== 'undefined' ? new DOMParser() : null;
  if (!parser) return stripByRegex(text);

  const doc = parser.parseFromString(`<body>${text}</body>`, 'text/html');
  const body = doc.body;
  if (!body) return stripByRegex(text);

  const walk = (node: Element) => {
    for (const child of Array.from(node.children)) {
      const tag = child.tagName.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) {
        // 危险标签整体移除，其它未知标签先清理子树再保留文本
        if (['script', 'style', 'iframe', 'object', 'embed', 'form', 'link', 'meta', 'base'].includes(tag)) {
          child.remove();
          continue;
        }
        walk(child);
        child.replaceWith(...Array.from(child.childNodes));
        continue;
      }
      for (const attr of Array.from(child.attributes)) {
        const name = attr.name.toLowerCase();
        if (!ALLOWED_ATTRS.has(name) || name.startsWith('on')) {
          child.removeAttribute(attr.name);
          continue;
        }
        if ((name === 'href' || name === 'src') && DANGEROUS_PROTOCOL.test(attr.value)) {
          child.removeAttribute(attr.name);
        }
      }
      if (tag === 'a') {
        child.setAttribute('rel', 'noopener noreferrer');
      }
      walk(child);
    }
  };
  walk(body);
  return body.innerHTML;
}

/** 无 DOM 环境的正则兜底清理 */
function stripByRegex(html: string): string {
  return html
    .replace(/<\s*(script|style|iframe|object|embed|form|link|meta|base)[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed|form|link|meta|base)[^>]*\/?\s*>/gi, '')
    .replace(/\son\w+\s*=\s*(".*?"|'.*?'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*("|')\s*(javascript|data|vbscript):[^"']*\2/gi, '$1="#"');
}
