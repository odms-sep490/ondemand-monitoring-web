import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { setLanguage } from '../../../../../shared/i18n'
import type { AreaSuggestion } from '../../../api/itemPricingApi'
import { AreaSuggestionsPanel } from './AreaSuggestionsPanel'

const make = (n: number): AreaSuggestion => ({
  key: `way/${n}`, name: n === 1 ? 'Nhà kho A' : `Toà nhà ${n}`, category: 'BUILDING', categoryLabelVi: 'Toà nhà',
  categoryLabelEn: 'Building', observationTypeCode: 'DETAIL_INSPECTION', footprint: null, pinLatitude: 10.78,
  pinLongitude: 106.7, areaM2: 120 * n, heightM: null,
})

beforeEach(() => setLanguage('vi'))

describe('AreaSuggestionsPanel', () => {
  it('lists named objects, adds one on click and marks taken ones', () => {
    const onPick = vi.fn()
    const items = Array.from({ length: 10 }, (_, i) => make(i + 1))
    render(
      <AreaSuggestionsPanel
        state={{ kind: 'ready', result: { status: 'OK', items } }}
        retry={vi.fn()}
        takenKeys={new Set(['way/2'])}
        onPick={onPick}
      />,
    )
    expect(screen.getByText('Đối tượng có sẵn trong vùng (10)')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Thêm "Nhà kho A" thành hạng mục' }))
    expect(onPick).toHaveBeenCalledWith(items[0])
    expect(screen.getByRole('button', { name: 'Đã thêm' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Xem thêm 2' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Tìm đối tượng trong vùng'), { target: { value: 'kho' } })
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
  })

  it('says when map data is unavailable and lets the customer retry or draw by hand', () => {
    const retry = vi.fn()
    render(<AreaSuggestionsPanel state={{ kind: 'error' }} retry={retry} takenKeys={new Set()} onPick={vi.fn()} />)
    expect(screen.getByText(/Chưa lấy được dữ liệu bản đồ/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại gợi ý' }))
    expect(retry).toHaveBeenCalled()
  })

  it('renders nothing when the Admin switched suggestions off', () => {
    const { container } = render(
      <AreaSuggestionsPanel state={{ kind: 'ready', result: { status: 'DISABLED', items: [] } }} retry={vi.fn()} takenKeys={new Set()} onPick={vi.fn()} />,
    )
    expect(container.innerHTML).toBe('')
  })
})
