/**
 * Vitest 公共前置：固定默认界面语言为简体中文。
 *
 * 皮肤 i18n 在未保存语言偏好时回退 navigator.language；CI 的 Linux runner 为 en-US，
 * 而本地 Windows 为 zh-CN，会让全部中文断言在 CI 随机失败。测试环境默认值与产品默认一致，
 * 需要验证英文文案的用例应显式切换并恢复语言。
 */
if (typeof globalThis.navigator === 'undefined') {
  Object.defineProperty(globalThis, 'navigator', { value: { language: 'zh-CN' }, configurable: true });
} else {
  try {
    Object.defineProperty(globalThis.navigator, 'language', { value: 'zh-CN', configurable: true });
  } catch {
    /* 不可写时保持原值 */
  }
}
