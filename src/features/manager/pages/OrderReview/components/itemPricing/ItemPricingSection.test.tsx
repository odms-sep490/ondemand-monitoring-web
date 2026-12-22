import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import { ApiError } from '../../../../../../shared/api/httpClient'
import { setLanguage } from '../../../../../../shared/i18n'
import { ordersApi } from '../../../../api/ordersApi'
import type {
  ItemPricingInfo,
  MonitoringItemInfo,
} from '../../../../types/itemPricing'
import type { OrderDetail } from '../../../../types/orders'
import { ItemPricingSection } from './ItemPricingSection'

const item = (over: Partial<MonitoringItemInfo> = {}): MonitoringItemInfo => ({
  id: 'item-1',
  index: 1,
  name: 'Mái nhà kho',
  observationTypeCode: 'ROOF',
  heightM: 12,
  pinLatitude: 10.6,
  pinLongitude: 106.7,
  footprint: null,
  footprintAreaM2: 450,
  monitoringDescription: null,
  referenceImageUrl: null,
  photoCount: 5,
  clipSeconds: [30],
  difficultyCode: 'BASIC',
  difficultyReason: null,
  lines: [],
  subtotal: 300_000,
  ...over,
})

const pricing = (total: number, itemSubtotal = 300_000): ItemPricingInfo => ({
  configVersion: 3,
  currency: 'VND',
  total,
  breakdown: {
    configVersion: 3,
    currency: 'VND',
    areaHa: 1.2,
    lines: [
      { code: 'DEPLOY', labelVi: 'Phí triển khai', labelEn: 'Deployment fee', spec: null, quantity: 1, unit: 'đơn', unitPrice: 500_000, amount: 500_000, level: 'ORDER', itemIndex: null },
      { code: 'ITEM_BASE', labelVi: 'Giá cơ bản: Mái', labelEn: 'Base price: Roof', spec: null, quantity: 1, unit: 'hạng mục', unitPrice: itemSubtotal, amount: itemSubtotal, level: 'ITEM', itemIndex: 1 },
    ],
    orderLevelSubtotal: 500_000,
    itemSubtotals: [{ itemIndex: 1, observationTypeCode: 'ROOF', subtotal: itemSubtotal }],
    subtotalBeforeVat: total,
    vatConfirmed: false,
    vatNoteVi: null,
    vatNoteEn: null,
  },
})

const order = (over: Partial<OrderDetail> = {}) =>
  ({
    id: 'order-1',
    status: 'UNDER_REVIEW',
    monitoringArea: { name: 'Kho A', polygon: null, areaHa: 1.2 },
    monitoringItems: [item()],
    itemPricing: pricing(800_000),
    ...over,
  }) as OrderDetail

const levels = [
  { code: 'BASIC', nameVi: 'Cơ bản', nameEn: 'Basic', coefficient: 1 },
  { code: 'HARD', nameVi: 'Khó', nameEn: 'Hard', coefficient: 1.5 },
]

