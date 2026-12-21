import { act } from 'react'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetMockDb } from '../../../mocks/db'
import '../../../mocks/index'
import { setLanguage } from '../../../shared/i18n'
import customerSeed from '../../../mocks/data/customer-orders.json'
import { customerApi } from '../api/customerApi'
import { itemPricingApi } from '../api/itemPricingApi'
import { orderPolicyApi } from '../api/orderPolicyApi'
import { orderPolicyFixture } from '../pages/CreateOrder/testFixtures/orderPolicyFixture'
import {
  translatedCategoryNames,
  translatedDeliverableNames,
} from '../lib/i18n/catalogNames'
import { translatedServiceNames } from '../lib/i18n/serviceNames'
import { Router } from '../../../app/router'
import { authSession } from '../../auth/api/authApi'
import { supportApi, type SupportTicketDto } from '../../support/api/supportApi'
import { CustomerApp } from '../CustomerApp'
import { CustomerCreateRequestPage } from '../pages/CustomerCreateRequest'

// The app router pulls in ManagerLayout -> lottie-react -> lottie-web, which
// needs a real canvas at import time and crashes under jsdom.
// Leaflet cannot map real pixels in jsdom: the item pin map is a stub that drops a pin at the area centre.
vi.mock('../pages/CreateOrder/components/ItemPinMap', () => ({
  ItemPinMap: (props: {
    area: { coordinates: [number, number][][] } | null
    placing: boolean
    onPick: (position: [number, number]) => void
  }) => {
    const vertices = (props.area?.coordinates[0] ?? []).slice(0, -1)
    const lng = vertices.reduce((sum, p) => sum + p[0], 0) / (vertices.length || 1)
    const lat = vertices.reduce((sum, p) => sum + p[1], 0) / (vertices.length || 1)
    return (
      <button type="button" disabled={!props.placing} onClick={() => props.onPick([lng, lat])}>
        stub-map-click
      </button>
    )
  },
}))

// Fixture numbers only; the app reads every price from the API.
const itemCatalogFixture = {
  configVersion: 1,
  currency: 'VND',
  parameters: {
    deployFee: 1000, areaFreeHa: 2, areaStepHa: 3, areaStepPrice: 4000, heightFreeM: 5, heightPricePerM: 6000,
    heightMaxM: 70, photoPrice: 8000, photoMin: 2, clipPrice: 9000, clipBlockSeconds: 30, clipBlockPrice: 1100,
  },
  observationTypes: [
    { code: 'TOWER', nameVi: 'Cột điện', nameEn: 'Power pole', description: 'Observe poles', basePrice: 5000 },
  ],
  difficultyLevels: [],
}
const itemPreviewFixture = (count: number) => ({
  configVersion: 1,
  breakdown: {
    configVersion: 1,
    currency: 'VND',
    lines: [
      { code: 'DEPLOY', labelVi: 'Phí triển khai', labelEn: 'Deployment fee', spec: 'Once per order', quantity: 1, unit: 'time', unitPrice: 1000, amount: 1000, level: 'ORDER' as const, itemIndex: null },
      { code: 'ITEM_BASE', labelVi: 'Giá cơ bản', labelEn: 'Base price', spec: 'Power pole', quantity: 1, unit: 'item', unitPrice: 5000, amount: 5000, level: 'ITEM' as const, itemIndex: 1 },
    ],
    orderLevelSubtotal: 1000,
    itemSubtotals: Array.from({ length: count }, (_, i) => ({ itemIndex: i + 1, subtotal: 5000 })),
    subtotalBeforeVat: 987654,
    vatConfirmed: false,
    vatNoteVi: 'Giá chưa bao gồm VAT; VAT chưa được xác nhận.',
    vatNoteEn: 'Price excludes VAT; VAT is not confirmed.',
  },
})

vi.mock('lottie-react', () => ({
  Lottie: () => null,
}))

// The support routes sit behind AuthRoute. Like router.test.tsx, isolate
// navigation from the cookie/bootstrap flow and set the session by hand.
vi.mock('../../auth/api/authApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../auth/api/authApi')>()),
  startAuthSession: () => () => {},
}))

/**
 * Regression guard: after switching to English, no Vietnamese diacritic may
 * be left in the rendered text or in aria-label/title/placeholder/alt values
 * of any Customer page (including the sidebar shell and the chatbot).
 */
const VI_CHARS =
  /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i

