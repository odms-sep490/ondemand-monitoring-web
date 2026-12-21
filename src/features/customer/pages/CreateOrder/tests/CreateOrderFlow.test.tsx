import { orderPolicyApi } from '../../../api/orderPolicyApi'
import { orderPolicyFixture } from '../testFixtures/orderPolicyFixture'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import { resetMockDb } from '../../../../../mocks/db'
import '../../../../../mocks/index'
import { setLanguage } from '../../../../../shared/i18n'
import { CreateOrderPage } from '../CreateOrderPage'
import { customerApi } from '../../../api/customerApi'
import {
  itemPricingApi,
  type ItemPricingCatalog,
  type PreviewRequest,
} from '../../../api/itemPricingApi'
import { CREATE_ORDER_DRAFT_STORAGE_KEY } from '../../../lib/createOrder/draftStorage'
import { ApiError } from '../../../../../shared/api/httpClient'
import type { GeoPosition } from '../../../lib/createOrder/types'

// Leaflet cannot map real pixels in jsdom: the pin map is replaced by a stub that "clicks" a chosen position.
let pinTarget: 'inside' | 'outside' = 'inside'
vi.mock('../components/ItemPinMap', () => ({
  ItemPinMap: (props: {
    area: { coordinates: GeoPosition[][] } | null
    placing: boolean
    onPick: (position: GeoPosition) => void
  }) => {
    const ring = props.area?.coordinates[0] ?? []
    const vertices = ring.slice(0, -1)
    const center: GeoPosition = vertices.length
      ? [
          vertices.reduce((sum, p) => sum + p[0], 0) / vertices.length,
          vertices.reduce((sum, p) => sum + p[1], 0) / vertices.length,
        ]
      : [0, 0]
    const position = (): GeoPosition =>
      pinTarget === 'inside' ? center : [center[0] + 5, center[1] + 5]
    return (
      <button type="button" disabled={!props.placing} onClick={() => props.onPick(position())}>
        stub-map-click
      </button>
    )
  },
}))

// Numbers below are test fixtures only; the app reads every price from the catalog / preview responses.
const catalogFixture: ItemPricingCatalog = {
  configVersion: 7,
  currency: 'VND',
  parameters: {
    deployFee: 111000,
    areaFreeHa: 2,
    areaStepHa: 3,
    areaStepPrice: 222000,
    heightFreeM: 4,
    heightPricePerM: 5000,
    heightMaxM: 60,
    photoPrice: 7000,
    photoMin: 3,
    clipPrice: 9000,
    clipBlockSeconds: 30,
    clipBlockPrice: 4000,
  },
  observationTypes: [
    { code: 'TOWER', nameVi: 'Cột điện', nameEn: 'Power pole', description: 'Quan sát cột', basePrice: 333000 },
    { code: 'ROOF', nameVi: 'Mái nhà', nameEn: 'Roof', description: 'Quan sát mái', basePrice: 444000 },
  ],
  difficultyLevels: [],
  defaultDifficultyCode: 'BASIC',
}
const TOTAL = 987654

function previewFor(request: PreviewRequest) {
  const lines = [
    { code: 'DEPLOY', labelVi: 'Phí triển khai', labelEn: 'Deployment fee', spec: '', quantity: 1, unit: 'lần', unitPrice: 111000, amount: 111000, level: 'ORDER' as const, itemIndex: null },
    ...request.items.flatMap((item, i) => [
      { code: 'ITEM_BASE', labelVi: 'Giá cơ bản', labelEn: 'Base price', spec: item.observationTypeCode, quantity: 1, unit: 'hạng mục', unitPrice: 333000, amount: 333000, level: 'ITEM' as const, itemIndex: i + 1 },
    ]),
  ]
  return {
    configVersion: 7,
    breakdown: {
      configVersion: 7,
      currency: 'VND',
      lines,
      orderLevelSubtotal: 111000,
      itemSubtotals: request.items.map((item, i) => ({ itemIndex: i + 1, observationTypeCode: item.observationTypeCode, subtotal: 333000 })),
      subtotalBeforeVat: TOTAL,
      vatConfirmed: false,
      vatNoteVi: 'Giá chưa bao gồm VAT; VAT chưa được xác nhận.',
      vatNoteEn: 'Price excludes VAT; VAT is not confirmed.',
    },
  }
}

const originalScrollIntoView = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'scrollIntoView',
)

