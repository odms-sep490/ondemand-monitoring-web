import { defineMessages } from '../../../shared/i18n'

export const socialCallbackPageMessages = defineMessages({
  vi: {
    errors: {
      linked:
        'Tài khoản Google này đã được liên kết với một tài khoản khác. Vui lòng liên hệ bộ phận hỗ trợ.',
      missingCode:
        'Không nhận được mã xác thực từ Google. Vui lòng đăng nhập lại.',
      denied:
        'Bạn chưa cấp quyền đăng nhập bằng Google. Vui lòng thử lại hoặc đăng nhập bằng email.',
      disabled: 'Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ bộ phận hỗ trợ.',
      unverified:
        'Vui lòng xác minh địa chỉ email với Google trước khi đăng nhập.',
      generic: 'Không thể hoàn tất đăng nhập Google. Vui lòng thử lại.',
    },
    secureWorkspaceAccess: 'Truy cập không gian làm việc an toàn',
    signInFailedTitle: 'Đăng nhập Google thất bại',
    backToSignIn: 'Quay lại đăng nhập',
    accountConnected: 'Đã kết nối tài khoản Google',
    welcome: (name?: string) => `Chào mừng${name ? `, ${name}` : ''}`,
    accountReady:
      'Tài khoản khách hàng của bạn đã sẵn sàng. Tiếp tục vào Fieldwise để quản lý yêu cầu giám sát.',
    continueToApp: 'Tiếp tục vào Fieldwise',
    googleAccount: 'Tài khoản Google',
    finishingSignIn: 'Đang hoàn tất đăng nhập',
    takingLonger:
      'Việc này đang mất nhiều thời gian hơn bình thường. Vui lòng giữ cửa sổ này mở.',
    verifying: 'Đang xác thực tài khoản của bạn một cách an toàn…',
  },
  en: {
    errors: {
      linked:
        'This Google account is already linked to another account. Please contact support.',
      missingCode:
        'We did not receive a verification code from Google. Please sign in again.',
      denied:
        'Google sign-in was not authorized. Please try again or sign in with email.',
      disabled: 'Your account has been disabled. Please contact support.',
      unverified:
        'Please verify your email address with Google before signing in.',
      generic: 'Google sign-in could not be completed. Please try again.',
    },
    secureWorkspaceAccess: 'Secure workspace access',
    signInFailedTitle: 'Google sign-in failed',
    backToSignIn: 'Back to sign in',
    accountConnected: 'Google account connected',
    welcome: (name?: string) => `Welcome${name ? `, ${name}` : ''}`,
    accountReady:
      'Your customer account is ready. Continue to Fieldwise to manage monitoring requests.',
    continueToApp: 'Continue to Fieldwise',
    googleAccount: 'Google account',
    finishingSignIn: 'Finishing sign-in',
    takingLonger:
      'This is taking longer than usual. Please keep this window open.',
    verifying: 'Verifying your account securely…',
  },
})