/**
 * Seed / BE data that is legitimately Vietnamese: every diacritic-bearing
 * string value of the mock customer seed (order titles, addresses, notes...)
 * plus the mock catalog names. UI copy is never added here.
 */
/** Seed fields the FE localizes (service and timeslot names): never allowlisted. */
const TRANSLATED_SEED_KEYS = new Set([
  'serviceNames',
  'serviceName',
  'preferredTimeName',
])

function collectSeedStrings(value: unknown, out: Set<string>) {
  if (typeof value === 'string') {
    if (VI_CHARS.test(value)) out.add(value)
  } else if (Array.isArray(value)) {
    value.forEach((v) => collectSeedStrings(v, out))
  } else if (value && typeof value === 'object') {
    // Object keys are data too (e.g. AI finding evidence labels).
    for (const [key, v] of Object.entries(value)) {
      if (TRANSLATED_SEED_KEYS.has(key)) continue
      if (VI_CHARS.test(key)) out.add(key)
      collectSeedStrings(v, out)
    }
  }
}

/** Vietnamese string literals of the mock BE handlers (catalog, zones, missions). */
const MOCK_HANDLER_SOURCES = import.meta.glob(
  '../../../mocks/handlers/{catalogBe,customerCreateOrderBe,customerMissionHistoryBe}.ts',
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>
function collectHandlerStrings(out: Set<string>) {
  for (const source of Object.values(MOCK_HANDLER_SOURCES)) {
    for (const match of source.matchAll(/'([^'\n]+)'/g)) {
      if (VI_CHARS.test(match[1])) out.add(match[1])
    }
  }
}
/** Service and preferred-time names from the seed orders and the mock catalog. */
function translatedCatalogNames(): Set<string> {
  const names = new Set<string>()
  const orders =
    (customerSeed as { orders?: Array<Record<string, unknown>> }).orders ?? []
  for (const order of orders) {
    for (const s of (order.serviceNames as string[] | undefined) ?? [])
      names.add(s)
    if (typeof order.preferredTimeName === 'string')
      names.add(order.preferredTimeName)
  }
  for (const s of [
    ...translatedServiceNames(),
    ...translatedDeliverableNames(),
    ...translatedCategoryNames(),
  ])
    names.add(s)
  for (const s of ['Buổi sáng', 'Buổi chiều', 'Buổi tối']) names.add(s)
  return names
}
let seedCache: string[] | undefined
function seedStrings(): string[] {
  if (seedCache) return seedCache
  seedCache = (() => {
    // Text this test types into the form itself.
    const set = new Set<string>(['KCN Long Hậu', 'Đơn kiểm thử'])
    collectSeedStrings(customerSeed, set)
    collectSeedStrings(TICKET, set)
    // Service and timeslot names are translated by the FE, so they must NOT be
    // allowlisted: seeing one in English mode is a failure.
    const handlerStrings = new Set<string>()
    collectHandlerStrings(handlerStrings)
    for (const name of translatedCatalogNames()) handlerStrings.delete(name)
    handlerStrings.forEach((v) => set.add(v))
    return [...set].sort((x, y) => y.length - x.length)
  })()
  return seedCache
}

function stripSeed(text: string): string {
  let out = text
  for (const seed of seedStrings()) out = out.split(seed).join('')
  return out
}

/** Every visible text node and text-bearing attribute of the document. */
function visibleStrings(): string[] {
  const out: string[] = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.trim()
    if (text) out.push(text)
  }
  document.querySelectorAll('*').forEach((el) => {
    // Decorative icons (aria-hidden) carry library names such as aria-label="filter".
    if (el.closest('[aria-hidden="true"]')) return
    for (const attr of ['aria-label', 'title', 'placeholder', 'alt']) {
      const v = el.getAttribute(attr)
      if (v) out.push(`[${attr}] ${v}`)
    }
  })
  return out
}

/** Text left over after removing seed data that still has diacritics. */
function viLines(): string[] {
  return (
    visibleStrings()
      .map(stripSeed)
      // The language switch names Vietnamese in Vietnamese on purpose.
      .filter((text) => text !== '[aria-label] Tiếng Việt')
      .filter((text) => VI_CHARS.test(text))
      .map((text) => text.trim().slice(0, 140))
  )
}

