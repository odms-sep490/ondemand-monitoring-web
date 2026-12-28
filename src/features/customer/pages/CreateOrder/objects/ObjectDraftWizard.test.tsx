import { ConfirmProvider } from '../../../../../shared/components/ui/ConfirmDialog'
import { afterEach, expect, it, vi } from 'vitest'
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from '@testing-library/react'
import {
  ApiError,
  setHttpTransport,
  resetHttpTransport,
} from '../../../../../shared/api/httpClient'
import { setLanguage } from '../../../../../shared/i18n'
import Wizard, { Editor } from './ObjectDraftWizard'
import { env } from '../../../../../config/env'
import { api, type Draft, type Selection, type Area } from './draft'

vi.mock('../components/MonitoringAreaMap', () => ({
  MonitoringAreaMap: ({
    onAreaChange,
  }: {
    onAreaChange: (g: Area['coverageArea']) => void
  }) => <button onClick={() => onAreaChange(area.coverageArea)}>draw</button>,
}))
const area: Area = {
  coverageArea: {
    type: 'Polygon',
    coordinates: [
      [
        [106, 10],
        [106.001, 10],
        [106.001, 10.001],
        [106, 10],
      ],
    ],
  },
  coverageAreaShape: 'POLYGON',
  coverageAreaCenter: null,
  radiusM: 10,
  address: 'FPT',
}
const draft: Draft = {
  id: 'draft',
  version: 3,
  updatedAt: '2026-01-01',
  expiresAt: '2026-01-31',
  body: { area, objects: [], step: 'OBJECTS', catalogVersion: 1 },
}
const catalog = {
  version: 1,
  settings: { objectLimit: 20, warnAt: 15 },
  types: [
    { code: 'WHOLE_AREA', allowManual: false, fields: [] },
    {
      code: 'BUILDING',
      allowManual: true,
      nameVi: 'Nhà',
      nameEn: 'House',
      fields: [{ fieldCode: 'HEIGHT', required: true }],
    },
  ],
  fields: [
    {
      code: 'HEIGHT',
      nameVi: 'Cao',
      nameEn: 'Height',
      kind: 'INTEGER',
      options: [],
    },
  ],
} as unknown as Selection
afterEach(() => {
  resetHttpTransport()
  cleanup()
  vi.restoreAllMocks()
})
it('previews a V1 draft, saves V2 only on confirmation without a legacy submission', async () => {
  const previous = env.objectServicesReadEnabled
  Object.assign(env, { objectServicesReadEnabled: true })
  try {
    setLanguage('vi')
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const proceed = vi.fn()
    let current: Draft = {
      ...draft,
      body: {
        ...draft.body,
        step: 'READY',
        objects: [
          {
            id: 'a',
            name: 'Alpha',
            description: '',
            typeCode: 'WHOLE_AREA',
            shape: 'WHOLE_AREA',
            geometry: null,
            answers: {},
            referenceIds: ['image'],
          },
        ],
      },
    }
    const writes: Draft[] = []
    const delta = { kept: 1, changed: 0, removed: 0, added: 0 }
    const applies: string[] = []
    setHttpTransport(async (input, init) => {
      const { pathname, searchParams } = new URL(input, 'http://localhost')
      const ok = (data: unknown) => Response.json({ success: true, data })
      if (pathname === '/api/monitoring-objects/service-features')
        return ok({ read: true, draft: true })
      if (pathname === '/api/monitoring-objects/catalog') return ok(catalog)
      if (pathname === '/api/order-drafts/draft') return ok(current)
      if (
        pathname.endsWith('/changes/preview') ||
        pathname.endsWith('/recovery')
      ) {
        const restore = pathname.endsWith('/recovery')
        if (restore && applies.at(-1) !== 'CHANGE') return ok(null)
        return ok({
          version: current.version,
          operationType: restore ? 'RESTORE' : 'REMOVE_SERVICE',
          canApply: true,
          confirmation: 'review-' + current.version,
          editedSince: restore,
          objects: delta,
          requests: delta,
          points: delta,
          photos: delta,
          applications: {
            ...delta,
            kept: 0,
            removed: restore ? 0 : 1,
            added: restore ? 1 : 0,
          },
          targets: ['Alpha'],
          totalApplications: restore ? 1 : 0,
          totalPhotos: 1,
          validation: { blockingIssues: [], warnings: [] },
        })
      }
      if (pathname.endsWith('/changes/apply')) {
        const payload = JSON.parse(String(init?.body))
        expect(payload.confirmation).toBe('review-' + current.version)
        expect(payload.operationId).toBeTruthy()
        applies.push(payload.operation)
        current = {
          ...current,
          version: current.version + 1,
          body: payload.body ?? writes[2].body,
        }
        return ok(current)
      }
      if (pathname === '/api/order-drafts/draft/service-options') {
        expect(searchParams.get('version')).toBe(String(current.version))
        return ok({
          draftVersion: current.version,
          catalogVersion: 1,
          serviceConfigVersion: 8,
          writable: true,
          validation: {
            completedObjectCount: 0,
            objectCount: 1,
            blockingIssues: [],
            warnings: [],
          },
          limits: { perObject: 5, perOrder: 50, warningPercent: 80 },
          rules: [],
          checklistAdvice: true,
          outputAdvice: true,
          byType: {
            WHOLE_AREA: [
              {
                serviceId: 'survey',
                compatibility: 'RECOMMENDED',
                guidanceVi: '',
                guidanceEn: '',
              },
            ],
          },
          services: [
            {
              id: 'survey',
              code: 'AREA',
              nameVi: 'Khảo sát',
              nameEn: 'Survey',
              descriptionVi: 'Toàn khu',
              descriptionEn: 'Entire area',
              outputs: [],
              checklists: [],
            },
          ],
        })
      }
      if (pathname === '/api/order-drafts/draft/services/validate') {
        expect(searchParams.get('version')).toBe(String(current.version))
        expect(JSON.parse(String(init?.body))).toMatchObject({
          step: 'SERVICES_READY',
          serviceApplications: [{ serviceId: 'survey', objectId: 'a' }],
        })
        return ok({ valid: true })
      }
      if (pathname === '/api/order-drafts') {
        if (init?.method === 'POST') {
          const payload = JSON.parse(String(init.body))
          expect(payload.version).toBe(current.version)
          current = {
            ...current,
            body: payload.body,
            version: current.version + 1,
          }
          writes.push(current)
          return ok(current)
        }
        return ok([{ ...current, count: 1, address: 'FPT' }])
      }
      throw new Error(pathname)
    })
    render(
      <Editor
        sessionId={current.id}
        draft={current}
        catalog={catalog}
        tr={(vi) => vi}
        features={{
          draft: true,
          read: true,
          admin: false,
          review: true,
          submit: false,
        }}
        onStep={() => {}}
        upgrade={() => {}}
        proceed={proceed}
      />,
    )
    const upgrade = await screen.findByText('Chọn dịch vụ')
    expect(writes).toHaveLength(0)
    fireEvent.click(upgrade)
    await screen.findByText('Chọn 1 dịch vụ chính cho từng đối tượng.')
    expect(writes[0].body).toMatchObject({
      schemaVersion: 2,
      step: 'SERVICES',
      serviceConfigVersion: 8,
      objects: [{ id: 'a', referenceIds: ['image'] }],
    })
    await screen.findByText('Dịch vụ cho đối tượng')
    expect(screen.queryByText('Chọn dịch vụ')).toBeNull()
    expect(proceed).not.toHaveBeenCalled()
    expect(writes).toHaveLength(1)
    fireEvent.click(await screen.findByRole('button', { name: 'Chọn' }))
    await waitFor(() =>
      expect(screen.getByText('Tiếp tục').closest('button')).toBeEnabled(),
    )
    fireEvent.click(screen.getByText('Tiếp tục'))
    await screen.findByText('Đã xác nhận dịch vụ.')
    expect(writes).toHaveLength(3)
    expect(writes[2].body).toMatchObject({
      step: 'SERVICES_READY',
      objects: [{ id: 'a', referenceIds: ['image'] }],
      serviceApplications: [{ objectId: 'a', serviceId: 'survey' }],
    })
    await screen.findByText('Đã xác nhận dịch vụ.')
    expect(screen.queryByRole('button', { name: 'Gỡ' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Bỏ chọn/ })).toBeNull()
    expect(
      screen.getByText('Chỉnh sửa dịch vụ').closest('button'),
    ).toBeEnabled()
    expect(proceed).not.toHaveBeenCalled()
    expect(writes).toHaveLength(3)
    fireEvent.click(screen.getByText('Chỉnh sửa dịch vụ'))
    await waitFor(() => expect(writes).toHaveLength(4))
    fireEvent.click(screen.getByText('Gỡ'))
    fireEvent.click(await screen.findByText('Hủy'))
    await waitFor(() =>
      expect(screen.queryByText('Gỡ dịch vụ đã chọn?')).toBeNull(),
    )
    expect(applies).toEqual([])
    expect(screen.queryByText('Hoàn tác thay đổi')).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: 'Gỡ' }))
    const removal = await screen.findByRole('dialog')
    expect(removal).toHaveTextContent('Dịch vụ sẽ gỡ')
    expect(removal).toHaveTextContent('Khảo sát')
    fireEvent.click(await screen.findByText('Gỡ dịch vụ'))
    await waitFor(() => expect(applies).toEqual(['CHANGE']))
    fireEvent.click(await screen.findByText('Hoàn tác thay đổi'))
    await screen.findByText(/Bạn đã sửa tiếp/)
    fireEvent.click(await screen.findByRole('button', { name: 'Khôi phục' }))
    await screen.findByText('Đã xác nhận dịch vụ.')
    expect(applies).toEqual(['CHANGE', 'RESTORE'])
    expect(screen.queryByText('Hoàn tác thay đổi')).toBeNull()
    expect(writes).toHaveLength(4)
    fireEvent.click(screen.getByText('Quay lại'))
    await waitFor(() => expect(writes).toHaveLength(5))
    expect(writes[4].body).toMatchObject({
      step: 'OBJECTS',
      schemaVersion: 2,
      objects: [{ id: 'a', referenceIds: ['image'] }],
      serviceApplications: [{ objectId: 'a', serviceId: 'survey' }],
    })
  } finally {
    Object.assign(env, { objectServicesReadEnabled: previous })
  }
})
it('starts with the map without listing or reopening drafts', async () => {
  setLanguage('vi')
  const list = vi.spyOn(api, 'list')
  vi.spyOn(api, 'catalog').mockResolvedValue(catalog)
  render(
    <ConfirmProvider>
      <Wizard legacy={() => {}} />
    </ConfirmProvider>,
  )
  await screen.findByText('draw')
  expect(list).not.toHaveBeenCalled()
  expect(screen.queryByText('Mở lại')).toBeNull()
  fireEvent.click(screen.getByText('Hủy tạo đơn'))
  expect(await screen.findByText('Hủy tạo đơn?')).toBeTruthy()
  fireEvent.click(screen.getByText('Tiếp tục chỉnh sửa'))
  expect(screen.queryByText('Hủy tạo đơn?')).toBeNull()
  expect(screen.getByText('draw')).toBeTruthy()
})
async function setup(proceed?: (draft: Draft) => void) {
  setLanguage('vi')
  vi.spyOn(api, 'list').mockResolvedValue([
    { ...draft, count: 0, address: 'FPT' },
  ])
  vi.spyOn(api, 'catalog').mockResolvedValue(catalog)
  vi.spyOn(api, 'get').mockResolvedValue(draft)
  vi.spyOn(api, 'inspect').mockResolvedValue({
    zones: [],
    pairs: [],
    split: [],
  })
  const save = vi
    .spyOn(api, 'save')
    .mockImplementation(async (id, version, body) => ({
      ...draft,
      id,
      version: version + 1,
      body,
    }))
  render(
    <Editor
      sessionId={draft.id}
      draft={draft}
      catalog={catalog}
      tr={(vi) => vi}
      onStep={() => {}}
      upgrade={() => {}}
      proceed={proceed}
    />,
  )
  await screen.findByText('Tự vẽ')
  return save
}
it('saves one whole area and confirms it without submitting an order', async () => {
  const save = await setup()
  expect(screen.queryByText('Sửa khu vực')).toBeNull()
  fireEvent.click(screen.getByText('Toàn khu vực'))
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
  expect(save.mock.calls[0][2].objects).toMatchObject([
    { shape: 'WHOLE_AREA', geometry: null },
  ])
  fireEvent.click(screen.getByText('Tiếp tục'))
  expect(
    screen.getByText(
      'Vui lòng nhập đầy đủ Tên khu vực và Mô tả trước khi tiếp tục.',
    ),
  ).toBeInTheDocument()
  expect(save).toHaveBeenCalledTimes(1)

  fireEvent.change(screen.getByPlaceholderText(/Ưu tiên khu nhà chính/), {
    target: { value: 'Khu vực tòa nhà chính và sân trước' },
  })
  fireEvent.click(screen.getByText('Tiếp tục'))
  await screen.findByText('Đã xác nhận đối tượng')
  expect(save.mock.calls[1][1]).toBe(4)
  expect(save).toHaveBeenCalledTimes(2)
})
it('allows going back to area selection from the bottom action bar', async () => {
  await setup()
  fireEvent.click(screen.getByText('Quay lại'))
  await screen.findByText('Tiếp tục')
  expect(screen.getByText('Quay lại')).toBeTruthy()
})
it('advances directly from object selection to the service picker when V2 service draft is enabled', async () => {
  setLanguage('vi')
  let current: Draft = {
    ...draft,
    body: {
      ...draft.body,
      objects: [
        {
          id: 'a',
          name: 'Alpha',
          description: 'Khu vực khảo sát toàn bộ',
          typeCode: 'WHOLE_AREA',
          shape: 'WHOLE_AREA',
          geometry: null,
          answers: {},
        },
      ],
    },
  }
  const onStep = vi.fn()
  const writes: Draft[] = []
  setHttpTransport(async (input, init) => {
    const { pathname } = new URL(input, 'http://localhost')
    const ok = (data: unknown) => Response.json({ success: true, data })
    if (pathname === '/api/order-drafts/draft/service-options') {
      return ok({
        draftVersion: current.version,
        catalogVersion: 1,
        serviceConfigVersion: 1,
        writable: true,
        validation: {
          completedObjectCount: 0,
          objectCount: 1,
          blockingIssues: [],
          warnings: [],
        },
        limits: {
          perObject: 1,
          perOrder: 50,
          customPerObject: 1,
          customPerOrder: 10,
          warningPercent: 80,
        },
        rules: [],
        checklistAdvice: true,
        outputAdvice: true,
        allowCustom: false,
        allowBulk: false,
        allowPhotos: false,
        customOutputs: [],
        byType: {
          WHOLE_AREA: [
            {
              serviceId: 'survey',
              compatibility: 'RECOMMENDED',
              configured: true,
              displayOrder: 1,
              guidanceVi: '',
              guidanceEn: '',
            },
          ],
        },
        services: [
          {
            id: 'survey',
            code: 'AREA_MONITORING',
            nameVi: 'Khảo sát và ghi nhận hiện trạng',
            nameEn: 'Site survey',
            descriptionVi: 'Ghi nhận tổng quan',
            descriptionEn: 'Overview',
            outputs: [],
            checklists: [],
          },
        ],
      })
    }
    if (pathname === '/api/order-drafts' && init?.method === 'POST') {
      const payload = JSON.parse(String(init.body))
      current = { ...current, version: current.version + 1, body: payload.body }
      writes.push(current)
      return ok(current)
    }
    throw new Error(pathname)
  })
  render(
    <Editor
      sessionId={current.id}
      draft={current}
      catalog={catalog}
      tr={(vi) => vi}
      features={{
        draft: true,
        read: true,
        admin: false,
        review: true,
        submit: false,
      }}
      onStep={onStep}
      upgrade={() => {}}
    />,
  )
  fireEvent.click(await screen.findByText('Tiếp tục'))
  await screen.findByText('Dịch vụ cho đối tượng')
  expect(screen.queryByText('Đã xác nhận đối tượng')).toBeNull()
  expect(writes[0]?.body).toMatchObject({
    schemaVersion: 2,
    step: 'SERVICES',
    serviceConfigVersion: 1,
  })
  await waitFor(() => expect(onStep).toHaveBeenLastCalledWith(2))
})
it('hands the confirmed version to the service step without sending an order', async () => {
  const proceed = vi.fn()
  const save = await setup(proceed)
  fireEvent.click(screen.getByText('Toàn khu vực'))
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
  fireEvent.change(screen.getByPlaceholderText(/Ưu tiên khu nhà chính/), {
    target: { value: 'Khu vực khảo sát' },
  })
  expect(screen.queryByText('Chọn dịch vụ')).toBeNull()
  fireEvent.click(screen.getByText('Tiếp tục'))
  fireEvent.click(await screen.findByText('Chọn dịch vụ'))
  expect(proceed).toHaveBeenCalledWith(
    expect.objectContaining({
      id: draft.id,
      version: 5,
      body: save.mock.calls[1][2],
    }),
  )
})
it('draws without Overpass and coalesces edits with an estimated height', async () => {
  const save = await setup()
  fireEvent.click(screen.getByText('Tự vẽ'))
  fireEvent.click(screen.getByText('draw'))
  fireEvent.click(screen.getByText('Thêm đối tượng'))
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
  const name = screen.getByDisplayValue('Nhà')
  fireEvent.change(name, { target: { value: 'abc' } })
  fireEvent.change(name, { target: { value: 'New' } })
  fireEvent.change(screen.getByLabelText('Chiều cao ước tính (m)'), {
    target: { value: '24' },
  })
  expect(save).toHaveBeenCalledTimes(1)
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2), { timeout: 4000 })
  expect(save.mock.calls[1][2].objects).toMatchObject([
    { name: 'New', answers: { HEIGHT: { unknown: false, value: 24 } } },
  ])
}, 10000)
it('retains unsaved edits after a conflict and syncs when reloading latest', async () => {
  const save = await setup()
  save.mockRejectedValue(
    new ApiError('conflict', {
      method: 'POST',
      path: '/api/order-drafts',
      status: 409,
    }),
  )
  fireEvent.click(screen.getByText('Toàn khu vực'))
  const reloadBtn = await screen.findByText('Tải bản mới nhất')
  expect(screen.queryByText('Đối chiếu')).toBeNull()
  expect(screen.queryByText(/Phiên bản trên máy chủ/)).toBeNull()
  expect(screen.getByDisplayValue('Toàn khu vực')).toBeTruthy()
  expect(save).toHaveBeenCalledTimes(1)
  fireEvent.click(reloadBtn)
  await waitFor(() =>
    expect(screen.queryByText('Tải bản mới nhất')).toBeNull(),
  )
})

