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

const STEP2 = 'Khu vực & hạng mục'

/** Step 1: there is no service to choose, the purpose is enough -> step 2. */
async function fillPurpose() {
  fireEvent.change(screen.getByLabelText(/Mục đích chuyến bay/), {
    target: { value: 'CONSTRUCTION_MONITORING' },
  })
  next(STEP2)
  await screen.findByRole('region', { name: 'Bản đồ chọn vị trí và khu vực giám sát' })
}

let mapCtx: { map: HTMLElement; center: { x: number; y: number } }

/** Clicks the map at an offset (px) from the confirmed location, like a customer clicking the satellite image. */
function clickMap(dx: number, dy: number) {
  fireEvent.click(mapCtx.map, {
    clientX: mapCtx.center.x + dx,
    clientY: mapCtx.center.y + dy,
  })
}

const toolbar = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }))

/** Pins a new item at the centre of the area (the "Ghim điểm" tool) and fills the required fields. */
async function fillItem(geometry: 'pin' | 'footprint' = 'pin') {
  if (geometry === 'pin') {
    toolbar('Ghim điểm')
    clickMap(0, 0)
  } else {
    toolbar('Khoanh item')
    clickMap(-40, -30)
    clickMap(40, -30)
    clickMap(40, 30)
    clickMap(-40, 30)
    fireEvent.click(await screen.findByRole('button', { name: /Hoàn tất/ }))
  }
  fireEvent.click(await screen.findByRole('radio', { name: /Cột điện/ }))
  fireEvent.change(screen.getByLabelText(/Chiều cao ước tính/), {
    target: { value: '12' },
  })
  fireEvent.change(screen.getByLabelText('Cần giám sát như thế nào?'), {
    target: { value: 'Chụp cận cảnh sứ cách điện' },
  })
  // Every requested photo needs its own description.
  for (const input of screen.queryAllByPlaceholderText(/chụp cận cảnh góc mái/)) {
    fireEvent.change(input, { target: { value: 'Cận cảnh sứ cách điện' } })
  }
}

/** Step 2: confirm the coordinate and draw a four-vertex area. */
async function drawArea(shape: 'Tự vẽ vùng' | 'Đa giác' = 'Tự vẽ vùng') {
  fireEvent.click(screen.getByText('Tọa độ nâng cao'))
  fireEvent.click(
    await screen.findByRole('button', { name: 'Xác nhận tọa độ' }),
  )
  await screen.findByText('Đã chọn')
  toolbar('Vẽ vùng giám sát')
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
  // Closing the ring re-fits the view around the (symmetric) area, so its centre is the middle of the container.
  mapCtx = { map, center: { x: 400, y: 250 } }
}

