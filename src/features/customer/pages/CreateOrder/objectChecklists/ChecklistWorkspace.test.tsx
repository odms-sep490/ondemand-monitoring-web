import { it, expect, vi, afterEach } from 'vitest'
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from '@testing-library/react'
import { apiRequest } from '../../../../../shared/api/httpClient'
import { ChecklistWorkspace, reconcile } from './ChecklistWorkspace'
import type { Choice } from './ChecklistPreview'
vi.mock('../../../../../shared/api/httpClient', () => ({ apiRequest: vi.fn() }))
vi.mock('./ChecklistPreview', () => ({
  ChecklistPreview: ({
    editor,
  }: {
    editor: {
      change: (rows: Choice[]) => void
      saveRequests?: (requests: unknown[], nextChoices?: Choice[]) => void
      back?: () => void
      pending: boolean
    }
  }) => (
    <>
      <button disabled={editor.pending} onClick={() => editor.change([choice])}>
        edit
      </button>
      {editor.saveRequests && (
        <button
          disabled={editor.pending}
          onClick={() => editor.saveRequests?.([], [{ ...choice, intent: 'DESELECTED' }])}
        >
          quick-toggle
        </button>
      )}
      {editor.back && (
        <button disabled={editor.pending} onClick={editor.back}>
          back-services
        </button>
      )}
    </>
  ),
}))
const choice: Choice = { applicationId: 'a', code: 'GEN01', intent: 'SELECTED' }
const view = {
  version: 3,
  body: {
    choices: [],
    area: { address: 'FPT' },
    objects: [],
    serviceApplications: [],
    preview: { tasks: [], uncovered: [], advice: [] },
  },
}
const api = vi.mocked(apiRequest)
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})
function open(version?: number) {
  render(
    <ChecklistWorkspace
      launch={{ id: 'id', version }}
      tr={(vi) => vi}
      exit={vi.fn()}
    />,
  )
}
it('discards a late response after switching drafts', async () => {
  let release!: (value: unknown) => void
  api
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve
        }),
    )
    .mockResolvedValueOnce({ ...view, version: 9 })
  const props = { tr: (vi: string) => vi, exit: vi.fn() }
  const page = render(<ChecklistWorkspace launch={{ id: 'old' }} {...props} />)
  page.rerender(<ChecklistWorkspace launch={{ id: 'new' }} {...props} />)
  expect(api.mock.calls[0][1]?.signal?.aborted).toBe(true)
  expect(await screen.findByText('Hạng mục theo đối tượng')).toHaveAttribute(
    'data-version',
    '9',
  )
  release(view)
  await Promise.resolve()
  expect(screen.getByText('Hạng mục theo đối tượng')).toHaveAttribute(
    'data-version',
    '9',
  )
})

it('rejects incompatible draft envelopes without writing', async () => {
  api.mockResolvedValueOnce({ version: 1, body: { objects: [] } })
  open()
  expect(await screen.findByText(/Không thể mở danh sách hạng mục/)).toBeTruthy()
  expect(api).toHaveBeenCalledTimes(1)
})

it('keeps the previous draft when an incomplete response follows a save', async () => {
  api
    .mockResolvedValueOnce(view)
    .mockResolvedValueOnce({ confirmation: 'proof' })
    .mockResolvedValueOnce({ version: 4 })
  open()
  fireEvent.click(await screen.findByText('edit'))
  expect(
    await screen.findByText('Thử lưu lại', {}, { timeout: 4500 }),
  ).toBeTruthy()
  expect(screen.getByText('Hạng mục theo đối tượng')).toHaveAttribute(
    'data-version',
    '3',
  )
})