it('creates a server draft from the checked area without using object search', async () => {
  setLanguage('vi')
  const routes: string[] = []
  setHttpTransport(async (input, init) => {
    const { pathname } = new URL(input, 'http://localhost')
    const route = (init?.method ?? 'GET') + ' ' + pathname
    routes.push(route)
    function ok(data: unknown) {
      return Response.json({ success: true, data })
    }
    if (route === 'GET /api/order-drafts') return ok([])
    if (route === 'GET /api/monitoring-objects/catalog') return ok(catalog)
    if (route === 'POST /api/orders/area-validation')
      return ok({
        status: 'VALID',
        warnings: [],
        errors: [],
        outside: [],
        areaM2: 6000,
        operatingAreaName: 'Demo',
        representativePoint: { latitude: 10.0002, longitude: 106.0007 },
      })
    if (pathname === '/api/geocoding/reverse') return ok({ displayName: 'FPT' })
    if (route === 'POST /api/order-drafts/sessions') {
      const payload = JSON.parse(String(init?.body))
      expect(payload.version).toBe(0)
      expect(payload.body.area.address).toBe('FPT')
      return ok({ ...payload, version: 1 })
    }
    throw new Error(route)
  })
  render(<Wizard legacy={() => {}} />)
  fireEvent.click(await screen.findByText('draw'))
  fireEvent.click(screen.getByText('Tiếp tục'))
  await waitFor(() =>
    expect(routes).toContain('POST /api/order-drafts/sessions'),
  )
  expect(routes).not.toContain('GET /api/order-drafts')
}, 10000)