async function settled() {
  await waitFor(() => {
    expect(document.querySelector('[aria-busy="true"]')).toBeNull()
  })
  await new Promise((resolve) => setTimeout(resolve, 30))
  await waitFor(() => {
    expect(document.querySelector('[aria-busy="true"]')).toBeNull()
  })
}

beforeEach(() => {
  resetMockDb()
  localStorage.clear()
  setLanguage('vi')
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: vi.fn(),
  })
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
})
afterEach(() => {
  cleanup()
  resetMockDb()
  localStorage.clear()
  setLanguage('vi')
  vi.unstubAllGlobals()
})

type Route = { name: string; hash: string; vi: string; en: string }

const ROUTES: Route[] = [
  {
    name: 'Dashboard',
    hash: '#portal/customer',
    vi: 'Đơn của tôi',
    en: 'My orders',
  },
  {
    name: 'Orders',
    hash: '#portal/customer/orders',
    vi: 'Đơn của tôi',
    en: 'My orders',
  },
  {
    name: 'OrderDetail',
    hash: '#portal/customer/orders/cus-ord-003',
    vi: 'Chi tiết đơn hàng',
    en: 'Order details',
  },
  {
    name: 'CreateOrder',
    hash: '#portal/customer/orders/new',
    vi: 'Thông tin yêu cầu',
    en: 'Request information',
  },
  {
    name: 'Live',
    hash: '#portal/customer/orders/cus-ord-001/live',
    vi: 'Giám sát trực tiếp',
    en: 'Live monitoring',
  },
  {
    name: 'LiveHub',
    hash: '#portal/customer/live',
    vi: 'Xem trực tiếp',
    en: 'Live view',
  },
  {
    name: 'Media (order)',
    hash: '#portal/customer/orders/cus-ord-006/media',
    vi: 'Kết quả của đơn hàng',
    en: 'Order results',
  },
  {
    name: 'MediaLibrary',
    hash: '#portal/customer/media',
    vi: 'Thư viện kết quả',
    en: 'Result library',
  },
  {
    name: 'MissionHistory',
    hash: '#portal/customer/mission-history',
    vi: 'Không tìm thấy',
    en: 'Not found',
  },
  {
    name: 'MissionHistoryDetail',
    hash: '#portal/customer/mission-history/msn-006-1',
    vi: 'Không tìm thấy',
    en: 'Not found',
  },
  {
    name: 'NotFound',
    hash: '#portal/customer/nope',
    vi: 'Không tìm thấy',
    en: 'Not found',
  },
]

/** Common English UI words that must not show up when the language is Vietnamese. */
const EN_UI_WORDS =
  /\b(the|and|your|please|loading|failed|retry|cancel|submit|error|view|details|back|next|previous|save|search|filter|status|order|orders|mission|missions|results|overview)\b/i
/** Product terms and data that legitimately stay in English inside Vietnamese copy. */
const EN_ALLOWED = ['mission', 'Mission', 'order', 'Order', 'Hue']

function enLines(): string[] {
  return visibleStrings()
    .map(stripSeed)
    .map((text) =>
      EN_ALLOWED.reduce((acc, word) => acc.split(word).join(''), text),
    )
    .filter((text) => !VI_CHARS.test(text) && EN_UI_WORDS.test(text))
    .map((text) => text.trim().slice(0, 140))
}

