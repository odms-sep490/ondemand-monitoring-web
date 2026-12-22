import { act, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setLanguage } from '../../../../../shared/i18n'
import type {
  ItemPricingBreakdown,
  ItemPricingCatalog,
} from '../../../api/itemPricingApi'
import type { MonitoringItemDraft } from '../../../lib/createOrder/types'
import type { ItemQuoteState } from '../hooks/useItemQuote'
import { footprintFromVertices } from '../../../lib/createOrder/footprint'
import { QuotationPanel } from './QuotationPanel'

beforeEach(() => setLanguage('vi'))
afterEach(() => act(() => setLanguage('vi')))

// Fixture figures only; the component must render whatever the catalog/preview say.
const catalog: ItemPricingCatalog = {
  configVersion: 3,
  currency: 'VND',
  parameters: {
    deployFee: 123000,
    areaFreeHa: 2.5,
    areaStepHa: 4,
    areaStepPrice: 77000,
    heightFreeM: 6,
    heightPricePerM: 8800,
    heightMaxM: 90,
    photoPrice: 5500,
    photoMin: 3,
    clipPrice: 12000,
    clipBlockSeconds: 45,
    clipBlockPrice: 3300,
  },
  observationTypes: [],
  difficultyLevels: [],
}

const breakdown: ItemPricingBreakdown = {
  configVersion: 3,
  currency: 'VND',
  lines: [
    { code: 'DEPLOY', labelVi: 'Phí triển khai', labelEn: 'Deployment fee', spec: 'Tính một lần', quantity: 1, unit: 'lần', unitPrice: 123000, amount: 123000, level: 'ORDER', itemIndex: null },
    { code: 'AREA_SURCHARGE', labelVi: 'Phụ phí diện tích', labelEn: 'Area surcharge', spec: '', quantity: 2, unit: 'bậc', unitPrice: 77000, amount: 154000, level: 'ORDER', itemIndex: null },
    { code: 'ITEM_BASE', labelVi: 'Giá cơ bản: Cột', labelEn: 'Base price: Pole', spec: 'Cột', quantity: 1, unit: 'hạng mục', unitPrice: 500000, amount: 500000, level: 'ITEM', itemIndex: 1 },
    { code: 'PHOTOS', labelVi: 'Ảnh chụp', labelEn: 'Photos', spec: '3 ảnh', quantity: 3, unit: 'ảnh', unitPrice: 5500, amount: 16500, level: 'ITEM', itemIndex: 1 },
  ],
  orderLevelSubtotal: 277000,
  itemSubtotals: [{ itemIndex: 1, subtotal: 516500 }],
  subtotalBeforeVat: 793500,
  vatConfirmed: false,
  vatNoteVi: 'Giá chưa bao gồm VAT; VAT chưa được xác nhận.',
  vatNoteEn: 'Price excludes VAT; VAT is not confirmed.',
}

const items: MonitoringItemDraft[] = [
  {
    id: 'a',
    name: 'Cột điện A',
    observationTypeCode: 'TOWER',
    heightM: 10,
    pin: [106, 10],
    footprint: null,
    monitoringDescription: 'Chụp sứ cách điện',
    referenceImageUrl: '',
    photoCount: 3,
    clips: [{ seconds: 20, description: '' }, { seconds: 40, description: '' }],
  },
]

function quote(patch: Partial<ItemQuoteState> = {}): ItemQuoteState {
  return {
    status: 'ready',
    breakdown,
    areaHa: 12.3456,
    itemIds: ['a'],
    footprintAreaM2ById: {},
    error: undefined,
    retry: vi.fn(),
    ...patch,
  }
}

function renderPanel(q: ItemQuoteState, extra: { hasArea?: boolean; variant?: 'full' | 'compact' } = {}) {
  return render(
    <QuotationPanel quote={q} items={items} catalog={catalog} hasArea={extra.hasArea ?? true} variant={extra.variant} />,
  )
}

