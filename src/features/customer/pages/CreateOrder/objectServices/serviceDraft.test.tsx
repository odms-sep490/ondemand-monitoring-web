import { afterEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ApiError } from '../../../../../shared/api/httpClient'
import * as http from '../../../../../shared/api/httpClient'
import { api, type Draft } from '../objects/draft'
import { ServicePreview } from './ServicePreview'
import { ServicePicker } from './ServicePicker'
import { allocate } from './scopeAllocation'
import { AllocationDialog } from './AllocationDialog'
import { coversPoint } from './pointCoverage'
import { BulkPanel, ServiceMatrix } from './BulkPanel'
import {
  choose,
  photoUsage,
  separate,
  normalizeSearch,
  removeSelection,
  selectionRows,
} from './selection'
import { useState } from 'react'
import { ServiceRequirements } from './ServiceRequirements'
import { adaptServices, saveDraft, scopedEdit } from './serviceDraft'
import type { ServiceOptions } from './contract'

const draft: Draft = {
  id: 'd',
  version: 4,
  updatedAt: 'now',
  expiresAt: 'later',
  body: {
    step: 'READY',
    catalogVersion: 3,
    area: {
      address: 'Site',
      coverageAreaShape: 'POLYGON',
      radiusM: 0,
      coverageAreaCenter: null,
      coverageArea: {
        type: 'Polygon',
        coordinates: [
          [
            [106, 10],
            [106, 11],
            [107, 11],
            [106, 10],
          ],
        ],
      },
    },
    objects: [
      {
        id: 'a',
        name: 'Alpha',
        typeCode: 'WHOLE_AREA',
        description: '',
        geometry: null,
        shape: 'WHOLE_AREA',
        referenceIds: ['photo'],
        answers: {},
      },
    ],
    reasons: { signature: 'Independent structures' },
  },
}
const options: ServiceOptions = {
  draftVersion: 4,
  catalogVersion: 3,
  serviceConfigVersion: 2,
  writable: true,
  allowCustom: true,
  allowBulk: true,
  allowPhotos: true,
  checklistAdvice: true,
  outputAdvice: true,
  limits: {
    perObject: 5,
    perOrder: 50,
    customPerObject: 3,
    customPerOrder: 10,
    warningPercent: 80,
  },
  byType: {
    WHOLE_AREA: [
      {
        serviceId: 's',
        compatibility: 'RECOMMENDED',
        configured: true,
        displayOrder: 1,
        guidanceEn: '',
        guidanceVi: '',
      },
    ],
  },
  services: [
    {
      id: 's',
      code: 'survey',
      nameVi: 'Khảo sát',
      nameEn: 'Survey',
      descriptionVi: '',
      descriptionEn: '',
      outputs: [{ id: 'o', name: 'Photo', format: 'jpg' }],
      checklists: [{ content: 'Inspect all', required: true }],
    },
  ],
  rules: [],
  validation: {
    valid: false,
    completedObjectCount: 0,
    objectCount: 1,
    serviceApplicationCount: 0,
    customRequestCount: 0,
    managerReviewCount: 0,
    blockingIssues: [],
    warnings: [],
  },
}
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})
it('requires a single explicit destination on a shared split edge and retains the application', async () => {
  const body = choose(
    adaptServices(structuredClone(draft), options),
    'a',
    's',
    options,
  )
  const app = body.serviceApplications[0]
  const p = {
    id: 'poi',
    longitude: 106.5,
    latitude: 10.5,
    description: 'Roof',
    position: 0,
  }
  app.focusPoints = [p]
  app.notes = 'retained'
  const parent = body.objects[0]
  parent.typeCode = 'BUILDING'
  parent.shape = 'POLYGON'
  parent.geometry = body.area.coverageArea
  const parts = [106, 106.5].map((x, i) => ({
    ...parent,
    id: 'part' + i,
    name: 'Part ' + i,
    splitFrom: 'a',
    geometry: {
      type: 'Polygon' as const,
      coordinates: [
        [
          [x, 10],
          [x + 0.5, 10],
          [x + 0.5, 11],
          [x, 11],
          [x, 10],
        ] as [number, number][],
      ],
    },
  }))
  expect(() => allocate(body, parts, {})).toThrow()
  vi.spyOn(api, 'serviceOptions').mockResolvedValue(options)
  const accept = vi.fn()
  render(
    <AllocationDialog
      body={body}
      saved={{ ...draft, body }}
      items={parts}
      tr={(_, en) => en}
      cancel={vi.fn()}
      accept={accept}
    />,
  )
  expect(await screen.findByText(/Shared boundary/)).toBeTruthy()
  const preview = screen.getByRole('button', { name: 'Preview' })
  expect(preview.hasAttribute('disabled')).toBe(true)
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'part1' } })
  fireEvent.click(preview)
  expect(accept.mock.calls[0][0].serviceApplications).toEqual([
    { ...app, objectId: 'part1' },
  ])
  expect(body.serviceApplications[0].objectId).toBe('a')
})
it('keeps shared requests until their last object is removed and removes orphan pair reasons', () => {
  const body = adaptServices(structuredClone(draft), options)
  body.objects.push({ ...body.objects[0], id: 'b' })
  const req = {
    requestId: 'shared',
    name: 'Survey',
    description: 'Both',
    purpose: '',
    expectedResult: '',
    referenceIds: ['img'],
  }
  const both = choose(choose(body, 'a', req, options), 'b', req, options)
  both.pairReasons = [
    {
      objectId: 'a',
      a: both.serviceApplications[0].applicationId,
      b: 'other',
      reason: 'test',
    },
  ]
  const one = allocate(both, [body.objects[1]], {})
  expect(one.customServiceRequests).toEqual([req])
  expect(one.pairReasons).toEqual([])
  expect(one.serviceApplications).toEqual([both.serviceApplications[1]])
  expect(allocate(one, [], {})).toMatchObject({
    step: 'OBJECTS',
    objects: [],
    serviceApplications: [],
    customServiceRequests: [],
  })
})
it('distinguishes points inside holes from points on their boundary', () => {
  const p = {
    id: 'p',
    longitude: 106.5,
    latitude: 10.5,
    description: '',
    position: 0,
  }
  const g = {
    type: 'Polygon' as const,
    coordinates: [
      [
        [106, 10],
        [107, 10],
        [107, 11],
        [106, 11],
        [106, 10],
      ],
      [
        [106.4, 10.4],
        [106.6, 10.4],
        [106.6, 10.6],
        [106.4, 10.6],
        [106.4, 10.4],
      ],
    ] as [number, number][][],
  }
  expect(coversPoint(g, p)).toBe(false)
  expect(coversPoint(g, { ...p, longitude: 106.4 })).toBe(true)
  expect(coversPoint(g, { ...p, longitude: 106 })).toBe(true)
})
it('retains hidden targets, previews the exact subset and requires a fresh confirmation', async () => {
  const body = adaptServices(draft, options)
  body.objects = [
    ...body.objects,
    { ...body.objects[0], id: 'b', name: 'Beta' },
  ]
  const props = {
    body,
    options,
    rows: selectionRows(body, options),
    label: { empty: 'empty', attention: 'attention', done: 'done' },
    tr: (_: string, en: string) => en,
  }
  const applied = vi.fn()
  const delta = { added: 0, removed: 0, kept: 0, changed: 0 }
  const row = {
    added: 1,
    existing: 0,
    total: 1,
    removed: 0,
    blocked: [],
    needs: [],
    objectId: 'b',
  }
  const info = {
    version: 4,
    confirmation: 'ok',
    targets: ['Beta'],
    objects: delta,
    photos: delta,
    applications: { ...delta, added: 1 },
    points: delta,
    requests: delta,
    validation: options.validation,
    totalApplications: 1,
    totalPhotos: 0,
  }
  const request = vi
    .spyOn(http, 'apiRequest')
    .mockResolvedValueOnce({
      ...info,
      canApply: false,
      bulk: {
        orderLimit: 50,
        rows: [{ ...row, objectId: 'a', blocked: ['LIMIT_EXCEEDED'] }, row],
      },
    })
    .mockResolvedValueOnce({
      ...info,
      canApply: true,
      bulk: { orderLimit: 50, rows: [row] },
    })
    .mockResolvedValueOnce({ ...draft, version: 5 })
  render(
    <BulkPanel
      {...props}
      types={{}}
      initial="a"
      saved={draft}
      applied={applied}
      close={vi.fn()}
    />,
  )
  expect(screen.queryByText(/0\/0/)).toBeNull()
  expect(screen.getByLabelText(/Survey/)).toBeDisabled()
  fireEvent.click(screen.getByText('Select visible (2)'))
  fireEvent.change(screen.getByPlaceholderText('Filter objects'), {
    target: { value: 'Beta' },
  })
  expect(screen.getByText(/1 hidden/)).toBeTruthy()
  fireEvent.click(screen.getByLabelText(/Survey/))
  fireEvent.click(screen.getByText('Preview (2)'))
  fireEvent.click(await screen.findByText('Select valid targets only (1)'))
  expect(applied).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Preview (1)'))
  fireEvent.click(await screen.findByText('Confirm changes (1)'))
  await waitFor(() =>
    expect(applied).toHaveBeenCalledWith(
      expect.objectContaining({ version: 5 }),
    ),
  )
  expect(request.mock.calls[0][1]?.body).toMatchObject({
    bulk: { targets: ['a', 'b'] },
  })
  expect(request.mock.calls[2][1]?.body).toMatchObject({
    operation: 'BULK',
    confirmation: 'ok',
    bulk: {
      mode: 'ADD',
      targets: ['b'],
      selections: [{ source: 'CATALOG', id: 's' }],
    },
  })
})
it('defaults bulk mode to REPLACE when all objects already have a primary service', () => {
  const withServices = {
    ...adaptServices(draft, options),
    objects: [
      draft.body.objects[0],
      { ...draft.body.objects[0], id: 'b', name: 'Beta' },
    ],
  }
  const assigned = choose(choose(withServices, 'a', 's', options), 'b', 's', options)
  render(
    <BulkPanel
      saved={{ ...draft, body: assigned }}
      body={assigned}
      options={{ ...options, limits: { ...options.limits, perObject: 1 } }}
      rows={selectionRows(assigned, {
        ...options,
        limits: { ...options.limits, perObject: 1 },
      })}
      label={{ empty: 'empty', attention: 'attention', done: 'done' }}
      types={{}}
      initial="a"
      applied={vi.fn()}
      close={vi.fn()}
      tr={(vi) => vi}
    />,
  )
  const checkboxes = screen.getAllByRole('checkbox') as HTMLInputElement[]
  expect(checkboxes.every((c) => !c.disabled)).toBe(true)
  expect(screen.getByRole('button', { name: 'Đổi dịch vụ đồng loạt' })).toBeTruthy()
  fireEvent.click(screen.getByText('Chọn tất cả (2)'))
  expect(screen.getByText(/Đang chọn 2\/2 · Đề xuất/)).toBeTruthy()
})
it('links service matrix rows back to the matching object', () => {
  const body = choose(adaptServices(draft, options), 'a', 's', options)
  const open = vi.fn()
  render(
    <ServiceMatrix
      {...{ body, options, open }}
      rows={selectionRows(body, options)}
      label={{ empty: 'empty', attention: 'attention', done: 'done' }}
      tr={(_, en) => en}
    />,
  )
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.getByText('Survey')).toBeInTheDocument()
  fireEvent.click(screen.getByText('Alpha (1)'))
  expect(open).toHaveBeenCalledWith('a')
  expect(screen.getByText('✓')).toBeTruthy()
})
it('accepts only a custom service after entering details and explicitly choosing advice or output', async () => {
  const data = { ...options, customOutputs: options.services[0].outputs }
  const initial = adaptServices(draft, data)
  let latest = initial
  function Form() {
    const [body, set] = useState(initial)
    return (
      <ServiceRequirements
        saved={draft}
        item={body.objects[0]}
        body={body}
        options={data}
        locked={false}
        busy={false}
        failed={false}
        edit={(v) => {
          latest = v
          set(v)
        }}
        tr={(vi) => vi}
      />
    )
  }
  render(<Form />)
  fireEvent.click(screen.getByText('+ Yêu cầu khác'))
  fireEvent.change(await screen.findByLabelText(/Tên yêu cầu/), {
    target: { value: 'Survey' },
  })
  fireEvent.change(screen.getByLabelText('Mô tả yêu cầu'), {
    target: { value: 'Inspect these two buildings' },
  })
  expect(selectionRows(latest, data)[0].status).toBe('attention')
  fireEvent.click(screen.getByText('Nhờ tư vấn sản phẩm bàn giao'))
  expect(selectionRows(latest, data)[0].status).toBe('done')
  fireEvent.click(screen.getByText('Nhờ tư vấn sản phẩm bàn giao'))
  fireEvent.click(screen.getByText(/Photo jpg/))
  expect(latest.serviceApplications[0].outputIds).toEqual(['o'])
  expect(selectionRows(latest, data)[0].status).toBe('done')
  expect(screen.getByText('Yêu cầu dịch vụ riêng')).toBeVisible()
  fireEvent.click(screen.getByText('Ghi chú và vị trí cần chú ý'))
  fireEvent.change(screen.getByLabelText('Ghi chú'), {
    target: { value: 'Left side' },
  })
  expect(latest.serviceApplications[0].notes).toBe('Left side')
})
it('omits requirements drawer trigger for catalog selections and loads custom object photo only on demand', async () => {
  const load = vi
    .spyOn(http, 'apiRequest')
    .mockRejectedValue(new Error('offline'))
  const catalogBody = choose(adaptServices(draft, options), 'a', 's', options)
  const { unmount } = render(
    <ServiceRequirements
      saved={{ ...draft, body: catalogBody }}
      body={catalogBody}
      item={catalogBody.objects[0]}
      edit={vi.fn()}
      tr={(vi) => vi}
      options={options}
      busy={false}
      failed={false}
      locked={false}
      lockUpload={vi.fn()}
      photoLimits={{
        photosPerOrder: 30,
        photosPerObject: 5,
        photoMb: 10,
        totalMb: 100,
      }}
    />,
  )
  expect(screen.queryByText('Yêu cầu và đầu ra')).toBeNull()
  unmount()

  const customRequest = {
    requestId: 'req-1',
    name: 'Custom survey',
    description: 'Inspect these buildings carefully',
    purpose: '',
    expectedResult: '',
    referenceIds: [],
  }
  const body = choose(adaptServices(draft, options), 'a', customRequest, options)
  const edit = vi.fn()
  render(
    <ServiceRequirements
      saved={{ ...draft, body }}
      body={body}
      item={body.objects[0]}
      edit={edit}
      tr={(vi) => vi}
      options={options}
      busy={false}
      failed={false}
      locked={false}
      lockUpload={vi.fn()}
      photoLimits={{
        photosPerOrder: 30,
        photosPerObject: 5,
        photoMb: 10,
        totalMb: 100,
      }}
    />,
  )
  fireEvent.click(screen.getByText('Yêu cầu và đầu ra'))
  fireEvent.click(await screen.findByText(/Ảnh riêng cho đối tượng/))
  const reuse = await screen.findByText('Dùng ảnh đã lưu')
  expect(load).not.toHaveBeenCalled()
  fireEvent.click(reuse)
  fireEvent.click(await screen.findByText('Dùng ảnh'))
  expect(load).toHaveBeenCalledTimes(1)
  expect(load.mock.calls[0][0]).toBe('/api/order-drafts/d/references/photo')
  expect(edit.mock.calls[0][0].serviceApplications[0].referenceIds).toEqual([
    'photo',
  ])
})
it('shares a request without copying local details and splits without duplicating photos', () => {
  const initial = adaptServices(draft, options)
  initial.objects = [
    ...initial.objects,
    { ...initial.objects[0], id: 'b', referenceIds: [] },
  ]
  const request = {
    requestId: 'r',
    name: 'Survey',
    description: 'Survey the whole building',
    purpose: '',
    expectedResult: '',
    referenceIds: ['photo'],
  }
  const one = choose(initial, 'a', request, options)
  one.serviceApplications[0].notes = 'Private'
  one.serviceApplications[0].referenceIds = ['photo', 'extra']
  const two = choose(one, 'b', request, options)
  expect(two.serviceApplications[1].notes).toBe('')
  expect(two.customServiceRequests).toHaveLength(1)
  expect(photoUsage(two).all.size).toBe(2)
  expect(photoUsage(two).objects.get('b')?.size).toBe(1)
  const split = separate(two, two.serviceApplications[0], request)
  expect(split.customServiceRequests[1]).toMatchObject({
    sourceRequestId: 'r',
    referenceIds: ['photo'],
  })
  expect(split.serviceApplications[0].notes).toBe('Private')
  expect(split.serviceApplications[1]).toEqual(two.serviceApplications[1])
  expect(
    removeSelection(split, split.serviceApplications[0].applicationId)
      .customServiceRequests,
  ).toEqual([request])
  const dup = choose(
    one,
    'a',
    { ...request, requestId: 'r2', name: ' SURVEY  ' },
    options,
  )
  dup.serviceApplications.forEach((a) => {
    a.outputAdvice = true
  })
  expect(selectionRows(dup, options)[0].status).toBe('attention')
})
it('selects explicitly, keeps the choice through filtering and requires server confirmation', async () => {
  const initial = {
    ...adaptServices(draft, options),
    step: 'SERVICES' as const,
  }
  const load = vi.spyOn(api, 'serviceOptions').mockResolvedValue(options)
  const validate = vi
    .spyOn(api, 'validateServices')
    .mockResolvedValue({ ...options.validation, valid: true })
  const changed = vi.fn()
  function Harness() {
    const [body, set] = useState<ReturnType<typeof adaptServices>>(initial)
    return (
      <ServicePicker
        saved={{ ...draft, body: initial }}
        body={body}
        tr={(vi) => vi}
        busy={false}
        failed={false}
        types={{}}
        change={(next, delay) => {
          changed(next, delay)
          set(next)
        }}
      />
    )
  }
  render(<Harness />)
  const select = await screen.findByRole('button', { name: 'Chọn' })
  const proceed = screen.getByRole('button', {
    name: 'Tiếp tục',
  }) as HTMLButtonElement
  expect(proceed.disabled).toBe(true)
  expect(changed).not.toHaveBeenCalled()
  fireEvent.click(select)
  expect(changed).toHaveBeenCalledWith(
    expect.objectContaining({
      serviceApplications: [
        expect.objectContaining({ objectId: 'a', serviceId: 's' }),
      ],
    }),
    400,
  )
  const search = screen.getByPlaceholderText('Tìm dịch vụ')
  fireEvent.change(search, { target: { value: 'other' } })
  expect(screen.queryByText('Gỡ')).toBeNull()
  fireEvent.change(search, { target: { value: 'KHAO SAT' } })
  expect(screen.getByText('Gỡ')).toBeTruthy()
  fireEvent.click(proceed)
  await screen.findByText('Đã xác nhận dịch vụ.')
  expect(validate).toHaveBeenCalledTimes(1)
  expect(load).toHaveBeenCalledTimes(1)
  expect(changed).toHaveBeenLastCalledWith(
    expect.objectContaining({ step: 'SERVICES_READY' }),
    undefined,
  )
})
it('isolates object choices, combination reasons, review reasons and limits', () => {
  expect(normalizeSearch('Đường ĐI')).toBe('duong di')
  const data: ServiceOptions = {
    ...options,
    services: [...options.services, { ...options.services[0], id: 'x' }],
    byType: {
      WHOLE_AREA: [
        ...options.byType.WHOLE_AREA,
        {
          ...options.byType.WHOLE_AREA[0],
          serviceId: 'x',
          compatibility: 'REVIEW_REQUIRED',
        },
      ],
    },
    rules: [
      {
        a: 's',
        b: 'x',
        action: 'REQUIRE_REASON',
        messageVi: '!',
        messageEn: '!',
      },
    ],
  }
  const body = adaptServices(draft, data)
  body.objects = [...body.objects, { ...body.objects[0], id: 'b' }]
  const one = choose(body, 'a', 's', data)
  const blocked = selectionRows(one, {
    ...data,
    rules: [{ ...data.rules[0], action: 'BLOCK' }],
  })
  expect(blocked[0].choices[1].block?.action).toBe('BLOCK')
  expect(blocked[1].choices[1].block).toBeUndefined()
  const two = choose(one, 'a', 'x', data)
  const [a, b] = two.serviceApplications.map((x) => x.applicationId).sort()
  expect(selectionRows(two, data).map((r) => r.status)).toEqual([
    'attention',
    'empty',
  ])
  two.pairReasons = [{ objectId: 'a', a, b, reason: 'Need both surveys' }]
  expect(selectionRows(two, data)[0].status).toBe('attention')
  two.serviceApplications[1].reason = 'Special access required'
  expect(selectionRows(two, data)[0].status).toBe('done')
  expect(removeSelection(two, a).pairReasons).toEqual([])
  for (const n of [4, 5, 6, 39, 40, 49, 50, 51]) {
    const apps = Array.from({ length: n }, (_, i) => ({
      ...one.serviceApplications[0],
      objectId: String(i % 10),
    }))
    const row = selectionRows({ ...body, serviceApplications: apps }, data)[0]
    expect(row.near).toBe(n >= 40)
    expect(row.full).toBe(n >= 50)
    if (n <= 6) {
      const local = selectionRows(
        {
          ...body,
          serviceApplications: apps.map((x) => ({ ...x, objectId: 'a' })),
        },
        data,
      )[0]
      expect(local.near).toBe(true)
      expect(local.full).toBe(n >= 5)
    }
  }
})
it('opens V1 in memory without losing scope or rewriting a V2 selection', () => {
  const upgraded = adaptServices(draft, options)
  expect(upgraded).toMatchObject({
    ...draft.body,
    schemaVersion: 2,
    serviceConfigVersion: 2,
    serviceApplications: [],
  })
  expect(draft.body.schemaVersion).toBeUndefined()
  expect(() => adaptServices(draft, { ...options, draftVersion: 7 })).toThrow(
    'CONFIG_CHANGED',
  )
  const edited = {
    ...upgraded,
    customServiceRequests: [
      {
        requestId: 'r',
        name: 'Solar',
        description: 'Solar panel inspection',
        purpose: '',
        expectedResult: '',
        referenceIds: [],
      },
    ],
  }
  expect(adaptServices({ ...draft, body: edited }, options)).toBe(edited)
  expect(scopedEdit(edited, { ...draft.body, step: 'OBJECTS' })).toEqual({
    ...edited,
    step: 'OBJECTS',
  })
})
it('explains the service groups before selection without counting unsupported services', async () => {
  const base = options.byType.WHOLE_AREA[0]
  vi.spyOn(api, 'serviceOptions').mockResolvedValue({
    ...options,
    byType: {
      WHOLE_AREA: [
        base,
        { ...base, serviceId: 'extra', compatibility: 'AVAILABLE' },
        { ...base, serviceId: 'review', compatibility: 'REVIEW_REQUIRED' },
        { ...base, serviceId: 'hidden', compatibility: 'NOT_SUPPORTED' },
      ],
    },
  })
  const { container } = render(
    <ServicePreview draft={draft} change={vi.fn()} canWrite tr={(vi) => vi} />,
  )
  await screen.findByText('Chọn dịch vụ')
  const groups = container.querySelectorAll('.oc-tags [data-kind]')
  expect(Array.from(groups, (g) => g.textContent)).toEqual([
    '1 dịch vụ được đề xuất',
    '1 dịch vụ khác có thể chọn',
    '1 dịch vụ cần quản lý xem xét',
  ])
  expect(screen.getByText(/Hãy nêu lý do ở bước tiếp theo/)).toBeVisible()
})
it('reads once per mounted draft version and upgrades only on confirmation', async () => {
  const load = vi.spyOn(api, 'serviceOptions').mockResolvedValue(options)
  const change = vi.fn()
  render(
    <ServicePreview
      draft={draft}
      change={change}
      canWrite
      tr={(_, en) => en}
    />,
  )
  expect(await screen.findByText('Choose services')).toBeVisible()
  expect(screen.getByText('Alpha').closest('details')).toBeNull()
  expect(screen.queryByText('Inspect all (required)')).toBeNull()
  expect(change).not.toHaveBeenCalled()
  expect(load).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByText('Choose services'))
  expect(change).toHaveBeenCalledWith({
    ...adaptServices(draft, options),
    step: 'SERVICES',
  })
})
it('retains the draft when options fail and permits manual retry in read-only mode', async () => {
  const load = vi
    .spyOn(api, 'serviceOptions')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(options)
  render(
    <ServicePreview
      draft={{ ...draft, body: adaptServices(draft, options) }}
      change={vi.fn()}
      canWrite={false}
      tr={(_, en) => en}
    />,
  )
  fireEvent.click(await screen.findByText('Retry'))
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2))
  expect(await screen.findByText('Survey')).toBeInTheDocument()
  expect(screen.queryByText('Save at the services step')).toBeNull()
})
it('retries a transient failure once with the same version, never a conflict', async () => {
  vi.useFakeTimers()
  const body = adaptServices(draft, options)
  const save = vi
    .spyOn(api, 'save')
    .mockRejectedValueOnce(
      new ApiError('network', { method: 'POST', path: '/' }),
    )
    .mockResolvedValueOnce({ ...draft, body, version: 5 })
  const pending = saveDraft('d', 4, body)
  await vi.advanceTimersByTimeAsync(401)
  expect((await pending).version).toBe(5)
  expect(save.mock.calls).toEqual([
    ['d', 4, body],
    ['d', 4, body],
  ])
  save.mockRejectedValueOnce(
    new ApiError('stale', { method: 'POST', path: '/', status: 409 }),
  )
  await expect(saveDraft('d', 4, body)).rejects.toThrow('stale')
  expect(save).toHaveBeenCalledTimes(3)
})

it('switches primary service atomically without changing a different object or the previous draft', () => {
  const data = {
    ...options,
    limits: { ...options.limits, perObject: 1, customPerObject: 1 },
  }
  const body = adaptServices(draft, data)
  const before = choose(choose(body, 'a', 's', data), 'b', 's', data)
  const after = choose(before, 'a', 'x', data)
  expect(before.serviceApplications.map((a) => a.serviceId)).toEqual(['s', 's'])
  expect(
    after.serviceApplications
      .filter((a) => a.objectId === 'a')
      .map((a) => a.serviceId),
  ).toEqual(['x'])
  expect(after.serviceApplications).toContain(before.serviceApplications[1])
  expect(choose(after, 'a', 'x', data)).toBe(after)
})
