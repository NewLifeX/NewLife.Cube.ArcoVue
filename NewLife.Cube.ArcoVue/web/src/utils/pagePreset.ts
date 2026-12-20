/**
 * 页面呈现配置（preset）开发辅助。
 *
 * 骨架是纯前端扩展入口，复制后改完用 `registerPagePreset(routePath, preset)` 接入；
 * 具体类型与字段以已安装 @newlifex/cube 的 PagePreset 为准。
 */

/**
 * 生成开发模式下复制到剪贴板的页面扩展骨架。
 *
 * 覆盖列表、表单、搜索和工具栏；路由引号会被移除，避免生成非法代码。
 *
 * @param routePath 当前页面路径，如 /Admin/User
 * @returns 可直接粘贴到业务模块的代码骨架
 */
export function buildPagePresetSnippet(routePath: string): string {
  const path = (routePath || '/').replace(/'/g, '');
  return [
    `registerPagePreset('${path}', {`,
    '  list: { order: [] },',
    '  form: { columns: 2 },',
    '  search: { remove: [] },',
    '  toolbar: { remove: [] },',
    '});',
    '',
  ].join('\n');
}
