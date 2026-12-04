import { t } from '@/utils/i18n';

/**
 * 密码规则校验：读取站点安全策略下发的正则，避免前端硬编码强度要求。
 */

/** 安全策略的可用子集（共享包未导出 SecurityConfig，按结构声明） */
interface PasswordSecurity {
  /** 是否启用密码复杂度校验 */
  passwordComplexity?: boolean;
  /** 密码强度正则（* 表示无限制） */
  passwordStrength?: string;
}

/** 默认最小长度 */
export const DEFAULT_PASSWORD_MIN_LENGTH = 6;

/**
 * 校验密码强度。
 *
 * @param password 密码
 * @param security 站点安全策略（可为空）
 * @returns 错误信息；通过返回 null
 */
export function validatePassword(password: string, security?: PasswordSecurity | null): string | null {
  const text = password ?? '';
  if (!text) return t('请输入密码');

  const pattern = security?.passwordStrength;
  if (security?.passwordComplexity && pattern && pattern !== '*') {
    try {
      const regex = new RegExp(pattern);
      if (!regex.test(text)) return t('密码不符合要求（{0}）', pattern);
    } catch {
      /* 非法正则时退化为最小长度校验 */
    }
  }

  if (text.length < DEFAULT_PASSWORD_MIN_LENGTH) return t('密码不少于 {0} 位', DEFAULT_PASSWORD_MIN_LENGTH);
  return null;
}

/**
 * 校验两次密码一致。
 *
 * @param password 密码
 * @param confirm 确认密码
 * @returns 错误信息；通过返回 null
 */
export function validatePasswordConfirm(password: string, confirm: string): string | null {
  if (!confirm) return t('请输入确认密码');
  if (password !== confirm) return t('两次密码输入不一致');
  return null;
}