async function fillLocation(
  shape: 'Tự vẽ vùng' | 'Đa giác' = 'Tự vẽ vùng',
  geometry: 'pin' | 'footprint' = 'pin',
) {
  await drawArea(shape)
  await fillItem(geometry)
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
  it('has no service selection step: the wizard starts with the purpose and description', async () => {
    const services = vi.spyOn(customerApi, 'listServices')
    await renderWizard()
    expect(screen.getByLabelText(/Mục đích chuyến bay/)).toBeInTheDocument()
    expect(document.querySelector('.co-service-grid')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Chọn dịch vụ giám sát' })).toBeNull()
    expect(screen.queryByLabelText(/^Dịch vụ/)).toBeNull()
    expect(services).not.toHaveBeenCalled()
  })

  it('does not continue past the purpose step without a purpose', async () => {
    await renderWizard()
    next(STEP2)
    expect(await screen.findByText(/Chọn mục đích chuyến bay/, { selector: '.ui-field-error' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Bản đồ chọn vị trí và khu vực giám sát' })).toBeNull()
  })

  it('merges area and items on one screen without a second service choice', async () => {
    await renderWizard()
    await fillPurpose()
    expect(screen.queryByLabelText(/^Dịch vụ/)).toBeNull()
    expect(screen.getByLabelText(/Địa chỉ hoặc khu vực/)).toBeInTheDocument()
    for (const name of ['Chọn vị trí', 'Vẽ vùng giám sát', 'Ghim điểm', 'Khoanh item']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
    // Pins and outlines need an area first.
    // They stay clickable and point at the visible reason.
    for (const name of ['Ghim điểm', 'Khoanh item']) {
      const tool = screen.getByRole('button', { name })
      expect(tool).not.toHaveAttribute('aria-disabled')
      expect(document.getElementById(tool.getAttribute('aria-describedby') ?? '')).toHaveTextContent(
        'Vẽ vùng giám sát trước, sau đó mới ghim hoặc khoanh item.',
      )
    }
    expect(screen.getByRole('region', { name: 'Báo giá tạm tính' })).toBeInTheDocument()
  })

  it('has five steps: the area and the old items screens are one step', async () => {
    await renderWizard()
    expect(screen.queryByRole('button', { name: /Vị trí & vùng giám sát/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Hạng mục & báo giá/ })).toBeNull()
    await fillPurpose()
    expect(screen.getByRole('button', { name: 'Quay lại' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tiếp tục: Chi tiết & quyền giám sát' })).toBeInTheDocument()
  })

  it('requires a confirmed location and a coverage area', async () => {
    await renderWizard()
    await fillPurpose()
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục: Chi tiết & quyền giám sát' }))
    expect(
      await screen.findByText(
        'Xác nhận lại vị trí để đồng bộ địa chỉ, tọa độ và điểm trên bản đồ.',
      ),
    ).toBeInTheDocument()
  })

  it('blocks continuing until an item is valid', async () => {
    await renderWizard()
    await fillPurpose()
    await drawArea()
    expect(screen.getByText(/Chưa có item nào/)).toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', { name: 'Tiếp tục: Chi tiết & quyền giám sát' }),
    )
    expect((await screen.findAllByText(/Thêm ít nhất một item hợp lệ/)).length).toBeGreaterThan(0)
    expect(screen.queryByLabelText(/Người liên hệ/)).toBeNull()
  })

  it('names the invalid item and the reason when continue is blocked, instead of doing nothing', async () => {
    await renderWizard()
    await fillPurpose()
    await drawArea()
    toolbar('Ghim điểm')
    clickMap(0, 0)
    fireEvent.click(await screen.findByRole('radio', { name: /Cột điện/ }))
    fireEvent.change(screen.getByLabelText(/Chiều cao ước tính/), { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục: Chi tiết & quyền giám sát' }))
    expect((await screen.findAllByText(/1\. Hạng mục 1: Mô tả cần giám sát như thế nào\./)).length).toBeGreaterThan(0)
    expect(screen.queryByLabelText(/Người liên hệ/)).toBeNull()
  })

  it('rejects a pin clicked outside the monitoring area, then accepts one inside', async () => {
    await renderWizard()
    await fillPurpose()
    await drawArea()
    toolbar('Ghim điểm')
    clickMap(330, 0)
    expect(await screen.findByText(/Ghim nằm ngoài khu vực giám sát/)).toBeInTheDocument()
    expect(screen.queryByLabelText(/Tên item 1/)).toBeNull()
    clickMap(0, 0)
    expect(await screen.findByLabelText(/Tên item 1/)).toBeInTheDocument()
    expect(screen.getByText('Điểm')).toBeInTheDocument()
  })

  it('outlines an item footprint inside the area, shows its area live and sends it with the quote', async () => {
    await renderWizard()
    await fillPurpose()
    await drawArea()
    toolbar('Khoanh item')
    clickMap(-40, -30)
    clickMap(40, -30)
    clickMap(40, 30)
    expect(await screen.findByText(/Đang khoanh:/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Hoàn tất/ }))
    const card = (await screen.findByLabelText(/Tên item 1/)).closest('article') as HTMLElement
    expect(within(card).getByText('Điểm + Vùng')).toBeInTheDocument()
    expect(within(card).getByText(/\d(\.\d{3})* m²|\d+,\d{2} ha/)).toBeInTheDocument()
    fireEvent.click(within(card).getByRole('radio', { name: /Cột điện/ }))
    fireEvent.change(within(card).getByLabelText(/Chiều cao ước tính/), { target: { value: '12' } })
    await waitFor(() => expect(itemPricingApi.preview).toHaveBeenCalled())
    const request = vi.mocked(itemPricingApi.preview).mock.calls.at(-1)![0]
    expect(request.items[0].footprint).toMatchObject({ type: 'Polygon' })
    const quote = screen.getByRole('region', { name: 'Báo giá tạm tính' })
    expect((await within(quote).findAllByText(/tham khảo, không tính giá/)).length).toBeGreaterThan(0)
    expect(within(quote).getByText(/Diện tích vùng khoanh:/)).toBeInTheDocument()
  })

  it('rejects an outline corner outside the monitoring area', async () => {
    await renderWizard()
    await fillPurpose()
    await drawArea()
    toolbar('Khoanh item')
    clickMap(330, 0)
    expect(await screen.findByText(/Điểm bấm nằm ngoài vùng giám sát/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Hoàn tất/ }))
    expect(screen.getByText(/cần ít nhất 3 đỉnh \(đang có 0\)/)).toBeInTheDocument()
  })

  it('prices live through the preview API and explains every cost from the catalog', async () => {
    await renderWizard()
    await fillPurpose()
    await drawArea()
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
      {
        observationTypeCode: 'TOWER',
        heightM: 12,
        photoCount: 3,
        photos: Array(3).fill({ description: 'Cận cảnh sứ cách điện' }),
        clips: [],
      },
    ])
    expect(request.areaPolygon?.type).toBe('Polygon')
    expect(request.areaPolygon?.coordinates[0].length).toBeGreaterThanOrEqual(4)
    expect(request.areaHa).toBeUndefined()
  })

  it('shows an error with retry when the quotation cannot be calculated', async () => {
    vi.mocked(itemPricingApi.preview).mockRejectedValue(new Error('boom'))
    await renderWizard()
    await fillPurpose()
    await drawArea()
    await fillItem()
    expect(await screen.findByText('Không tính được báo giá lúc này.')).toBeInTheDocument()
    // Panel and footer both offer a retry; the footer also names why "Tiếp tục" is disabled.
    expect(screen.getAllByRole('button', { name: /Thử lại/ })).toHaveLength(2)
    expect(screen.getByText(/Chưa tính được báo giá nên chưa thể tiếp tục/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }))
    expect(await screen.findAllByText(/Chưa tính được báo giá nên chưa thể tiếp tục/)).not.toHaveLength(1)
    expect(screen.getByRole('region', { name: 'Báo giá tạm tính' })).toBeInTheDocument()
  })

  it('continues from the items step to schedule with a valid item', async () => {
    await renderWizard()
    await fillPurpose()
    await fillLocation()
    expect(await screen.findByLabelText(/Ngày sớm nhất/)).toBeInTheDocument()
  })

  it('draws a suggested polygon by tapping points and closing the first point', async () => {
    await renderWizard()
    await fillPurpose()
    await fillLocation('Đa giác')
    expect(await screen.findByLabelText(/Ngày sớm nhất/)).toBeInTheDocument()
  })

  it('walks through all steps and submits monitoringArea and monitoringItems without totals', async () => {
    const create = vi.spyOn(customerApi, 'createOrder')
    await renderWizard()
    await fillPurpose()
    await fillLocation()

    next('Xem lại & hoá đơn')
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
        clips: [],
        monitoringDescription: 'Chụp cận cảnh sứ cách điện',
        pinLatitude: expect.any(Number),
        pinLongitude: expect.any(Number),
      }),
    ])
    expect(payload).not.toHaveProperty('checklistItems')
    expect(payload).not.toHaveProperty('serviceId')
    expect(payload.deliverables).toEqual([expect.objectContaining({ deliverableTypeId: expect.any(String) })])
    const serialized = JSON.stringify(payload)
    expect(serialized).not.toMatch(/total|subtotal|unitPrice|amount/i)
    expect(
      window.localStorage.getItem('odm.customer.createOrderDraft.v2'),
    ).toBeNull()
  }, 45_000)

  it('submits an outlined item with its footprint, the first corner as its pin and no checklistItems, and shows its area in review', async () => {
    const create = vi.spyOn(customerApi, 'createOrder')
    await renderWizard()
    await fillPurpose()
    await fillLocation('Tự vẽ vùng', 'footprint')
    next('Xem lại & hoá đơn')
    await waitFor(() => expect(screen.queryByText(/Đang tải kết quả bàn giao/)).toBeNull())
    expect(await screen.findByText(/Hạng mục 1 \(\d[\d.,]* (m²|ha)\)/)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText(/Tôi xác nhận mục đích giám sát/)).not.toBeDisabled())
    fireEvent.click(screen.getByLabelText(/Tôi xác nhận mục đích giám sát/))
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }))
    await screen.findByRole('dialog')
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gửi' }))
    await screen.findByText('Đã tạo yêu cầu')
    const payload = create.mock.calls[0][0] as unknown as Record<string, unknown>
    const [sent] = payload.monitoringItems as Array<Record<string, unknown>>
    expect(sent.footprint).toMatchObject({ type: 'Polygon' })
    const [corner] = (sent.footprint as { coordinates: number[][][] }).coordinates[0]
    expect(sent.pinLongitude).toBe(corner[0])
    expect(sent.pinLatitude).toBe(corner[1])
    expect(payload).not.toHaveProperty('checklistItems')
    expect(vi.mocked(itemPricingApi.preview).mock.calls.at(-1)![0].items[0].footprint).toMatchObject({
      type: 'Polygon',
    })
  }, 45_000)

  /** Fills the whole wizard up to the confirm dialog. */
  async function openConfirmDialog() {
    await renderWizard()
    await fillPurpose()
    await fillLocation()
    next('Xem lại & hoá đơn')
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
    await fillPurpose()
    await fillLocation()
    next('Xem lại & hoá đơn')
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
    await fillPurpose()
    await fillLocation()
    const time = screen.getByLabelText(/Khung giờ/) as HTMLSelectElement
    fireEvent.change(time, { target: { value: '' } })
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Tiếp tục: Xem lại & hoá đơn',
      }),
    )
    expect(await screen.findByText('Chọn khung giờ.')).toBeInTheDocument()
    expect(screen.queryByText('Kết quả bàn giao')).toBeNull()
  })

  it('blocks submit until the terms and security commitment are accepted', async () => {
    await renderWizard()
    await fillPurpose()
    await fillLocation()
    next('Xem lại & hoá đơn')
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

  it('lists everything still missing in red, with a fix button for each, when submit is pressed', async () => {
    await renderWizard()
    await fillPurpose()
    await fillLocation()
    next('Xem lại & hoá đơn')
    await waitFor(() =>
      expect(screen.queryByText(/Đang tải kết quả bàn giao/)).toBeNull(),
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Gửi yêu cầu' }))
    const panel = await screen.findByRole('alert', { name: /cần bổ sung trước khi gửi đơn/ })
    expect(within(panel).getByText(/Bạn cần đồng ý điều khoản/)).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: /^Sửa ở bước Xem lại & hoá đơn/ })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  }, 45_000)

  it('shows server field errors per item and photo, marks the step red and jumps there', async () => {
    vi.spyOn(customerApi, 'createOrder').mockRejectedValueOnce(
      new ApiError('Mỗi ảnh và clip phải có mô tả', {
        status: 400,
        code: 'VALIDATION_ERROR',
        method: 'POST',
        path: '/api/orders',
        errors: { 'monitoringItems[0].photos[0].description': 'Cần mô tả nội dung cần chụp/quay (1-500 ký tự)' },
      }),
    )
    await openConfirmDialog()
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gửi' }))
    const panel = await screen.findByRole('alert', { name: /cần bổ sung trước khi gửi đơn/ })
    expect(within(panel).getByText(/· Ảnh 1: Cần mô tả nội dung cần chụp\/quay/)).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: /^Sửa ở bước Khu vực & hạng mục/ }))
    await waitFor(() =>
      expect(document.querySelector('.co-tab.is-active')?.textContent).toMatch(/Khu vực/),
    )
    expect(document.querySelector('.co-tab.is-invalid')).not.toBeNull()
  }, 45_000)

  it('sends fixed download delivery, retention and formats derived from the checklist', async () => {
    const create = vi.spyOn(customerApi, 'createOrder')
    await renderWizard()
    await fillPurpose()
    await fillLocation()
    next('Xem lại & hoá đơn')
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
    await fillPurpose()
    await fillLocation()
    next('Xem lại & hoá đơn')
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
        name: 'Continue: Area & items',
      }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText(/Purpose of the flight/)).toBeInTheDocument()
  })
})