describe('QuotationPanel', () => {
  it('renders the table with order rows tagged, an item group, subtotal and unconfirmed VAT', () => {
    renderPanel(quote())
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Hạng mục', 'Quy cách', 'Số lượng', 'ĐVT', 'Đơn giá', 'Thành tiền',
    ])
    expect(within(table).getAllByText('Tính 1 lần / đơn')).toHaveLength(2)
    expect(within(table).getByText('Cột điện A')).toBeInTheDocument() // item group header uses the draft name
    expect(within(table).getByText('Tạm tính hạng mục').closest('tr')).toHaveTextContent('516.500')
    expect(within(table).getByText('Tạm tính trước VAT').closest('tr')).toHaveTextContent('793.500')
    expect(within(table).getByText('Chưa xác nhận')).toBeInTheDocument()
    expect(screen.getByText('Giá chưa bao gồm VAT; VAT chưa được xác nhận.')).toBeInTheDocument()
  })

  it('shows the server-returned priced area, not a client estimate', () => {
    renderPanel(quote())
    expect(screen.getByText('Diện tích tính giá: 12,3456 ha (do hệ thống tính)')).toBeInTheDocument()
  })

  it('omits the priced area until the server has returned one', () => {
    renderPanel(quote({ areaHa: null }))
    expect(screen.queryByText(/Diện tích tính giá/)).not.toBeInTheDocument()
  })

  it('lists deliverables per item with photos, clips in seconds and the description', () => {
    renderPanel(quote())
    const section = screen.getByText('Sản phẩm bàn giao').parentElement!
    expect(within(section).getByText('3 ảnh')).toBeInTheDocument()
    expect(within(section).getByText('2 video clip (20 giây, 40 giây)')).toBeInTheDocument()
    expect(within(section).getByText('Chụp sứ cách điện')).toBeInTheDocument()
  })

  it('lists the footprint area as reference only: server value first, local measurement as fallback, never priced', () => {
    const footprint = footprintFromVertices([
      [106.0, 10.0],
      [106.0002, 10.0],
      [106.0002, 10.0002],
    ])
    const withFootprint = [{ ...items[0], footprint }]
    const { rerender } = render(
      <QuotationPanel
        quote={quote({ footprintAreaM2ById: { a: 12_500 } })}
        items={withFootprint}
        catalog={catalog}
        hasArea
      />,
    )
    const section = screen.getByText('Sản phẩm bàn giao').parentElement!
    expect(within(section).getByText('Diện tích vùng khoanh: 1,25 ha (tham khảo, không tính giá)')).toBeInTheDocument()
    rerender(<QuotationPanel quote={quote()} items={withFootprint} catalog={catalog} hasArea />)
    expect(within(screen.getByText('Sản phẩm bàn giao').parentElement!).getByText(/Diện tích vùng khoanh: \d+ m² \(tham khảo, không tính giá\)/)).toBeInTheDocument()
    // The footprint never adds a priced row.
    expect(within(screen.getByRole('table')).queryByText(/khoanh/i)).toBeNull()
    rerender(<QuotationPanel quote={quote()} items={items} catalog={catalog} hasArea />)
    expect(screen.queryByText(/Diện tích vùng khoanh:/)).toBeNull()
  })

  it('explains the cost using only catalog parameters, plus the no-hidden-cost promise', () => {
    renderPanel(quote())
    expect(screen.getByText(/Phí triển khai 123\.000/)).toBeInTheDocument()
    expect(screen.getByText(/miễn phí đến 2,5 ha; phần vượt tính 77\.000/)).toBeInTheDocument()
    expect(screen.getByText(/miễn phí đến 6 m; phần vượt tính 8\.800/)).toBeInTheDocument()
    expect(screen.getByText(/tối đa 90 m/)).toBeInTheDocument()
    expect(screen.getByText(/5\.500.* mỗi ảnh, tối thiểu 3 ảnh/)).toBeInTheDocument()
    expect(screen.getByText(/12\.000.* mỗi clip, cộng 3\.300.* cho mỗi 45 giây/)).toBeInTheDocument()
    expect(screen.getByText(/Quản lý có thể điều chỉnh mức độ khó/)).toBeInTheDocument()
    expect(screen.getByText(/xác nhận\./, { selector: 'li' })).toBeInTheDocument()
    expect(screen.getByText('Không có chi phí ẩn')).toBeInTheDocument()
    expect(screen.getByText(/lỗi thuộc về công ty.*thời tiết xấu.*chụp thêm/)).toBeInTheDocument()
  })

  it('adds the final-amount note on the review (compact) variant only', () => {
    const { unmount } = renderPanel(quote(), { variant: 'compact' })
    expect(screen.getByText(/Số tiền cuối cùng do hệ thống xác nhận khi gửi/)).toBeInTheDocument()
    unmount()
    renderPanel(quote())
    expect(screen.queryByText(/Số tiền cuối cùng do hệ thống xác nhận khi gửi/)).toBeNull()
  })

  it('omits the explanation in the compact variant', () => {
    renderPanel(quote(), { variant: 'compact' })
    expect(screen.queryByText('Cách tính chi phí')).toBeNull()
  })

  it('shows empty, no-area, loading and error states', () => {
    const { rerender } = renderPanel(quote({ status: 'idle', breakdown: null, itemIds: [] }))
    expect(screen.getByText(/Thêm item, chọn loại quan sát và nhập chiều cao/)).toBeInTheDocument()
    rerender(<QuotationPanel quote={quote({ status: 'idle', breakdown: null })} items={[]} catalog={catalog} hasArea={false} />)
    expect(screen.getByText('Cần có khu vực giám sát hợp lệ để tính giá.')).toBeInTheDocument()
    rerender(<QuotationPanel quote={quote({ status: 'loading', breakdown: null })} items={items} catalog={catalog} hasArea />)
    expect(screen.getAllByText('Đang tính giá...').length).toBeGreaterThan(0)
    const retry = vi.fn()
    rerender(<QuotationPanel quote={quote({ status: 'error', breakdown: null, retry })} items={items} catalog={catalog} hasArea />)
    expect(screen.getByRole('alert')).toHaveTextContent('Không tính được báo giá lúc này.')
    screen.getByRole('button', { name: /Thử lại/ }).click()
    expect(retry).toHaveBeenCalled()
  })

  it('keeps the previous quotation visible and marks it updating while re-pricing', () => {
    renderPanel(quote({ status: 'loading' }))
    expect(screen.getByText('Đang cập nhật...')).toBeInTheDocument()
    expect(screen.getByText('Tạm tính trước VAT')).toBeInTheDocument()
  })

  it('never presents an old total as current: error and loading show the stale badge and a blank subtotal', () => {
    const { rerender } = renderPanel(quote({ status: 'error', error: new Error('boom') }))
    expect(screen.getByText('Báo giá chưa cập nhật')).toBeInTheDocument()
    expect(document.querySelector('.iq-quote__body')).toHaveClass('is-stale')
    expect(screen.getByText('Tạm tính trước VAT').closest('tr')).not.toHaveTextContent('793.500')
    rerender(<QuotationPanel quote={quote({ status: 'loading' })} items={items} catalog={catalog} hasArea />)
    expect(screen.getByText('Báo giá chưa cập nhật')).toBeInTheDocument()
    expect(screen.getByText('Tạm tính trước VAT').closest('tr')).not.toHaveTextContent('793.500')
    rerender(<QuotationPanel quote={quote()} items={items} catalog={catalog} hasArea />)
    expect(screen.queryByText('Báo giá chưa cập nhật')).not.toBeInTheDocument()
    expect(screen.getByText('Tạm tính trước VAT').closest('tr')).toHaveTextContent('793.500')
  })

  it('switches labels to English but keeps vi-VN money formatting', () => {
    renderPanel(quote())
    act(() => setLanguage('en'))
    expect(screen.getAllByText('Charged once / order')).toHaveLength(2)
    expect(screen.getByText('Subtotal before VAT').closest('tr')).toHaveTextContent('793.500')
    expect(screen.getByText('Not confirmed')).toBeInTheDocument()
    expect(screen.getByText('No hidden costs')).toBeInTheDocument()
  })
})

describe('QuotationPanel clip descriptions', () => {
  it('lists what each described clip will film under the deliverables', () => {
    const described = [{ ...items[0], clips: [{ seconds: 20, description: '' }, { seconds: 40, description: 'quay toàn cảnh mái' }] }]
    render(<QuotationPanel quote={quote()} items={described} catalog={catalog} hasArea />)
    expect(screen.getByText('Clip 2 (40 giây): quay toàn cảnh mái')).toBeInTheDocument()
    expect(screen.queryByText(/Clip 1 \(/)).not.toBeInTheDocument()
  })
})