beforeEach(() => {
  pinTarget = 'inside'
  vi.spyOn(orderPolicyApi, 'current').mockResolvedValue(orderPolicyFixture)
  resetMockDb()
  localStorage.removeItem(CREATE_ORDER_DRAFT_STORAGE_KEY)
  vi.spyOn(itemPricingApi, 'catalog').mockResolvedValue(catalogFixture)
  vi.spyOn(itemPricingApi, 'preview').mockImplementation(async (request) => previewFor(request))
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: vi.fn(),
  })
})
afterEach(() => {
  resetMockDb()
  vi.restoreAllMocks()
  if (originalScrollIntoView)
    Object.defineProperty(
      HTMLElement.prototype,
      'scrollIntoView',
      originalScrollIntoView,
    )
  else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
})

const next = (label: string) =>
  fireEvent.click(screen.getByRole('button', { name: `Tiếp tục: ${label}` }))

async function renderWizard() {
  const view = render(<CreateOrderPage />)
  await screen.findByLabelText(/Mục đích chuyến bay/)
  return view
}

/** Step 1 -> step 2 (location). There is no service to pick any more. */
async function fillService() {
  fireEvent.change(await screen.findByLabelText(/Mục đích chuyến bay/), {
    target: { value: 'CONSTRUCTION_MONITORING' },
  })
  next('Vị trí & vùng giám sát')
}

/** Step 3: add one item, drop its pin and fill the required fields. */
async function fillItem() {
  fireEvent.click(await screen.findByRole('button', { name: /Thêm item/ }))
  fireEvent.click(await screen.findByRole('button', { name: 'stub-map-click' }))
  fireEvent.click(await screen.findByRole('radio', { name: /Cột điện/ }))
  fireEvent.change(screen.getByLabelText(/Chiều cao ước tính/), {
    target: { value: '12' },
  })
  fireEvent.change(screen.getByLabelText('Cần giám sát như thế nào?'), {
    target: { value: 'Chụp cận cảnh sứ cách điện' },
  })
}

/** Step 2: confirm the coordinate and draw a four-vertex area. */
async function drawArea(shape: 'Tự vẽ vùng' | 'Đa giác' = 'Tự vẽ vùng') {
  fireEvent.click(screen.getByText('Tọa độ nâng cao'))
  fireEvent.click(
    await screen.findByRole('button', { name: 'Xác nhận tọa độ' }),
  )
  await screen.findByText('Đã chọn')
  fireEvent.click(screen.getByRole('button', { name: shape }))
  const map = screen.getByRole('region', {
    name: 'Bản đồ chọn vị trí và khu vực giám sát',
  })
  Object.defineProperty(map, 'clientWidth', {
    configurable: true,
    value: 800,
  })
  Object.defineProperty(map, 'clientHeight', {
    configurable: true,
    value: 500,
  })
  map.getBoundingClientRect = () => new DOMRect(0, 0, 800, 500)
  fireEvent(window, new Event('resize'))
  await act(async () => {
    await new Promise((resolve) => window.setTimeout(resolve, 50))
  })
  const locationMarker = map.querySelector('.co-area-location-marker') as
    (HTMLElement & { _leaflet_pos?: { x: number; y: number } }) | null
  const center = locationMarker?._leaflet_pos ?? { x: 400, y: 250 }
  for (const [x, y] of [
    [center.x - 120, center.y - 75],
    [center.x + 120, center.y - 75],
    [center.x + 120, center.y + 75],
    [center.x - 120, center.y + 75],
  ]) {
    fireEvent.click(map, { clientX: x, clientY: y })
  }
  const firstHandle = map.querySelector('.co-area-handle')
  if (firstHandle) fireEvent.click(firstHandle)
  await waitFor(() =>
    expect(screen.getByText('Số đỉnh').parentElement).toHaveTextContent('4'),
  )
}

