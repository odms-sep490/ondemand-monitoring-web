import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { setLanguage } from '../../../../../shared/i18n'
import { createDefaultForm } from '../../../lib/createOrder/draftStorage'
import { ConfirmSubmitModal } from './ConfirmSubmitModal'

beforeEach(() => setLanguage('vi'))

const base = () => ({
  form: {
    ...createDefaultForm(),
    title: 'Test',
    address: 'KCN Long Hậu',
    preferredDateFrom: '2026-10-23',
    preferredDateTo: '2026-10-23',
  },
  pricingEstimate: null,
  submitting: false,
  error: null,
  onConfirm: vi.fn(),
  onClose: vi.fn(),
})

describe('ConfirmSubmitModal', () => {
  it('summarises content, media, schedule, area and perimeter before sending', () => {
    render(
      <ConfirmSubmitModal
        {...base()}
        checklistCount={4}
        mediaTotals={{ images: 3, videos: 1 }}
      />,
    )
    expect(screen.getByText(/4 nội dung · 3 ảnh · 1 video/)).toBeInTheDocument()
    expect(screen.getByText('Diện tích')).toBeInTheDocument()
    expect(screen.getByText('Chu vi')).toBeInTheDocument()
    expect(screen.getByText('Thời hạn lưu trữ')).toBeInTheDocument()
  })

  it('says the cost excludes items still awaiting a Manager quote', () => {
    render(
      <ConfirmSubmitModal
        {...base()}
        pricingEstimate={{
          serviceId: 's',
          servicePrice: 1,
          additionalRequirements: [],
          totalPrice: 1,
          quotePending: true,
        }}
      />,
    )
    expect(screen.getByText(/chưa gồm các nội dung bạn tự thêm/)).toBeInTheDocument()
  })

  it('shows the item count and the server subtotal before VAT in item pricing mode', () => {
    render(
      <ConfirmSubmitModal
        {...base()}
        itemSummary={{ count: 2, subtotalBeforeVat: 793500 }}
        mediaTotals={{ images: 6, videos: 1 }}
      />,
    )
    expect(screen.getByText('Hạng mục')).toBeInTheDocument()
    expect(screen.getByText(/2 nội dung · 6 ảnh · 1 video/)).toBeInTheDocument()
    expect(screen.getByText('Tạm tính trước VAT')).toBeInTheDocument()
    expect(screen.getByText(/793\.500/)).toBeInTheDocument()
    expect(screen.queryByText('Dịch vụ')).toBeNull()
  })

  it('shows no total while the quotation is not fresh and always explains who confirms the final amount', () => {
    render(<ConfirmSubmitModal {...base()} itemSummary={{ count: 1, subtotalBeforeVat: null }} />)
    expect(screen.queryByText(/793\.500/)).toBeNull()
    expect(screen.getByText('Sẽ được xác nhận khi duyệt')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Số tiền cuối cùng do hệ thống xác nhận khi gửi; Manager có thể điều chỉnh độ khó kèm lý do trước khi báo giá chính thức.',
      ),
    ).toBeInTheDocument()
  })

  it('has the final-amount note in English too', () => {
    setLanguage('en')
    render(<ConfirmSubmitModal {...base()} itemSummary={{ count: 1, subtotalBeforeVat: 5 }} />)
    expect(screen.getByText(/The final amount is confirmed by the system when you submit/)).toBeInTheDocument()
    setLanguage('vi')
  })
})

describe('ConfirmSubmitModal clip descriptions', () => {
  it('shows what each clip will film before sending', () => {
    const item = {
      id: 'a', name: 'Mái kho', observationTypeCode: 'ROOF', heightM: 8, pin: null, footprint: null,
      monitoringDescription: '', referenceImageUrl: '', photoCount: 1,
      clips: [{ seconds: 30, description: 'quay toàn cảnh mái' }],
    }
    render(<ConfirmSubmitModal {...base()} itemSummary={{ count: 1, subtotalBeforeVat: 1 }} items={[item]} />)
    expect(screen.getByText('Clip 1 (30 giây): quay toàn cảnh mái')).toBeInTheDocument()
  })
})