it('previews an upgrade without a write until confirmed', async () => {
  api
    .mockResolvedValueOnce({ ...view, confirmation: 'proof' })
    .mockResolvedValueOnce({ ...view, version: 4 })
  open(3)
  const button = await screen.findByText('Xác nhận dịch vụ')
  expect(screen.queryByText('edit')).toBeNull()
  expect(api).toHaveBeenCalledTimes(1)
  expect(api.mock.calls[0][0]).toMatch(/draft\/preview$/)
  expect(api.mock.calls[0][1]?.body).toMatchObject({
    ready: false,
    acceptWarnings: false,
  })
  fireEvent.click(button)
  expect(await screen.findByText('Hạng mục theo đối tượng')).toBeTruthy()
  expect(api.mock.calls[1][1]).toMatchObject({
    method: 'PUT',
    body: {
      version: 3,
      confirmation: 'proof',
      ready: false,
      acceptWarnings: false,
    },
  })
})
it('retries a lost save response with the exact same command', async () => {
  api
    .mockResolvedValueOnce(view)
    .mockResolvedValueOnce({ ...view, confirmation: 'ok' })
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce({ ...view, version: 4 })
  open()
  fireEvent.click(await screen.findByText('edit'))
  fireEvent.click(await screen.findByText('Thử lưu lại', {}, { timeout: 4500 }))
  await screen.findByText('Hạng mục theo đối tượng')
  expect(api.mock.calls[2][1]?.body).toEqual(api.mock.calls[3][1]?.body)
  expect(api).toHaveBeenCalledTimes(4)
})
it('stops on stale version and preserves local choices', async () => {
  api
    .mockResolvedValueOnce(view)
    .mockRejectedValueOnce({ status: 409 })
    .mockResolvedValueOnce({
      ...view,
      version: 4,
      body: { ...view.body, choices: [{ ...choice, intent: 'DESELECTED' }] },
    })
  open()
  fireEvent.click(await screen.findByText('edit'))
  await waitFor(() => expect(screen.getByText(/Cùng nguồn/)).toBeTruthy(), {
    timeout: 4000,
  })
  expect(screen.getByText('Lựa chọn chưa lưu')).toBeTruthy()
  expect(screen.queryByText('Kiểm tra lại và gộp')).toBeNull()
  expect(api).toHaveBeenCalledTimes(3)
})
it('combines different evidence fields but refuses competing counts', () => {
  const counts = (images: number, seconds: number) => ({
    ...choice,
    evidence: [{ key: 'MAIN', images, seconds }],
  })
  const base = [counts(2, 20)]
  const combined = reconcile(base, [counts(3, 20)], [counts(2, 25)])
  expect(combined.conflicts).toHaveLength(0)
  expect(combined.merged[0].evidence?.[0]).toMatchObject({
    images: 3,
    seconds: 25,
  })
  expect(
    reconcile(base, [counts(3, 20)], [counts(4, 20)]).conflicts,
  ).toHaveLength(1)
})
it('merges independent sources without dropping the other tab', () => {
  const other = { ...choice, code: 'B' }
  expect(reconcile([], [choice], [other]).merged).toEqual([choice, other])
})
it('only exposes request editing when supported and saves removals explicitly', async () => {
  const original = {
    requestId: 'one',
    kind: 'ADVICE',
    name: 'Xem mái',
    description: 'Xin tư vấn thêm',
    targets: [{ level: 'ORDER' }],
    adviceFields: [],
  }
  api
    .mockResolvedValueOnce({
      ...view,
      requestSchema: 1,
      body: {
        ...view.body,
        checklistRequests: [{ original, adviceStatus: 'REQUESTED' }],
      },
    })
    .mockResolvedValueOnce({ ...view, confirmation: 'proof' })
    .mockResolvedValueOnce({ ...view, requestSchema: 1, version: 4 })
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  try {
    open()
    fireEvent.click(await screen.findByText('Gỡ'))
    await waitFor(() => expect(api).toHaveBeenCalledTimes(3), { timeout: 4000 })
    expect(api.mock.calls[2][1]).toMatchObject({
      method: 'PUT',
      body: { requests: [], confirmation: 'proof' },
    })
    expect(screen.queryByText('Xem mái')).toBeNull()
  } finally {
    confirm.mockRestore()
  }
})

it('auto-upgrades when autoStart is enabled and reopens services on back', async () => {
  const reopenedDraft = { id: 'id', version: 5, body: { step: 'SERVICES', schemaVersion: 2 } }
  api
    .mockResolvedValueOnce({ ...view, confirmation: 'proof' })
    .mockResolvedValueOnce({ ...view, version: 4 })
    .mockResolvedValueOnce(reopenedDraft)
  const exit = vi.fn()
  render(
    <ChecklistWorkspace
      launch={{ id: 'id', version: 3, autoStart: true }}
      tr={(vi) => vi}
      exit={exit}
    />,
  )
  await waitFor(() => expect(screen.getByText('edit')).toBeTruthy(), { timeout: 3000 })
  expect(screen.queryByText('Xác nhận dịch vụ')).toBeNull()
  fireEvent.click(screen.getByText('back-services'))
  await waitFor(() => expect(exit).toHaveBeenCalledWith(false, reopenedDraft))
  expect(api.mock.calls[2][0]).toContain('/reopen-services?version=4')
})

it('keeps request toggles non-blocking and batches rapid clicks into a single sync', async () => {
  api
    .mockResolvedValueOnce({ ...view, requestSchema: 1 })
    .mockResolvedValueOnce({ ...view, requestSchema: 1, confirmation: 'proof' })
    .mockResolvedValueOnce({ ...view, requestSchema: 1, version: 4 })
  render(
    <ChecklistWorkspace launch={{ id: 'id' }} tr={(vi) => vi} exit={vi.fn()} />,
  )
  const toggleBtn = await screen.findByText('quick-toggle')
  fireEvent.click(toggleBtn)
  expect(toggleBtn).not.toBeDisabled()
  fireEvent.click(toggleBtn)
  await waitFor(() => expect(api).toHaveBeenCalledTimes(3), { timeout: 3000 })
})