describe('Customer portal i18n (vi -> en)', () => {
  it.each(ROUTES)(
    '$name has no Vietnamese left after switching to English',
    async (route) => {
      window.location.hash = route.hash
      render(<CustomerApp />)
      // Reverse check: in Vietnamese the main labels are Vietnamese.
      expect(
        (await screen.findAllByText(route.vi, { exact: false })).length,
      ).toBeGreaterThan(0)
      await settled()

      act(() => setLanguage('en'))
      expect(
        (await screen.findAllByText(route.en, { exact: false })).length,
      ).toBeGreaterThan(0)
      await settled()

      expect(viLines()).toEqual([])
    },
  )

  it.each(ROUTES.filter((r) => r.name !== 'NotFound'))(
    '$name shows no English UI words in Vietnamese',
    async (route) => {
      window.location.hash = route.hash
      render(<CustomerApp />)
      expect(
        (await screen.findAllByText(route.vi, { exact: false })).length,
      ).toBeGreaterThan(0)
      await settled()
      expect(enLines()).toEqual([])
    },
  )

  it('error states are localized', async () => {
    vi.spyOn(customerApi, 'listMyOrders').mockRejectedValue(new Error('boom'))
    window.location.hash = '#portal/customer/orders'
    render(<CustomerApp />)
    await screen.findAllByText('Đơn của tôi')
    await settled()
    act(() => setLanguage('en'))
    await screen.findAllByText('My orders')
    await settled()
    expect(viLines()).toEqual([])
  })

  it('CustomerApp shell (sidebar, chatbot) is English', async () => {
    window.location.hash = '#portal/customer'
    render(<CustomerApp />)
    await settled()
    act(() => setLanguage('en'))
    await settled()
    const chatbotToggle = document.querySelector(
      '.odm-chatbot-fab, [class*="chatbot"] button',
    )
    if (chatbotToggle) fireEvent.click(chatbotToggle)
    expect(viLines()).toEqual([])
    expect(screen.getAllByText('My orders').length).toBeGreaterThan(0)
  })

  it('CreateOrder wizard: every step is English', async () => {
    vi.spyOn(orderPolicyApi, 'current').mockResolvedValue(orderPolicyFixture)
    vi.spyOn(itemPricingApi, 'catalog').mockResolvedValue(itemCatalogFixture)
    vi.spyOn(itemPricingApi, 'preview').mockImplementation(async (request) => itemPreviewFixture(request.items.length))
    window.location.hash = '#portal/customer/orders/new'
    render(<CustomerApp />)
    act(() => setLanguage('en'))

    // Step 1: provide the purpose and a description; there is no service to pick.
    fireEvent.change(await screen.findByLabelText(/General notes/), {
      target: { value: 'Đơn kiểm thử' },
    })
    fireEvent.change(screen.getByLabelText(/Purpose of the flight/), {
      target: { value: 'CONSTRUCTION_MONITORING' },
    })
    fireEvent.click(
      screen.getByRole('button', {
        name: /Continue: Location & monitoring area/,
      }),
    )
    await settled()
    expect(viLines()).toEqual([])

    // Step 2: confirm coordinates, then draw a custom monitoring boundary.
    fireEvent.click(screen.getByText('Advanced coordinates'))
    fireEvent.change(await screen.findByLabelText('Latitude'), {
      target: { value: '10.642938' },
    })
    fireEvent.change(screen.getByLabelText('Longitude'), {
      target: { value: '106.6958033' },
    })
    fireEvent.click(
      await screen.findByRole('button', { name: 'Confirm coordinates' }),
    )
    await screen.findByText('Selected')
    fireEvent.click(screen.getByRole('button', { name: 'Draw area' }))
    const map = screen.getByRole('region', {
      name: 'Location and monitoring area map',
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
    await settled()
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
    await screen.findByText('4', { selector: 'dd' })
    await settled()
    expect(viLines()).toEqual([])
    fireEvent.click(
      screen.getByRole('button', { name: /Continue: Items & quotation/ }),
    )

    // Step 3: add an item, drop its pin and read the live quotation in English.
    fireEvent.click(await screen.findByRole('button', { name: /Add item/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'stub-map-click' }))
    fireEvent.click(await screen.findByRole('radio', { name: /Power pole/ }))
    fireEvent.change(screen.getByLabelText(/Estimated object height/), {
      target: { value: '12' },
    })
    fireEvent.change(screen.getByLabelText('How should it be monitored?'), {
      target: { value: 'Close-up of insulators' },
    })
    await screen.findByText(/987\.654/)
    const siteNext = await screen.findByRole('button', {
      name: /Continue: Site details & authorization/,
    })
    await waitFor(() => expect(siteNext).toBeEnabled())
    await settled()
    expect(viLines()).toEqual([])
    fireEvent.click(siteNext)

    // Step 4: site details.
    // The right-to-monitor declaration is required before moving on.
    fireEvent.change(screen.getByLabelText(/Contact person/), {
      target: { value: 'An' },
    })
    fireEvent.change(screen.getByLabelText(/Phone number/), {
      target: { value: '0901234567' },
    })
    fireEvent.change(screen.getByLabelText(/Access conditions/), {
      target: { value: 'Main gate' },
    })
    fireEvent.click(screen.getByLabelText('Owner'))
    fireEvent.click(screen.getByLabelText(/I confirm that I am entitled/))
    fireEvent.click(screen.getByRole('button', { name: /^Continue:/ }))
    await screen.findByLabelText(/Preferred time window/)
    await settled()
    expect(viLines()).toEqual([])

    // Step 5: choose a time window to reach the deliverables/review step.
    const time = screen.getByLabelText(
      /Preferred time window/,
    ) as HTMLSelectElement
    await waitFor(() => expect(time.options.length).toBeGreaterThan(1))
    fireEvent.change(time, { target: { value: time.options[1].value } })
    fireEvent.click(screen.getByRole('button', { name: /^Continue:/ }))
    await screen.findByText('Review request')
    await settled()
    expect(viLines()).toEqual([])

    // Step 6 and the confirmation dialog.
    await waitFor(() =>
      expect(screen.getByLabelText(/I confirm the monitoring purpose/)).not.toBeDisabled(),
    )
    fireEvent.click(screen.getByLabelText(/I confirm the monitoring purpose/))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Submit request' }),
    )
    await screen.findByRole('dialog')
    await settled()
    expect(viLines()).toEqual([])
  }, 45_000)

  it('CustomerCreateRequest (PortalLayout) is English', async () => {
    render(<CustomerCreateRequestPage />)
    expect(await screen.findByText('Tạo yêu cầu giám sát')).toBeInTheDocument()
    await settled()
    act(() => setLanguage('en'))
    expect(
      await screen.findByText('Create Monitoring Request'),
    ).toBeInTheDocument()
    await settled()
    fireEvent.click(screen.getByRole('button', { name: 'Submit request' }))
    await settled()
    expect(viLines()).toEqual([])
  })
})

/* ---------- Support pages reachable from the customer sidebar ---------- */

const TICKET: SupportTicketDto = {
  id: 'tk-1',
  ticketCode: 'TK-0001',
  customerId: 'u-1',
  customerName: 'Customer',
  orderId: 'cus-ord-003',
  missionId: 'msn-1',
  category: 'ORDERS',
  subject: 'Hỏi về lịch bay',
  description: 'Tôi có thể dời lịch bay không?',
  priority: 'HIGH',
  status: 'WAITING_FOR_CUSTOMER',
  assignedStaffName: 'Nguyễn Văn Hỗ Trợ',
  openedAt: '2026-09-20T08:00:00Z',
  messages: [
    {
      id: 'm-1',
      ticketId: 'tk-1',
      senderId: 'u-1',
      senderName: 'Customer',
      senderRole: 'CUSTOMER',
      content: 'Tôi có thể dời lịch bay không?',
      createdAt: '2026-09-20T08:00:00Z',
    },
    {
      id: 'm-2',
      ticketId: 'tk-1',
      senderId: 's-1',
      senderName: 'Nguyễn Văn Hỗ Trợ',
      senderRole: 'STAFF',
      content: 'Được, trước giờ bay tối đa hai tiếng.',
      attachmentUrl: 'https://example.com/a.png',
      createdAt: '2026-09-20T09:00:00Z',
    },
  ],
}

const SUPPORT_ROUTES = [
  {
    name: 'HelpCenterHome',
    hash: '#help',
    vi: 'Chúng tôi có thể hỗ trợ bạn như thế nào?',
    en: 'How can we help you?',
  },
  {
    name: 'CustomerTicketsList',
    hash: '#help/tickets',
    vi: 'Yêu cầu hỗ trợ của tôi',
    en: 'My support tickets',
  },
  {
    name: 'CustomerTicketDetail',
    hash: '#help/tickets/tk-1',
    vi: 'Lịch sử trao đổi',
    en: 'Conversation',
  },
]

describe('Support pages i18n (vi -> en)', () => {
  beforeEach(() => {
    localStorage.setItem('fieldwise.accessToken', 'mock-customer-token')
    localStorage.setItem(
      'fieldwise.user',
      JSON.stringify({
        id: 'u-1',
        fullName: 'Customer',
        email: 'c@example.com',
        role: 'CUSTOMER',
      }),
    )
    authSession.setStatus('authenticated')
    vi.spyOn(supportApi, 'listTickets').mockResolvedValue([TICKET])
    vi.spyOn(supportApi, 'getTicketById').mockResolvedValue(TICKET)
    vi.spyOn(supportApi, 'getFaqArticles').mockResolvedValue([])
    vi.spyOn(supportApi, 'recordFaqFeedback').mockResolvedValue(undefined)
    vi.spyOn(supportApi, 'createTicket').mockResolvedValue({
      ...TICKET,
      id: 'tk-2',
      ticketCode: 'TK-0002',
      status: 'OPEN',
    })
  })
  afterEach(() => {
    // Unmount before resetting the hash so the router never re-renders the
    // landing page (GSAP / SVG path APIs jsdom lacks) while still mounted.
    cleanup()
    vi.restoreAllMocks()
    authSession.clear()
    window.location.hash = ''
  })

  it.each(SUPPORT_ROUTES)(
    '$name has no Vietnamese left after switching to English',
    async (route) => {
      window.location.hash = route.hash
      render(<Router />)
      expect(
        (await screen.findAllByText(route.vi, { exact: false })).length,
      ).toBeGreaterThan(0)
      await settled()
      expect(enLines()).toEqual([])

      act(() => setLanguage('en'))
      expect(
        (await screen.findAllByText(route.en, { exact: false })).length,
      ).toBeGreaterThan(0)
      await settled()
      expect(viLines()).toEqual([])
    },
  )

  it('help center: FAQ answers, feedback and empty search are English', async () => {
    window.location.hash = '#help'
    render(<Router />)
    await screen.findByText('Chúng tôi có thể hỗ trợ bạn như thế nào?')
    act(() => setLanguage('en'))
    fireEvent.click(
      await screen.findByRole('button', {
        name: /Why is my monitoring request still pending approval\?/,
      }),
    )
    fireEvent.click(await screen.findByRole('button', { name: 'No' }))
    await settled()
    expect(viLines()).toEqual([])

    fireEvent.change(screen.getByLabelText('Search for answers'), {
      target: { value: 'zzzzqqqq' },
    })
    expect(await screen.findByText('No articles found')).toBeInTheDocument()
    expect(viLines()).toEqual([])

    fireEvent.click(screen.getByRole('button', { name: 'Contact support' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    await settled()
    expect(viLines()).toEqual([])
  })

  it('create ticket dialog: validation, options and success view are English', async () => {
    window.location.hash = '#help/tickets'
    render(<Router />)
    await screen.findAllByText('Yêu cầu hỗ trợ của tôi')
    act(() => setLanguage('en'))
    fireEvent.click(
      await screen.findByRole('button', { name: '+ New support ticket' }),
    )
    await screen.findByRole('dialog')
    await settled()
    expect(viLines()).toEqual([])

    fireEvent.click(screen.getByRole('button', { name: 'Submit ticket' }))
    expect(
      await screen.findByText('Please enter a subject for your ticket.'),
    ).toBeInTheDocument()
    expect(viLines()).toEqual([])

    fireEvent.change(screen.getByLabelText(/Subject/), {
      target: { value: 'Need help' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit ticket' }))
    expect(
      await screen.findByText('Your support ticket has been created'),
    ).toBeInTheDocument()
    expect(viLines()).toEqual([])
  })

  it('ticket detail: reply failure and closed ticket notice are English', async () => {
    vi.spyOn(supportApi, 'addMessage').mockRejectedValue(new Error(''))
    window.location.hash = '#help/tickets/tk-1'
    render(<Router />)
    await screen.findByText('Lịch sử trao đổi')
    act(() => setLanguage('en'))
    fireEvent.change(await screen.findByLabelText('Your reply'), {
      target: { value: 'Thanks' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }))
    expect(
      await screen.findByText('Could not send your reply.'),
    ).toBeInTheDocument()
    expect(viLines()).toEqual([])

    vi.spyOn(supportApi, 'getTicketById').mockResolvedValue({
      ...TICKET,
      status: 'RESOLVED',
    })
    cleanup()
    render(<Router />)
    expect(await screen.findByText(/This ticket is closed/)).toBeInTheDocument()
    expect(viLines()).toEqual([])
  })

  it('context help widget on order and mission pages is English', async () => {
    window.location.hash = '#portal/customer/orders/cus-ord-003'
    render(<CustomerApp />)
    await screen.findAllByText('Chi tiết đơn hàng', { exact: false })
    act(() => setLanguage('en'))
    // The help widget lives in the order's support tab.
    fireEvent.click(await screen.findByRole('tab', { name: 'Support & FAQ' }))
    fireEvent.click(
      await screen.findByRole('button', {
        name: /Why is my monitoring request still pending approval\?/,
      }),
    )
    fireEvent.click(
      await screen.findByRole('button', { name: /^Create a support request for/ }),
    )
    await screen.findByRole('dialog')
    await settled()
    expect(viLines()).toEqual([])
  })
})
