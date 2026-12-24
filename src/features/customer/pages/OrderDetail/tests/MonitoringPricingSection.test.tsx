import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../../../../shared/api/httpClient'
import { setLanguage } from '../../../../../shared/i18n'
import { customerApi } from '../../../api/customerApi'
import { itemPricingApi, type ItemPricingCatalog } from '../../../api/itemPricingApi'
import type { OrderDetailView } from '../../../lib/orders/types'
import { MonitoringPricingSection } from '../components/MonitoringPricingSection'
import { ReviewNotice } from '../components/ReviewNotice'

// The map needs a real canvas; the editor flow only needs the item form around it.
vi.mock('../../CreateOrder/components/MonitoringAreaMap', () => ({ MonitoringAreaMap: () => null }))

const polygon = {
  type: 'Polygon' as const,
  coordinates: [[[106.7, 10.7], [106.71, 10.7], [106.71, 10.71], [106.7, 10.71], [106.7, 10.7]] as [number, number][]],
}

const catalog = {
  configVersion: 2,
  currency: 'VND',
  parameters: { heightMaxM: 120, heightFreeM: 10, heightPricePerM: 1, photoMin: 1, photoPrice: 1, clipPrice: 1, clipBlockSeconds: 30, clipBlockPrice: 1, deployFee: 1, areaFreeHa: 1, areaStepHa: 1, areaStepPrice: 1 },
  observationTypes: [{ code: 'ROOF', nameVi: 'Mái nhà', nameEn: 'Roof', basePrice: 1000 }],
  difficultyLevels: [{ code: 'HARD', nameVi: 'Khó', nameEn: 'Hard', coefficient: 2 }],
} as ItemPricingCatalog

const order = {
  id: 'o-1',
  latitude: 10.705,
  longitude: 106.705,
  address: 'Khu A',
  monitoringArea: { name: 'Khu A', polygon, areaHa: 1.2 },
  monitoringItems: [
    { id: 'srv-1', index: 1, name: 'Mái kho', observationTypeCode: 'ROOF', heightM: 8, pinLatitude: 10.705, pinLongitude: 106.705, footprint: null, footprintAreaM2: null, monitoringDescription: 'Kiểm tra mái', referenceImageUrl: null, photoCount: 2, photos: [{ id: 'p1', description: 'Mái Bắc' }, { id: 'p2', description: 'Mái Nam' }], clipSeconds: [], difficultyCode: 'HARD', difficultyReason: 'Nhiều vật cản', lines: [], subtotal: 1000 },
  ],
  itemPricing: {
    configVersion: 2,
    currency: 'VND',
    total: 1234000,
    breakdown: { configVersion: 2, currency: 'VND', lines: [], orderLevelSubtotal: 0, itemSubtotals: [], subtotalBeforeVat: 1234000, vatConfirmed: false },
  },
} as unknown as OrderDetailView

beforeEach(() => {
  setLanguage('vi')
  vi.spyOn(itemPricingApi, 'catalog').mockResolvedValue(catalog)
  vi.spyOn(itemPricingApi, 'preview').mockReturnValue(new Promise(() => {}))
})
afterEach(() => vi.restoreAllMocks())

async function openEditor() {
  fireEvent.click(screen.getByRole('button', { name: 'Chỉnh sửa khu vực & hạng mục' }))
  const save = await screen.findByRole('button', { name: 'Lưu thay đổi' })
  await waitFor(() => expect(save).toBeEnabled())
  return save
}

