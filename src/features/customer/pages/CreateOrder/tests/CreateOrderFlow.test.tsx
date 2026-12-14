import { orderPolicyApi } from '../../../api/orderPolicyApi'
import { orderPolicyFixture } from '../testFixtures/orderPolicyFixture'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import { resetMockDb } from '../../../../../mocks/db'
import '../../../../../mocks/index'
import { setLanguage } from '../../../../../shared/i18n'
import { CreateOrderPage } from '../CreateOrderPage'
import { customerApi } from '../../../api/customerApi'
import { CREATE_ORDER_DRAFT_STORAGE_KEY } from '../../../lib/createOrder/draftStorage'
import { ApiError } from '../../../../../shared/api/httpClient'
import { mockServiceChecklist } from '../../../../../mocks/handlers/customerCreateOrderBe'
import {
  checklistPricingApi,
  type ServicePricePreview,
} from '../../../../../shared/api/checklistPricingApi'

function priceFixture(serviceId: string): ServicePricePreview {
  return {
    serviceId,
    serviceName: 'Giám sát công trình',
    currency: 'VND',
    policyId: null,
    policyVersion: 1,
    draftPolicy: false,
    priceSource: 'CHECKLISTS',
    packageFee: 0,
    checklists: [],
    checklistSubtotal: 3500000,
    total: 3500000,
    complete: true,
    warnings: [],
    quotePending: false,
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
  vi.spyOn(customerApi, 'getServiceChecklist').mockImplementation(
    async (serviceId) =>
      mockServiceChecklist(serviceId).map((item) => ({
        ...item,
        includedImageCount: 4,
        includedVideoCount: 0,
      })),
  )
  vi.spyOn(checklistPricingApi, 'defaultPrice').mockImplementation(
    async (serviceId) => priceFixture(serviceId),
  )
  vi.spyOn(checklistPricingApi, 'customerQuote').mockImplementation(
    async (serviceId, items) => ({
      ...priceFixture(serviceId),
      checklists: items.map((item) => ({
        checklistId: item.sourceChecklistId ?? null,
        content: item.content ?? 'Catalog item',
        custom: !item.sourceChecklistId,
        includedImageCount: 4,
        includedVideoCount: 0,
        requestedImageCount: item.requestedImageCount ?? 4,
        requestedVideoCount: item.requestedVideoCount ?? 0,
        extraImageCount: 0,
        extraVideoCount: 0,
        standardVideoDurationSeconds: null,
        lines: [],
        subtotal: 100,
        quotePending: false,
      })),
    }),
  )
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
  await screen.findByRole('button', { name: /Giám sát công trình/ })
  return view
}

/** Step 1 -> step 2 (location). */
async function fillService() {
  fireEvent.click(
    await screen.findByRole('button', { name: /Giám sát công trình/ }),
  )
  fireEvent.change(screen.getByLabelText(/Mục đích chuyến bay/), {
    target: { value: 'CONSTRUCTION_MONITORING' },
  })
  next('Vị trí & vùng giám sát')
}

async function fillLocation(
  onContent?: () => Promise<void> | void,
  allowBlockedChecklist = false,
  shape: 'Tự vẽ vùng' | 'Đa giác' = 'Tự vẽ vùng',
) {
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
  next('Nội dung giám sát')
  await onContent?.()
  const forward = await screen.findByRole('button', {
    name: 'Tiếp tục: Chi tiết & quyền giám sát',
  })
  if (allowBlockedChecklist) {
    expect(forward).toBeDisabled()
    return
  }
  await waitFor(() => expect(forward).toBeEnabled())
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
  const mockThreeItemChecklist = () =>
    vi.spyOn(customerApi, 'getServiceChecklist').mockResolvedValue(
      ['Keep', 'Edit', 'Remove'].map((content, index) => ({
        id: `link-${index}`,
        serviceId: 'svc-construction',
        checklistId: `catalog-${index}`,
        checklistVersion: index + 10,
        displayOrder: index,
        content,
        serviceActive: true,
        checklistActive: true,
        includedImageCount: 4,
        includedVideoCount: 0,
      })),
    )

  it.each(['mixed', 'empty'] as const)(
    'handles the %s checklist according to validation',
    async (selection) => {
      mockThreeItemChecklist()
      const create = vi.spyOn(customerApi, 'createOrder')
      await renderWizard()
      await fillService()
      await fillLocation(async () => {
        await screen.findByLabelText('Chọn Keep')
        if (selection === 'empty') {
          for (const content of ['Keep', 'Edit', 'Remove']) {
            fireEvent.click(screen.getByLabelText(`Chọn ${content}`))
          }
          return
        }
        fireEvent.click(screen.getByLabelText('Sửa: Edit'))
        expect(screen.getByLabelText('Nội dung giám sát 2')).toHaveAttribute(
          'aria-readonly',
          'true',
        )
        fireEvent.click(screen.getByLabelText('Chọn Remove'))
        fireEvent.click(screen.getByRole('button', { name: '+ Thêm nội dung' }))
        fireEvent.change(screen.getByLabelText('Nội dung giám sát 4'), {
          target: { value: 'Custom requirement' },
        })
        fireEvent.change(screen.getByLabelText('Số ảnh yêu cầu 4'), { target: { value: '1' } })
      }, selection === 'empty')
      if (selection === 'empty') {
        expect(
          screen.getByText(
            'Vui lòng chọn ít nhất một hạng mục giám sát hoặc thêm yêu cầu bổ sung.',
          ),
        ).toBeInTheDocument()
        expect(create).not.toHaveBeenCalled()
        return
      }
      next('Kết quả bàn giao & xác nhận')
      await waitFor(() =>
        expect(screen.queryByText(/Đang tải kết quả bàn giao/)).toBeNull(),
      )
      await waitFor(() => expect(screen.getByLabelText(/Tôi xác nhận mục đích giám sát/)).not.toBeDisabled())
    fireEvent.click(screen.getByLabelText(/Tôi xác nhận mục đích giám sát/))
      fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu' }))
      await screen.findByRole('dialog')
      fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gửi' }))
      await screen.findByText('Đã tạo yêu cầu')
      expect(create).toHaveBeenCalledTimes(1)
      expect(create.mock.calls[0][0].checklistItems).toEqual([
        {
          sourceChecklistId: 'catalog-0',
          expectedChecklistVersion: 10,
          requestedImageCount: 4,
          requestedVideoCount: 0,
        },
        {
          sourceChecklistId: 'catalog-1',
          expectedChecklistVersion: 11,
          requestedImageCount: 4,
          requestedVideoCount: 0,
        },
        {
          contentOverride: 'Custom requirement',
          requestedImageCount: 1,
          requestedVideoCount: 0,
        },
      ])
    },
    20_000,
  )

  it('shows services and request purpose on step 1', async () => {
    await renderWizard()
    expect(
      await screen.findByRole('button', { name: /Giám sát công trình/ }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText(/Mục đích chuyến bay/)).toBeInTheDocument()
  })

  it('continues with the selected service without requiring a removed title field', async () => {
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

  it('requires a service when the active catalog is empty', async () => {
    vi.spyOn(customerApi, 'listServices').mockResolvedValue([])
    render(<CreateOrderPage />)
    await screen.findByText('Chưa có dịch vụ nào đang hoạt động')
    next('Vị trí & vùng giám sát')
    expect(
      await screen.findByText('Chọn dịch vụ giám sát.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Nhập tiêu đề yêu cầu.')).not.toBeInTheDocument()
    expect(
      screen.queryByLabelText(/Địa chỉ hoặc khu vực/),
    ).not.toBeInTheDocument()
  })

  it('shows the shared map and requires a confirmed location and coverage area', async () => {
    await renderWizard()
    await fillService()
    expect(
      await screen.findByRole('region', {
        name: 'Bản đồ chọn vị trí và khu vực giám sát',
      }),
    ).toBeInTheDocument()
    next('Nội dung giám sát')
    // The address can be omitted, but the location must be confirmed.
    expect(
      await screen.findByText(
        'Xác nhận lại vị trí để đồng bộ địa chỉ, tọa độ và điểm trên bản đồ.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByLabelText(/Địa chỉ hoặc khu vực/)).toBeInTheDocument()
  })

  it('continues from location to schedule after a valid coordinate and custom area', async () => {
    await renderWizard()
    await fillService()
    await fillLocation()
    expect(await screen.findByLabelText(/Ngày sớm nhất/)).toBeInTheDocument()
  })

  it('draws a suggested polygon by tapping points and closing the first point', async () => {
    await renderWizard()
    await fillService()
    await fillLocation(undefined, false, 'Đa giác')
    expect(await screen.findByLabelText(/Ngày sớm nhất/)).toBeInTheDocument()
  })

  it('shows the chosen service catalog price without a failed-price warning', async () => {
    await renderWizard()
    fireEvent.click(
      await screen.findByRole('button', { name: /Giám sát công trình/ }),
    )
    // The service price comes from the picker; the estimate card is priced
    // from the checklist quote (step 3 onwards), so step 1 shows its fallback.
    await waitFor(() =>
      expect(screen.getAllByText(/3\.500\.000/).length).toBeGreaterThanOrEqual(
        1,
      ),
    )
    expect(screen.getByText('Chi phí dự kiến')).toBeInTheDocument()
    expect(
      screen.queryByText(/Chưa lấy được báo giá cho dịch vụ này/),
    ).not.toBeInTheDocument()
  })

  it('walks through all steps and submits via the confirm dialog', async () => {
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
    expect(dialog).toHaveTextContent('Giám sát công trình')
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gửi' }))

    expect(await screen.findByText('Đã tạo yêu cầu')).toBeInTheDocument()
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
    await screen.findByRole('button', { name: /Giám sát công trình/ })
    act(() => setLanguage('en'))
    expect(
      await screen.findByRole('button', {
        name: 'Continue: Location & monitoring area',
      }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText(/Purpose of the flight/)).toBeInTheDocument()
  })
})
