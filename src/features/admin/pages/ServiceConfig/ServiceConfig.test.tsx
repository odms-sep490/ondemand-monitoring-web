import { afterEach, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { apiRequest, ApiError } from '../../../../shared/api/httpClient'
import { env } from '../../../../config/env'
import Editor from './Editor'
import { ServiceConfigEntry } from './Entry'
import { blankCell, command, mergeCells, pair, type Config } from './model'

vi.mock('../../../../shared/api/httpClient', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../../../shared/api/httpClient')
  >()),
  apiRequest: vi.fn(),
}))
const original = { ...env }
afterEach(() => {
  Object.assign(env, original)
  vi.resetAllMocks()
})
const config: Config = {
  catalogVersion: 7,
  objectLimit: 20,
  types: [
    { code: 'BUILDING', nameVi: 'Nhà', nameEn: 'House', active: true },
    { code: 'OTHER', nameVi: 'Khác', nameEn: 'Other', active: true },
  ],
  sources: [{ id: 's1', name: 'Rừng', active: true, version: 2 }],
  profiles: ['a', 'b'].map((id) => ({
    id,
    code: id,
    catalogServiceId: id === 'b' ? 's1' : null,
    nameVi: 'Mẫu ' + id,
    nameEn: id,
    descriptionVi: 'Việt',
    descriptionEn: 'English',
    pilot: true,
    active: false,
    version: 1,
    blockers: [],
  })),
  settings: {
    version: 2,
    defaultServiceId: null,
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
  },
  rules: [],
  cells: [{ ...blankCell('BUILDING', 'a'), compatibility: 'AVAILABLE' }],
  history: [],
}
const request = vi.mocked(apiRequest)
it('makes no call while the UI gate is closed and checks the BE gate when enabled', async () => {
  Object.assign(env, {
    objectsAdminEnabled: true,
    objectServicesAdminEnabled: false,
  })
  const off = render(<ServiceConfigEntry />)
  expect(request).not.toHaveBeenCalled()
  off.unmount()
  Object.assign(env, { objectServicesAdminEnabled: true })
  request.mockResolvedValueOnce({ admin: true })
  render(<ServiceConfigEntry />)
  expect(
    await screen.findByRole('button', { name: 'Dịch vụ theo đối tượng' }),
  ).toBeInTheDocument()
})
it('maps a catalog service to a profile and confirms only after preview', async () => {
  request
    .mockResolvedValueOnce(config)
    .mockResolvedValueOnce({
      config,
      changes: [
        {
          key: 'BUILDING/b',
          before: null,
          after: { compatibility: 'RECOMMENDED' },
        },
      ],
      previewToken: 'approved',
    })
    .mockResolvedValueOnce({
      config: { ...config, settings: { ...config.settings, version: 3 } },
      changes: [],
    })
  render(<Editor source="s1" onClose={vi.fn()} />)
  const button = await screen.findByRole('button', {
    name: 'Nhà · Mẫu b · Chưa cấu hình',
  })
  expect(button).toHaveAttribute('aria-pressed', 'true')
  fireEvent.change(screen.getByLabelText('Mức phù hợp'), {
    target: { value: 'RECOMMENDED' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Xem trước' }))
  const save = await screen.findByRole('button', { name: 'Xác nhận lưu' })
  expect(request).toHaveBeenNthCalledWith(
    2,
    '/api/admin/monitoring-objects/service-config',
    expect.objectContaining({
      query: { preview: true },
      body: expect.objectContaining({
        expectedVersion: 2,
        catalogVersion: 7,
        cells: [
          { ...blankCell('BUILDING', 'b'), compatibility: 'RECOMMENDED' },
        ],
      }),
    }),
  )
  fireEvent.click(save)
  expect(await screen.findByText('Đã lưu cấu hình.')).toBeInTheDocument()
  expect(request).toHaveBeenNthCalledWith(
    3,
    expect.anything(),
    expect.objectContaining({
      query: { preview: false },
      body: expect.objectContaining({ previewToken: 'approved' }),
    }),
  )
})
it('keeps unsaved edits after a stale preview', async () => {
  request
    .mockResolvedValueOnce(config)
    .mockRejectedValueOnce(
      new ApiError('stale', { status: 409, method: 'PUT', path: '/' }),
    )
  render(<Editor onClose={vi.fn()} />)
  fireEvent.change(await screen.findByLabelText('Thứ tự hiển thị'), {
    target: { value: '12' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Xem trước' }))
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent('Cấu hình đã thay đổi'),
  )
  expect(screen.getByLabelText('Thứ tự hiển thị')).toHaveValue(12)
  expect(screen.queryByText('Xác nhận lưu')).toBeNull()
})
it('merges copied cells once and uses symmetric pair identity', () => {
  const copy = { ...config.cells[0], typeCode: 'OTHER' }
  const cells = mergeCells(config.cells, [copy, copy])
  expect(cells).toHaveLength(2)
  expect(command(config, { ...config, cells }, null).cells).toEqual([copy])
  expect(pair('a', 'b')).toBe(pair('b', 'a'))
})
