import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { setLanguage } from '../../../../../shared/i18n'
import { WizardFooter } from './WizardFooter'

beforeEach(() => setLanguage('vi'))

function footer(extra: Partial<React.ComponentProps<typeof WizardFooter>> = {}) {
  return render(
    <WizardFooter
      step={2}
      nextLabel="Chi tiết"
      submitDisabled={false}
      onBack={vi.fn()}
      onNext={vi.fn()}
      onSubmit={vi.fn()}
      {...extra}
    />,
  )
}

describe('WizardFooter blocked state', () => {
  it('disables continue, names the reason and links it with aria-describedby', () => {
    footer({ nextDisabled: true, blockedReason: 'Đang tính lại báo giá…' })
    const next = screen.getByRole('button', { name: /Tiếp tục/ })
    expect(next).toBeDisabled()
    expect(screen.getByText('Đang tính lại báo giá…')).toBeVisible()
    expect(next.getAttribute('aria-describedby')).toBe(screen.getByText('Đang tính lại báo giá…').id)
  })

  it('offers the recovery action beside the reason', () => {
    const onClick = vi.fn()
    footer({ nextDisabled: true, blockedReason: 'Chưa tính được báo giá', blockedAction: { label: 'Thử lại', onClick } })
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(onClick).toHaveBeenCalled()
  })

  it('disables submit on the review step with the reason', () => {
    footer({ step: 6, submitDisabled: true, blockedReason: 'Đang tính lại báo giá…' })
    expect(screen.getByRole('button', { name: /Gửi yêu cầu/ })).toBeDisabled()
  })
})