it('preserves session draft across unmount and resumes on reload without resetting to area selection', async () => {
  setLanguage('vi')
  const draftId = '11111111-2222-4333-8444-555555555555'
  const owner = 'customer-1'
  sessionStorage.setItem(
    'fieldwise.user',
    JSON.stringify({
      id: owner,
      fullName: 'Customer',
      email: 'c@example.com',
      role: 'CUSTOMER',
    }),
  )
  sessionStorage.setItem('fieldwise.accessToken', 'tok')
  sessionStorage.setItem(
    'odms.order.creation.v1',
    JSON.stringify({
      id: draftId,
      owner,
      at: Date.now(),
      server: true,
      areaMode: false,
    }),
  )
  vi.stubGlobal('performance', {
    getEntriesByType: () => [{ type: 'reload' }],
  })
  const leaves: string[] = []
  const restoredDraft: Draft = {
    ...draft,
    id: draftId,
    version: 4,
    body: {
      area,
      step: 'SERVICES',
      catalogVersion: 1,
      schemaVersion: 2,
      serviceConfigVersion: 1,
      serviceApplications: [],
      customServiceRequests: [],
      pairReasons: [],
      objects: [
        {
          id: 'obj-1',
          name: 'Nhà',
          description: '',
          typeCode: 'BUILDING',
          shape: 'POLYGON',
          geometry: area.coverageArea,
          answers: {},
        },
      ],
    },
  }
  const previousRead = env.objectServicesReadEnabled
  Object.assign(env, { objectServicesReadEnabled: true })
  try {
    setHttpTransport(async (input) => {
      const url = new URL(input, 'http://localhost')
      const ok = (data: unknown) => Response.json({ success: true, data })
      if (url.pathname.endsWith('/session') && url.searchParams.get('leave') === 'true') {
        leaves.push(url.pathname)
        return ok(true)
      }
      if (url.pathname === `/api/order-drafts/${draftId}/session/resume`) {
        return ok(2)
      }
      if (url.pathname === `/api/order-drafts/${draftId}`) {
        return ok(restoredDraft)
      }
      if (url.pathname === '/api/monitoring-objects/catalog') return ok(catalog)
      if (url.pathname === '/api/monitoring-objects/service-features') {
        return ok({ read: true, draft: true, admin: false, review: true, submit: false })
      }
      if (url.pathname === `/api/order-drafts/${draftId}/service-options`) {
        return ok({
          draftVersion: 4,
          catalogVersion: 1,
          serviceConfigVersion: 1,
          writable: true,
          validation: { completedObjectCount: 0, objectCount: 1, blockingIssues: [], warnings: [] },
          limits: { perObject: 1, perOrder: 50, customPerObject: 1, customPerOrder: 10, warningPercent: 80 },
          rules: [],
          checklistAdvice: true,
          outputAdvice: true,
          allowCustom: false,
          allowBulk: false,
          allowPhotos: false,
          customOutputs: [],
          byType: { BUILDING: [] },
          services: [],
        })
      }
      throw new Error(url.pathname + url.search)
    })
    const view = render(
      <ConfirmProvider>
        <Wizard legacy={() => {}} />
      </ConfirmProvider>,
    )
    await screen.findByText('Dịch vụ cho đối tượng')
    expect(screen.queryByText('Xác nhận khu vực')).toBeNull()
    view.unmount()
    await Promise.resolve()
    expect(leaves).toEqual([])
    expect(sessionStorage.getItem('odms.order.creation.v1')).toBeTruthy()
  } finally {
    Object.assign(env, { objectServicesReadEnabled: previousRead })
    sessionStorage.clear()
    vi.unstubAllGlobals()
  }
})

