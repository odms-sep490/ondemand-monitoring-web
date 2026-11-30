import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { setLanguage } from '../../../../shared/i18n'
import { ChecklistRow } from './ChecklistRow'
import { emptyDraft } from '../pricingHelpers'
import type { PricingChecklistItem, PricingReview } from '../../types'

beforeEach(() => setLanguage('vi'))
const item: PricingChecklistItem = {
  id: 'custom',
  sourceChecklistId: null,
  content: 'Yêu cầu thêm',
  displayOrder: 2,
  sourceType: 'CUSTOMER_CUSTOM',
  reviewStatus: 'ADDITIONAL',
  managerNote: null,
  managerQuoteRequired: false,
  managerQuotedPrice: 100,
  requestedImageCount: 5,
  requestedVideoCount: 0,
  guidanceReady: true,
}
function setup(save = vi.fn().mockResolvedValue(true), selectedItem = item) {
  const original = {
    ...item,
    id: 'original',
    content: 'Chụp mặt ngoài',
    requestedImageCount: 0,
    requestedVideoCount: 1,
    reviewStatus: 'INCLUDED' as const,
    sourceType: 'SERVICE_TEMPLATE' as const,
  }
  const data = { checklistItems: [original, selectedItem] } as PricingReview
  const view = render(
    <ChecklistRow
      item={selectedItem}
      data={data}
      accepted={false}
      updateReview={save}
      onEditGuidance={vi.fn()}
      draft={emptyDraft}
      setDraft={vi.fn()}
      dirtyPriceIds={{ current: new Set() }}
      dirtyPriceReasonIds={{ current: new Set() }}
      priceRange={() => null}
      openNote={null}
      setOpenNote={vi.fn()}
    />,
  )
  const select = view.container.querySelector('select')!
  return { save, select }
}
it('does not save rejection until a reason is entered and confirmed', async () => {
  const { save, select } = setup()
  fireEvent.change(select, { target: { value: 'REJECTED' } })
  const dialog = await screen.findByRole('dialog')
  expect(save).not.toHaveBeenCalled()
  expect(
    within(dialog).getByRole('button', { name: 'Lưu phân loại' }),
  ).toBeDisabled()
  fireEvent.change(within(dialog).getByRole('textbox'), {
    target: { value: 'Không thực hiện được' },
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu phân loại' }))
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      item,
      'REJECTED',
      'Không thực hiện được',
      null,
    ),
  )
})
it('cancel preserves the saved classification', async () => {
  const { save, select } = setup()
  fireEvent.change(select, { target: { value: 'REJECTED' } })
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: 'Hủy',
    }),
  )
  expect(save).not.toHaveBeenCalled()
  expect(select).toHaveValue('ADDITIONAL')
})
it('requires an original checklist and allows content duplicates with different media requirements', async () => {
  const { save, select } = setup()
  fireEvent.change(select, { target: { value: 'DUPLICATE' } })
  const dialog = await screen.findByRole('dialog')
  expect(
    within(dialog).getByRole('button', { name: 'Lưu phân loại' }),
  ).toBeDisabled()
  fireEvent.mouseDown(within(dialog).getByRole('combobox'))
  fireEvent.click(await screen.findByText('Chụp mặt ngoài'))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu phân loại' }))
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(item, 'DUPLICATE', '', 'original'),
  )
})
it('keeps the form and entered reason when saving fails', async () => {
  const { save, select } = setup(vi.fn().mockResolvedValue(false))
  fireEvent.change(select, { target: { value: 'REJECTED' } })
  const dialog = await screen.findByRole('dialog')
  fireEvent.change(within(dialog).getByRole('textbox'), {
    target: { value: 'Lý do cần giữ lại' },
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu phân loại' }))
  await waitFor(() => expect(save).toHaveBeenCalled())
  expect(screen.getByRole('dialog')).toBeInTheDocument()
  expect(within(dialog).getByRole('textbox')).toHaveValue('Lý do cần giữ lại')
})

it('can complete a legacy duplicate classification without switching through another status', async () => {
  const { save } = setup(undefined, { ...item, reviewStatus: 'DUPLICATE', duplicateOfItemId: null })
  expect(screen.getByText(/Chưa xác định checklist gốc/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Chỉnh sửa phân loại' }))
  const dialog = await screen.findByRole('dialog')
  expect(within(dialog).getByRole('button', { name: 'Lưu phân loại' })).toBeDisabled()
  expect(save).not.toHaveBeenCalled()
})
