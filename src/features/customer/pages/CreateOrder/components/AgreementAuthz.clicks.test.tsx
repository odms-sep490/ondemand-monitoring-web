import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { setLanguage } from '../../../../../shared/i18n'
import { createDefaultForm } from '../../../lib/createOrder/draftStorage'
import { AgreementSection } from './AgreementSection'
import { ConfirmSubmitModal } from './ConfirmSubmitModal'
import { MonitoringAuthorizationSection } from './MonitoringAuthorizationSection'

vi.mock('../../../api/orderPolicyApi', () => ({
  orderPolicyApi: { current: () => new Promise(() => {}), downloadPdf: vi.fn() },
}))

beforeEach(() => setLanguage('vi'))

describe('other wizard buttons pressed too early', () => {
  it('accepting terms while they load explains the wait', () => {
    const update = vi.fn()
    render(<AgreementSection variant="review" form={createDefaultForm()} errors={{}} update={update} />)
    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.getByRole('alert')).toHaveTextContent('Đang tải điều khoản')
    expect(update).not.toHaveBeenCalled()
  })

  it('adding a document past the limit says so', () => {
    const document = {
      id: 'd', fileName: 'a.pdf', contentType: 'application/pdf', sizeBytes: 1, dataUrl: '',
      documentType: 'OTHER' as const, documentName: 'a', notes: '',
    }
    const form = {
      ...createDefaultForm(),
      monitoringAuthorizationDocuments: Array.from({ length: 10 }, (_, i) => ({ ...document, id: `d${i}` })),
    }
    render(<MonitoringAuthorizationSection form={form} errors={{}} update={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Thêm tài liệu/ }))
    expect(screen.getByText(/Đã đủ số tài liệu tối đa/)).toBeInTheDocument()
  })

  it('going back while the order is being sent explains the wait', () => {
    const onClose = vi.fn()
    render(
      <ConfirmSubmitModal form={createDefaultForm()} submitting error={null} onConfirm={vi.fn()} onClose={onClose} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Xem lại' }))
    expect(screen.getByText('Đang gửi đơn, vui lòng đợi.')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })
})