it('blocks continuing when estimated height is missing or exceeds maximum', async () => {
  const save = await setup()
  fireEvent.click(screen.getByText('Tự vẽ'))
  fireEvent.click(screen.getByText('draw'))
  fireEvent.click(screen.getByText('Thêm đối tượng'))
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
  expect(screen.getByText('Thiếu: Mô tả, Chiều cao')).toBeInTheDocument()

  fireEvent.change(screen.getByPlaceholderText(/Tòa A/), {
    target: { value: 'Kiểm tra mặt đứng tòa A' },
  })
  expect(screen.getByText('Thiếu: Chiều cao')).toBeInTheDocument()
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2), { timeout: 4000 })
  await waitFor(() =>
    expect(screen.getByText('Tiếp tục').closest('button')).toBeEnabled(),
  )
  fireEvent.click(screen.getByText('Tiếp tục'))
  expect(
    screen.getByText(
      'Vui lòng nhập chiều cao ước tính để phục vụ xin phép bay.',
    ),
  ).toBeInTheDocument()
  expect(save).toHaveBeenCalledTimes(2)

  const heightInput = screen.getByLabelText('Chiều cao ước tính (m)')
  fireEvent.change(heightInput, { target: { value: '150' } })
  expect(
    screen.getAllByText('Chiều cao ước tính quá lớn (tối đa 120 m).').length,
  ).toBeGreaterThanOrEqual(1)
  await waitFor(() => expect(save).toHaveBeenCalledTimes(3), { timeout: 4000 })
  fireEvent.click(screen.getByText('Tiếp tục'))
  expect(screen.queryByText('Đã xác nhận đối tượng')).toBeNull()
  expect(save).toHaveBeenCalledTimes(3)
}, 10000)