describe('MonitoringPricingSection', () => {
  it('shows the difficulty, the manager reason and the stored total', async () => {
    render(<MonitoringPricingSection order={order} locked={false} onUpdated={vi.fn()} />)
    expect(await screen.findByText('Độ khó: Khó')).toBeInTheDocument()
    expect(screen.getByText(/Nhiều vật cản/)).toBeInTheDocument()
    expect(screen.getByText(/1\.234\.000/)).toBeInTheDocument()
  })

  it('prefills the editor, saves with the item ids and shows the new total', async () => {
    const put = vi.spyOn(customerApi, 'updateOrderMonitoring').mockResolvedValue({
      itemPricing: { ...order.itemPricing!, total: 2000000 },
    } as never)
    const onUpdated = vi.fn()
    render(<MonitoringPricingSection order={order} locked={false} onUpdated={onUpdated} />)
    const save = await openEditor()
    expect(screen.getByDisplayValue('Mái kho')).toBeInTheDocument()
    expect(screen.getByText('Ước tính.')).toBeInTheDocument()
    fireEvent.click(save)
    expect(await screen.findByText(/Tổng mới: 2\.000\.000/)).toBeInTheDocument()
    expect(put).toHaveBeenCalledWith('o-1', {
      monitoringArea: { name: 'Khu A', polygon },
      monitoringItems: [expect.objectContaining({ id: 'srv-1', name: 'Mái kho', observationTypeCode: 'ROOF', heightM: 8, photoCount: 2 })],
    })
    expect(onUpdated).toHaveBeenCalled()
  })

  it('shows the 409 message and hint, then hides editing', async () => {
    vi.spyOn(customerApi, 'updateOrderMonitoring').mockRejectedValue(
      new ApiError('Thay đổi qua báo giá bổ sung.', { status: 409, code: 'ORDER_ITEM_PRICING_LOCKED', method: 'PUT', path: '/x' }),
    )
    render(<MonitoringPricingSection order={order} locked={false} onUpdated={vi.fn()} />)
    const save = await openEditor()
    fireEvent.click(save)
    expect(await screen.findByRole('alert')).toHaveTextContent('Thay đổi qua báo giá bổ sung.')
    expect(screen.getByRole('alert')).toHaveTextContent('yêu cầu báo giá bổ sung')
    expect(save).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Hủy chỉnh sửa' }))
    expect(screen.queryByRole('button', { name: 'Chỉnh sửa khu vực & hạng mục' })).not.toBeInTheDocument()
  })

  it('opens the estimated invoice for the stored breakdown', async () => {
    render(<MonitoringPricingSection order={order} locked onUpdated={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Xem hoá đơn tạm tính' }))
    expect(await screen.findByRole('heading', { name: 'Hoá đơn tạm tính' })).toBeInTheDocument()
    expect(screen.getAllByText(/Không có chi phí ẩn/).length).toBeGreaterThan(0)
  })

  it('hides the edit button when the order is locked', () => {
    render(<MonitoringPricingSection order={order} locked onUpdated={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Chỉnh sửa khu vực & hạng mục' })).not.toBeInTheDocument()
    expect(screen.getByText(/báo giá bổ sung/)).toBeInTheDocument()
  })
})

describe('old location correction on item-based orders', () => {
  const flagged = {
    ...order,
    status: 'NEEDS_INFO',
    requestedUpdateScope: 'LOCATION',
    rejectReason: 'Sai khu vực',
  } as OrderDetailView

  it('points to the item editor instead of the location form', () => {
    const open = vi.fn()
    render(<ReviewNotice order={flagged} onEditMonitoring={open} />)
    fireEvent.click(screen.getByRole('button', { name: 'Mở hạng mục & báo giá' }))
    expect(open).toHaveBeenCalled()
    expect(screen.getByText(/Đơn tính giá theo hạng mục/)).toBeInTheDocument()
  })
})

describe('supplementary work on the order', () => {
  it('marks supplementary items and shows their total', () => {
    const extra = { ...order.monitoringItems![0], id: 'srv-2', index: 2, name: 'Bồn nước', supplementary: true }
    render(
      <MonitoringPricingSection
        order={{ ...order, supplementaryTotal: 500000, monitoringItems: [...order.monitoringItems!, extra] }}
        locked
        onUpdated={vi.fn()}
      />,
    )
    expect(screen.getByText('Bổ sung')).toBeInTheDocument()
    expect(screen.getByText(/500\.000/)).toBeInTheDocument()
  })
})

describe('MonitoringPricingSection clip descriptions', () => {
  it('shows the descriptions of the stored clips', () => {
    const [first] = order.monitoringItems!
    const described = {
      ...order,
      monitoringItems: [{ ...first, clipSeconds: [30], clips: [{ seconds: 30, description: 'quay toàn cảnh mái' }] }],
    }
    render(<MonitoringPricingSection order={described} locked onUpdated={vi.fn()} />)
    expect(screen.getByText('Clip 1 (30 giây): quay toàn cảnh mái')).toBeInTheDocument()
  })
})