describe('ItemPricingSection', () => {
  beforeEach(() => {
    setLanguage('vi')
    vi.spyOn(ordersApi, 'getDifficultyLevels').mockResolvedValue(levels)
  })
  afterEach(() => vi.restoreAllMocks())

  it('lists items with footprint area as reference and shows the breakdown total', async () => {
    render(<ItemPricingSection order={order()} />)
    expect(await screen.findByText('Mái nhà kho')).toBeInTheDocument()
    expect(screen.getByText('450 m²')).toBeInTheDocument()
    expect(screen.getByText('5 ảnh · 1 clip')).toBeInTheDocument()
    expect(screen.getByText('Chi phí theo đơn hàng')).toBeInTheDocument()
    expect(within(screen.getByTestId('item-pricing-total')).getByText(/800\.000/)).toBeInTheDocument()
  })

  it('requires a reason for a non-BASIC level and does not call the API without it', async () => {
    const save = vi.spyOn(ordersApi, 'setItemDifficulty')
    render(<ItemPricingSection order={order()} />)
    fireEvent.click(await screen.findByRole('button', { name: /Đặt độ khó/ }))
    fireEvent.change(await screen.findByLabelText('Mức độ khó'), { target: { value: 'HARD' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu độ khó' }))
    expect(await screen.findByText(/Cần nhập lý do/)).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })

  it('saves the difficulty and updates the item subtotal and the total from the response', async () => {
    const save = vi.spyOn(ordersApi, 'setItemDifficulty').mockResolvedValue({
      items: [item({ difficultyCode: 'HARD', difficultyReason: 'mái dốc', subtotal: 450_000 })],
      pricing: pricing(950_000, 450_000),
    })
    const onChanged = vi.fn()
    render(<ItemPricingSection order={order()} onPricingChanged={onChanged} />)
    fireEvent.click(await screen.findByRole('button', { name: /Đặt độ khó/ }))
    fireEvent.change(await screen.findByLabelText('Mức độ khó'), { target: { value: 'HARD' } })
    fireEvent.change(screen.getByLabelText(/Lý do/), { target: { value: 'mái dốc' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu độ khó' }))
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith('order-1', 'item-1', { difficultyCode: 'HARD', reason: 'mái dốc' }),
    )
    expect(within(await screen.findByTestId('item-pricing-total')).getByText(/950\.000/)).toBeInTheDocument()
    expect(screen.getAllByText(/450\.000/).length).toBeGreaterThan(0)
    expect(screen.getByText('Khó')).toBeInTheDocument()
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('shows a clear lock message on 409 ORDER_ITEM_PRICING_LOCKED and disables saving', async () => {
    vi.spyOn(ordersApi, 'setItemDifficulty').mockRejectedValue(
      new ApiError('locked', { status: 409, code: 'ORDER_ITEM_PRICING_LOCKED', method: 'PUT', path: '/x' }),
    )
    render(<ItemPricingSection order={order()} />)
    fireEvent.click(await screen.findByRole('button', { name: /Đặt độ khó/ }))
    fireEvent.change(await screen.findByLabelText('Mức độ khó'), { target: { value: 'HARD' } })
    fireEvent.change(screen.getByLabelText(/Lý do/), { target: { value: 'mái dốc' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu độ khó' }))
    const alerts = await screen.findAllByRole('alert')
    expect(alerts.some((a) => /đã được duyệt hoặc gửi cho khách hàng/.test(a.textContent ?? ''))).toBe(true)
    expect(screen.queryByRole('button', { name: /Đặt độ khó/ })).not.toBeInTheDocument()
  })

  it('falls back to a code field when the catalog is forbidden for the manager', async () => {
    vi.spyOn(ordersApi, 'getDifficultyLevels').mockRejectedValue(
      new ApiError('forbidden', { status: 403, method: 'GET', path: '/x' }),
    )
    render(<ItemPricingSection order={order()} />)
    fireEvent.click(await screen.findByRole('button', { name: /Đặt độ khó/ }))
    expect(await screen.findByLabelText('Mã mức độ khó')).toBeInTheDocument()
    expect(await screen.findByText(/chưa được cấp quyền đọc danh mục/)).toBeInTheDocument()
  })

  it('hides the edit control once the order is past review', async () => {
    render(<ItemPricingSection order={order({ status: 'APPROVED' })} />)
    expect(await screen.findByText('Mái nhà kho')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Đặt độ khó/ })).not.toBeInTheDocument()
  })

  it('renders English labels', async () => {
    setLanguage('en')
    render(<ItemPricingSection order={order()} />)
    expect(await screen.findByText('Monitoring items & quote')).toBeInTheDocument()
    expect(screen.getByText('Deployment fee')).toBeInTheDocument()
  })

  it('renders nothing for a legacy order without item pricing', () => {
    const { container } = render(<ItemPricingSection order={order({ itemPricing: null })} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('ItemPricingSection clip descriptions', () => {
  beforeEach(() => {
    setLanguage('vi')
    vi.spyOn(ordersApi, 'getDifficultyLevels').mockResolvedValue(levels)
  })
  afterEach(() => vi.restoreAllMocks())

  it('tells the manager what each clip should film', async () => {
    const described = item({ clips: [{ seconds: 30, description: 'quay toàn cảnh mái' }] })
    render(<ItemPricingSection order={order({ monitoringItems: [described] })} />)
    expect(await screen.findByText('Clip 1 (30 giây): quay toàn cảnh mái')).toBeInTheDocument()
  })
})
