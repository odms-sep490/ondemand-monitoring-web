import { act } from 'react'
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { setLanguage } from '../../../shared/i18n'
import { AuthApiError, authApi } from '../api/authApi'
import { SocialCallbackPage } from './SocialCallbackPage'

afterEach(() => {
  vi.restoreAllMocks()
  act(() => setLanguage('vi'))
  window.history.replaceState({}, '', '/')
})

describe('SocialCallbackPage', () => {
  it('renders the Vietnamese error state when no code is present', () => {
    window.history.replaceState({}, '', '/social/callback')
    render(<SocialCallbackPage />)
    expect(screen.getByText('Đăng nhập Google thất bại')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Quay lại đăng nhập' }),
    ).toHaveAttribute('href', '/#auth/login')
  })

  it('renders the English error state when language is switched', () => {
    window.history.replaceState({}, '', '/social/callback')
    render(<SocialCallbackPage />)
    act(() => setLanguage('en'))
    expect(screen.getByText('Google sign-in failed')).toBeInTheDocument()
    expect(screen.getByText('Back to sign in')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'We did not receive a verification code',
    )
  })

  it('translates the API fallback without repeating the code exchange', async () => {
    window.history.replaceState({}, '', '/social/callback?code=test-only')
    const sync = vi
      .spyOn(authApi, 'socialSync')
      .mockRejectedValue(
        new AuthApiError('Something went wrong. Please try again.'),
      )
    render(<SocialCallbackPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Không thể hoàn tất đăng nhập Google',
    )
    act(() => setLanguage('en'))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Google sign-in could not be completed',
    )
    expect(sync).toHaveBeenCalledTimes(1)
  })

  it('uses localized text instead of a raw provider error', () => {
    window.history.replaceState(
      {},
      '',
      '/social/callback?error=access_denied&error_description=RawError',
    )
    render(<SocialCallbackPage />)
    expect(screen.getByRole('alert')).toHaveTextContent('Bạn chưa cấp quyền')
    expect(screen.queryByText(/RawError/)).not.toBeInTheDocument()
  })
})
