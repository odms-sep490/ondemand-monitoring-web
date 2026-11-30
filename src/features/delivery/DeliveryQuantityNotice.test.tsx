import { render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { setLanguage } from '../../shared/i18n'
import { DeliveryQuantityNotice } from './DeliveryQuantityNotice'
import type { DeliveryQuantitySummary } from './deliveryQuantity'
const missing: DeliveryQuantitySummary = {
  requiredImages: 5,
  requiredVideos: 1,
  requiredFiles: 6,
  distinctImages: 4,
  distinctVideos: 1,
  missingImages: 1,
  missingVideos: 0,
  missingFiles: 1,
  checklists: [
    { checklistId: 'c3', missingImages: 1, missingVideos: 0, missingFiles: 1 },
  ],
  ready: false,
}
afterEach(() => setLanguage('vi'))
it('explains the unique-file shortfall in Vietnamese', () => {
  setLanguage('vi')
  render(<DeliveryQuantityNotice summary={missing} />)
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Đã chọn 4/5 ảnh · 1/1 video riêng biệt.',
  )
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Cần bổ sung 1 ảnh · 0 video',
  )
})
it('hides the warning when quantities are met', () => {
  render(
    <DeliveryQuantityNotice
      summary={{ ...missing, ready: true, missingFiles: 0 }}
    />,
  )
  expect(screen.queryByRole('alert')).toBeNull()
})

it('uses attached-evidence wording during flight and upload, independent of customer selection', () => {
  render(<DeliveryQuantityNotice summary={missing} stage="evidence" />)
  expect(screen.getByRole('alert')).toHaveTextContent('Đã gắn 4/5 ảnh · 1/1 video riêng biệt.')
  expect(screen.getByRole('alert')).toHaveTextContent('Hãy chụp/quay thêm')
  expect(screen.getByRole('alert')).not.toHaveTextContent('Đã chọn')
})