async function fillLocation(shape: 'Tự vẽ vùng' | 'Đa giác' = 'Tự vẽ vùng') {
  await drawArea(shape)
  next('Hạng mục & báo giá')
  await fillItem()
  const forward = await screen.findByRole('button', {
    name: 'Tiếp tục: Chi tiết & quyền giám sát',
  })
  await waitFor(() => expect(itemPricingApi.preview).toHaveBeenCalled())
  fireEvent.click(forward)
  fireEvent.change(screen.getByLabelText(/Người liên hệ/), {
    target: { value: 'An' },
  })
  fireEvent.change(screen.getByLabelText(/Số điện thoại/), {
    target: { value: '0901234567' },
  })
  fireEvent.change(screen.getByLabelText(/Điều kiện ra vào/), {
    target: { value: 'Cổng chính' },
  })
  fireEvent.click(screen.getByLabelText('Chủ sở hữu'))
  fireEvent.click(
    screen.getByLabelText(/Tôi xác nhận mình có quyền yêu cầu giám sát/),
  )
  next('Thời gian')
  // The customer picks the time window; nothing is chosen for them.
  const time = (await screen.findByLabelText(/Khung giờ/)) as HTMLSelectElement
  await waitFor(() => expect(time.options.length).toBeGreaterThan(1))
  expect(time.value).toBe('')
  fireEvent.change(time, { target: { value: time.options[1].value } })
}

