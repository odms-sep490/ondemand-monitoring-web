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
      submitBlocked={false}
      onBack={vi.fn()}
      onNext={vi.fn()}
      onSubmit={vi.fn()}
      {...extra}
    />,
  )
}

describe('WizardFooter blocked state', () => {
  it('lets cancel be pressed while submitting', () => {
    const onCancel = vi.fn()
    footer({ cancelBlocked: true, cancelLabel: 'Tạo lại', onCancel })
    fireEvent.click(screen.getByRole('button', { name: 'Tạo lại' }))
    expect(onCancel).toHaveBeenCalled()
  })

  it('keeps continue clickable, names the reason and links it with aria-describedby', () => {
    const onNext = vi.fn()
    footer({ nextBlocked: true, blockedReason: 'Đang tính lại báo giá…', onNext })
    const next = screen.getByRole('button', { name: /Tiếp tục/ })
    expect(next).toBeEnabled()
    fireEvent.click(next)
    expect(onNext).toHaveBeenCalled()
    expect(screen.getByText('Đang tính lại báo giá…')).toBeVisible()
    expect(next.getAttribute('aria-describedby')).toBe(screen.getByText('Đang tính lại báo giá…').id)
  })

  it('offers the recovery action beside the reason', () => {
    const onClick = vi.fn()
    footer({ nextBlocked: true, blockedReason: 'Chưa tính được báo giá', blockedAction: { label: 'Thử lại', onClick } })
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(onClick).toHaveBeenCalled()
  })

  it('keeps submit clickable on the review step so it can say why', () => {
    const onSubmit = vi.fn()
    footer({ step: 6, submitBlocked: true, blockedReason: 'Đang tính lại báo giá…', onSubmit })
    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu/ }))
    expect(onSubmit).toHaveBeenCalled()
  })
})
