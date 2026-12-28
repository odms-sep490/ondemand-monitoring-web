import { it, expect, vi, afterEach } from 'vitest'
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from '@testing-library/react'
import { apiRequest } from '../../../../../shared/api/httpClient'
import { ChecklistBulkPanel, candidates } from './ChecklistBulkPanel'
import type { View } from './ChecklistWorkspace'
vi.mock('../../../../../shared/api/httpClient', () => ({ apiRequest: vi.fn() }))
const api = vi.mocked(apiRequest)
const ids = ['a', 'b', 'c', 'd']
const view = {
  version: 7,
  body: {
    choices: [],
    objects: ids.map((id) => ({
      id,
      name: id,
      typeCode: id === 'a' ? 'HOUSE' : 'SCHOOL',
    })),
    serviceApplications: ids.map((id) => ({
      applicationId: id,
      objectId: id,
      serviceId: id === 'b' ? 'y' : 'x',
    })),
    serviceNames: { x: { vi: 'X', en: 'X' }, y: { vi: 'Y', en: 'Y' } },
    suspendedApplications: ['c'],
    preview: {
      tasks: ids.map((id) => ({
        code: id === 'd' ? 'GEN02' : 'GEN01',
        titleVi: 'Tổng quan',
        objectId: id,
        sources: [{ applicationId: id, selected: id === 'a' }],
      })),
    },
  },
} as unknown as View
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})
it('filters only existing active sources of the task', () => {
  const matches = (f: Partial<Parameters<typeof candidates>[1]>) =>
    candidates(view.body, { code: 'GEN01', ...f }).map((a) => a.applicationId)
  expect(matches({})).toEqual(['a', 'b'])
  expect(
    matches({ typeCode: 'SCHOOL', serviceId: 'y', selected: false }),
  ).toEqual(['b'])
  expect(matches({ sourceId: 'a', selected: true })).toEqual([])
  expect(matches({ serviceId: 'y', typeCode: 'HOUSE' })).toEqual([])
})
function open() {
  const apply = vi.fn()
  render(
    <ChecklistBulkPanel url="/draft" apply={apply} tr={(v) => v} view={view} />,
  )
  fireEvent.click(screen.getByText('Thao tác hàng loạt'))
  fireEvent.click(screen.getByText(/Chọn tất cả/))
  fireEvent.click(screen.getByText('Xem trước'))
  return apply
}
it('requires a new preview for a reduced group and queues only the exact confirmed action', async () => {
  api
    .mockResolvedValueOnce({
      ...view,
      bulkResults: [
        { applicationId: 'a', status: 'PROTECTED' },
        { applicationId: 'b', status: 'CHANGED' },
      ],
    })
    .mockResolvedValueOnce({
      ...view,
      confirmation: 'proof',
      bulkResults: [{ applicationId: 'b', status: 'CHANGED' }],
    })
  const apply = open()
  const keep = await screen.findByText('Chỉ giữ mục sẽ cập nhật')
  expect(apply).not.toHaveBeenCalled()
  fireEvent.click(keep)
  expect(api).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByText('Xem trước'))
  const button = (await screen.findByText(/Áp dụng \(1\)/)).closest('button')!
  await waitFor(() => expect(button.disabled).toBe(false))
  fireEvent.click(button)
  expect(apply).toHaveBeenCalledWith({
    ...(api.mock.calls[1][1]?.body as object),
    confirmation: 'proof',
  })
  expect(apply.mock.calls[0][0]).toMatchObject({
    version: 7,
    choices: [],
    action: {
      mode: 'BULK',
      bulk: { code: 'GEN01', targets: ['b'], overwrite: false },
    },
  })
})
it('invalidates confirmation when overwrite changes', async () => {
  api.mockResolvedValueOnce({
    ...view,
    confirmation: 'proof',
    bulkResults: ['a', 'b'].map((applicationId) => ({
      applicationId,
      status: 'CHANGED',
    })),
  })
  const apply = open()
  await screen.findByText(/Áp dụng \(2\)/)
  fireEvent.click(screen.getByText(/Cho phép ghi đè/))
  expect(screen.getByText(/Áp dụng \(0\)/).closest('button')?.disabled).toBe(
    true,
  )
  expect(apply).not.toHaveBeenCalled()
})
