import { it, expect, vi, afterEach } from 'vitest'
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from '@testing-library/react'
import { apiRequest } from '../../../../../shared/api/httpClient'
import { HistoryPanel, affected, allocateMerged } from './HistoryPanel'
import type { View } from './ChecklistWorkspace'
import type { Task } from './ChecklistPreview'
vi.mock('../../../../../shared/api/httpClient', () => ({ apiRequest: vi.fn() }))
const api = vi.mocked(apiRequest)
const view = {
  version: 5,
  body: { choices: [], objects: [], preview: { tasks: [] } },
} as unknown as View
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})
function setup() {
  const apply = vi.fn()
  api.mockResolvedValueOnce([
    {
      id: 'point',
      version: 4,
      resultVersion: 5,
      undoMillis: 15000,
      expiresAt: Date.now() + 86400000,
    },
  ])
  render(
    <HistoryPanel
      view={view}
      url="/draft"
      disabled={false}
      tr={(v) => v}
      apply={apply}
      close={() => {}}
    />,
  )
  return apply
}
it('requires an explicit apply with the same confirmation and operation', async () => {
  const apply = setup()
  api.mockResolvedValueOnce({ ...view, confirmation: 'proof' })
  fireEvent.click(await screen.findByText('Hoàn tác'))
  const button = (await screen.findByText('Áp dụng')).closest('button')!
  await waitFor(() => expect(button.disabled).toBe(false))
  expect(apply).not.toHaveBeenCalled()
  const request = api.mock.calls[1][1]?.body
  expect(request).toMatchObject({
    version: 5,
    action: { mode: 'RESTORE', part: 'ALL', pointId: 'point' },
  })
  fireEvent.click(button)
  expect(apply).toHaveBeenCalledWith({
    ...(request as object),
    confirmation: 'proof',
  })
  expect(api).toHaveBeenCalledTimes(2)
})
it('does not apply expired or incompatible points', async () => {
  const apply = setup()
  api.mockRejectedValueOnce({ status: 409 })
  fireEvent.click(await screen.findByText('Hoàn tác'))
  await screen.findByText(/Dữ liệu không còn tương thích/)
  fireEvent.click(screen.getByText('Áp dụng'))
  expect(apply).not.toHaveBeenCalled()
})
it('lists a split once without counting unaffected objects', () => {
  const a = { applicationId: 'a' },
    b = { applicationId: 'b' }
  const task = { objectId: 'one', code: 'GEN01', sources: [a, b] } as Task
  const other = {
    ...task,
    objectId: 'two',
    sources: [{ ...task.sources[0], applicationId: 'c' }],
  }
  expect(
    affected(
      [task, other],
      [...task.sources.map((s) => ({ ...task, sources: [s] })), other],
    ),
  ).toEqual(['one/GEN01'])
})

it('keeps unrelated evidence for matching codes on separate tasks', () => {
  const original = {
    applicationId: 'a',
    code: 'GEN01',
    intent: 'DEFAULT' as const,
    evidence: [{ key: 'MAIN', images: 3 }],
  }
  const dest = { ...original, applicationId: 'b' }
  const separate = { ...original, applicationId: 'c' }
  const tasks = [
    { code: 'GEN01', sources: [original, dest] } as unknown as Task,
  ]
  const result = allocateMerged([original, dest, separate], original, tasks)
  expect(result[0]).toEqual(original)
  expect(result[1].evidence).toBeUndefined()
  expect(result[2]).toEqual(separate)
})