describe('CreateOrderPage wizard', () => {
  it('shows only the request purpose on step 1: no service picker', async () => {
    await renderWizard()
    expect(screen.getByLabelText(/Mục đích chuyến bay/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Giám sát công trình/ })).toBeNull()
    expect(screen.queryByText('Chọn dịch vụ giám sát.')).toBeNull()
  })

  it('continues to the map step with the first active service picked silently', async () => {
    await renderWizard()
    await fillService()
    expect(
      await screen.findByRole('region', {
        name: 'Bản đồ chọn vị trí và khu vực giám sát',
      }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Chọn dịch vụ giám sát.')).not.toBeInTheDocument()
    expect(screen.getByLabelText(/Địa chỉ hoặc khu vực/)).toBeInTheDocument()
  })

  it('shows the shared map and requires a confirmed location and coverage area', async () => {
    await renderWizard()
    await fillService()
    expect(
      await screen.findByRole('region', {
        name: 'Bản đồ chọn vị trí và khu vực giám sát',
      }),
    ).toBeInTheDocument()
    next('Hạng mục & báo giá')
    expect(
      await screen.findByText(
        'Xác nhận lại vị trí để đồng bộ địa chỉ, tọa độ và điểm trên bản đồ.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByLabelText(/Địa chỉ hoặc khu vực/)).toBeInTheDocument()
  })

  it('blocks continuing from the items step until an item is valid', async () => {
    await renderWizard()
    await fillService()
    await drawArea()
    next('Hạng mục & báo giá')
    await screen.findByRole('button', { name: /Thêm item/ })
    expect(screen.getByText(/Chưa có item nào/)).toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', { name: 'Tiếp tục: Chi tiết & quyền giám sát' }),
    )
    expect((await screen.findAllByText(/Thêm ít nhất một item hợp lệ/)).length).toBeGreaterThan(0)
    expect(screen.queryByLabelText(/Người liên hệ/)).toBeNull()
  })

  it('rejects a pin placed outside the monitoring area and keeps placing', async () => {
    pinTarget = 'outside'
    await renderWizard()
    await fillService()
    await drawArea()
    next('Hạng mục & báo giá')
    fireEvent.click(await screen.findByRole('button', { name: /Thêm item/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'stub-map-click' }))
    expect(await screen.findByText('Vị trí bấm nằm ngoài khu vực giám sát.')).toBeInTheDocument()
    expect(screen.queryByText(/^Ghim:/)).toBeNull()
    pinTarget = 'inside'
    fireEvent.click(screen.getByRole('button', { name: 'stub-map-click' }))
    expect(await screen.findByText(/^Ghim:/)).toBeInTheDocument()
  })

  it('prices live through the preview API and explains every cost from the catalog', async () => {
    await renderWizard()
    await fillService()
    await drawArea()
    next('Hạng mục & báo giá')
    await fillItem()
    const quote = await screen.findByRole('region', { name: 'Báo giá tạm tính' })
    await within(quote).findByText(/987\.654/)
    expect(within(quote).getByText('Tính 1 lần / đơn')).toBeInTheDocument()
    expect(within(quote).getByText('Tạm tính trước VAT')).toBeInTheDocument()
    expect(within(quote).getByText('Chưa xác nhận')).toBeInTheDocument()
    expect(within(quote).getByText('Sản phẩm bàn giao')).toBeInTheDocument()
    expect(within(quote).getByText('Cách tính chi phí')).toBeInTheDocument()
    // Explanation figures come from the catalog fixture, not from literals in the app.
    expect(within(quote).getByText(/Phí triển khai 111\.000/)).toBeInTheDocument()
    expect(within(quote).getByText('Không có chi phí ẩn')).toBeInTheDocument()
    const request = vi.mocked(itemPricingApi.preview).mock.calls.at(-1)![0]
    expect(request.items).toEqual([
      { observationTypeCode: 'TOWER', heightM: 12, photoCount: 3, clipSeconds: [] },
    ])
    expect(request.areaHa).toBeGreaterThan(0)
  })

  it('shows an error with retry when the quotation cannot be calculated', async () => {
    vi.mocked(itemPricingApi.preview).mockRejectedValue(new Error('boom'))
    await renderWizard()
    await fillService()
    await drawArea()
    next('Hạng mục & báo giá')
    await fillItem()
    expect(await screen.findByText('Không tính được báo giá lúc này.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Thử lại/ })).toBeInTheDocument()
  })

  it('continues from the items step to schedule with a valid item', async () => {
    await renderWizard()
    await fillService()
    await fillLocation()
    expect(await screen.findByLabelText(/Ngày sớm nhất/)).toBeInTheDocument()
  })

  it('draws a suggested polygon by tapping points and closing the first point', async () => {
    await renderWizard()
    await fillService()
    await fillLocation('Đa giác')
    expect(await screen.findByLabelText(/Ngày sớm nhất/)).toBeInTheDocument()
  })

  it('walks through all steps and submits monitoringArea and monitoringItems without totals', async () => {
    const create = vi.spyOn(customerApi, 'createOrder')
    await renderWizard()
    await fillService()
    await fillLocation()

    next('Kết quả bàn giao & xác nhận')
    await waitFor(() =>
      expect(screen.queryByText(/Đang tải kết quả bàn giao/)).toBeNull(),
    )
    await waitFor(() => expect(screen.getByLabelText(/Tôi xác nhận mục đích giám sát/)).not.toBeDisabled())
    fireEvent.click(screen.getByLabelText(/Tôi xác nhận mục đích giám sát/))

    expect(
      await screen.findByRole('heading', { name: 'Rà soát yêu cầu' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Gửi yêu cầu giám sát?')
    expect(dialog).toHaveTextContent('987.654')
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gửi' }))

    expect(await screen.findByText('Đã tạo yêu cầu')).toBeInTheDocument()
    const payload = create.mock.calls[0][0] as unknown as Record<string, unknown>
    expect(payload.monitoringArea).toMatchObject({ polygon: { type: 'Polygon' } })
    expect(payload.monitoringItems).toEqual([
      expect.objectContaining({
        observationTypeCode: 'TOWER',
        heightM: 12,
        photoCount: 3,
        clipSeconds: [],
        monitoringDescription: 'Chụp cận cảnh sứ cách điện',
        pinLatitude: expect.any(Number),
        pinLongitude: expect.any(Number),
      }),
    ])
    expect(payload).not.toHaveProperty('checklistItems')
    const serialized = JSON.stringify(payload)
    expect(serialized).not.toMatch(/total|subtotal|unitPrice|amount/i)
    expect(
      window.localStorage.getItem('odm.customer.createOrderDraft.v2'),
    ).toBeNull()
  }, 45_000)

  /** Fills the whole wizard up to the confirm dialog. */
  async function openConfirmDialog() {
    await renderWizard()
    await fillService()
    await fillLocation()
    next('Kết quả bàn giao & xác nhận')
    await waitFor(() =>
      expect(screen.queryByText(/Đang tải kết quả bàn giao/)).toBeNull(),
    )
    await waitFor(() => expect(screen.getByLabelText(/Tôi xác nhận mục đích giám sát/)).not.toBeDisabled())
    fireEvent.click(screen.getByLabelText(/Tôi xác nhận mục đích giám sát/))
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }))
    await screen.findByRole('dialog')
  }

  it('shows stale recovery after creation fails, without auto retry', async () => {
    const create = vi.spyOn(customerApi, 'createOrder').mockRejectedValue(
      new ApiError('internal detail', {
        status: 409,
        code: 'ORDER_CHECKLIST_TEMPLATE_CHANGED',
        method: 'POST',
        path: '/api/orders',
      }),
    )
    await openConfirmDialog()
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gửi' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(screen.queryByText('internal detail')).not.toBeInTheDocument()
    expect(create).toHaveBeenCalledTimes(1)
  }, 45_000)

  it('shows the API error inside the dialog and stays on the form', async () => {
    vi.spyOn(customerApi, 'createOrder').mockRejectedValue(
      new Error('Vùng bị từ chối'),
    )
    await openConfirmDialog()
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gửi' }))
    expect(
      await screen.findByText('Không thể gửi yêu cầu. Vui lòng thử lại.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Vùng bị từ chối')).not.toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  }, 45_000)

  it('routes a backend preferredDateFrom error back to the schedule field', async () => {
    vi.spyOn(customerApi, 'createOrder').mockRejectedValueOnce(
      new ApiError(
        'preferredDateFrom must be at least 7 days after the request date',
        { status: 400, method: 'POST', path: '/api/orders' },
      ),
    )
    await renderWizard()
    await fillService()
    await fillLocation()
    next('Kết quả bàn giao & xác nhận')
    await waitFor(() =>
      expect(screen.queryByText(/Đang tải kết quả bàn giao/)).toBeNull(),
    )
    await waitFor(() => expect(screen.getByLabelText(/Tôi xác nhận mục đích giám sát/)).not.toBeDisabled())
    fireEvent.click(screen.getByLabelText(/Tôi xác nhận mục đích giám sát/))
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }))
    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gửi' }))

    expect(
      await screen.findByText(
        'Ngày bay đã chọn quá sớm. Vui lòng chọn ngày từ mốc đặt lịch tối thiểu của hệ thống.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByLabelText(/Ngày sớm nhất/)).toHaveFocus(),
    )
  }, 45_000)

  it('asks the customer to choose a time window instead of picking one for them', async () => {
    await renderWizard()
    await fillService()
    await fillLocation()
    const time = screen.getByLabelText(/Khung giờ/) as HTMLSelectElement
    fireEvent.change(time, { target: { value: '' } })
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Tiếp tục: Kết quả bàn giao & xác nhận',
      }),
    )
    expect(await screen.findByText('Chọn khung giờ.')).toBeInTheDocument()
    expect(screen.queryByText('Kết quả bàn giao')).toBeNull()
  })

  it('blocks submit until the terms and security commitment are accepted', async () => {
    await renderWizard()
    await fillService()
    await fillLocation()
    next('Kết quả bàn giao & xác nhận')
    await waitFor(() =>
      expect(screen.queryByText(/Đang tải kết quả bàn giao/)).toBeNull(),
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Gửi yêu cầu' }))
    expect(
      await screen.findByText(/Bạn cần đồng ý điều khoản/),
    ).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText(/Tôi xác nhận mục đích giám sát/)).not.toBeDisabled())
    fireEvent.click(screen.getByLabelText(/Tôi xác nhận mục đích giám sát/))
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  }, 45_000)

  it('sends fixed download delivery, retention and formats derived from the checklist', async () => {
    const create = vi.spyOn(customerApi, 'createOrder')
    await renderWizard()
    await fillService()
    await fillLocation()
    next('Kết quả bàn giao & xác nhận')
    await waitFor(() => expect(screen.getByLabelText(/Tôi xác nhận mục đích giám sát/)).not.toBeDisabled())
    fireEvent.click(screen.getByLabelText(/Tôi xác nhận mục đích giám sát/))
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }))
    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gửi' }))
    await screen.findByText('Đã tạo yêu cầu')
    expect(create.mock.calls[0][0]).toMatchObject({
      dataRetentionDays: 30,
      termsAccepted: true,
      policyConsent: { version: orderPolicyFixture.version, contentHash: orderPolicyFixture.contentHash, locale: 'vi' },
    })
  }, 45_000)

  it('closes the confirm dialog with Escape without submitting', async () => {
    await renderWizard()
    await fillService()
    await fillLocation()
    next('Kết quả bàn giao & xác nhận')
    await waitFor(() =>
      expect(screen.queryByText(/Đang tải kết quả bàn giao/)).toBeNull(),
    )
    await waitFor(() => expect(screen.getByLabelText(/Tôi xác nhận mục đích giám sát/)).not.toBeDisabled())
    fireEvent.click(screen.getByLabelText(/Tôi xác nhận mục đích giám sát/))
    fireEvent.click(await screen.findByRole('button', { name: 'Gửi yêu cầu' }))
    await screen.findByRole('dialog')
    fireEvent.keyDown(screen.getByRole('dialog'), {
      key: 'Escape',
      keyCode: 27,
    })
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
  }, 45_000)

  it('switches step labels to English', async () => {
    await renderWizard()
    act(() => setLanguage('en'))
    expect(
      await screen.findByRole('button', {
        name: 'Continue: Location & monitoring area',
      }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText(/Purpose of the flight/)).toBeInTheDocument()
  })
})
