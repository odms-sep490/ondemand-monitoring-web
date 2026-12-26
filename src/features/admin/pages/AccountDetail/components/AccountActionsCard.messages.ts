import { defineMessages } from '../../../../../shared/i18n'

export const accountActionsCardMessages = defineMessages({
  vi: {
    actions: 'Quyền đăng nhập',
    deactivateHint: 'Khi tài khoản bị khóa, người dùng không thể đăng nhập cho đến khi bạn mở khóa.',
    reactivateHint: 'Tài khoản đang bị khóa. Mở khóa để cho phép người dùng đăng nhập lại.',
    deactivate: 'Khóa tài khoản',
    reactivate: 'Mở khóa tài khoản',
  },
  en: {
    actions: 'Sign-in access',
    deactivateHint: 'Locking this account prevents the user from signing in until it is unlocked.',
    reactivateHint: 'This account is locked. Unlock it to allow the user to sign in again.',
    deactivate: 'Lock account',
    reactivate: 'Unlock account',
  },
})
