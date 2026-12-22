import { afterEach, expect, it, vi } from 'vitest'
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react'
import { apiRequest } from '../../../../../shared/api/httpClient'
import { ChecklistPreview } from './ChecklistPreview'
import { loadChecklistFeatures } from './contract'
import fixture from '../objectServices/draft-v2.fixture.json'
import type { BodyV2 } from '../objects/draft'
vi.mock('../../../../../shared/api/httpClient', () => ({ apiRequest: vi.fn() }))
vi.mock('./contract', () => ({ loadChecklistFeatures: vi.fn() }))
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})
function mount(enabled: boolean) {
  vi.mocked(loadChecklistFeatures).mockResolvedValue({ enabled } as Awaited<
    ReturnType<typeof loadChecklistFeatures>
  >)
  return render(
    <ChecklistPreview
      id="draft"
      version={3}
      body={fixture as unknown as BodyV2}
      tr={(vi) => vi}
      serviceName={(x) => x}
    />,
  )
}
it('preserves unsubmitted edits in another task when recalculating', async () => {
  mount(true)
  const totals = { images: 4, videos: 0, seconds: 0 }
  const group = {
    key: 'MAIN',
    mode: 'IMAGE',
    selected: 'IMAGE',
    images: { min: 4, standard: 4, max: 9 },
    requiredAngles: [],
    suggestedAngles: [],
    angles: [],
    points: {},
    totals,
    issues: [],
  }
  vi.mocked(apiRequest).mockResolvedValue({
    advice: [],
    uncovered: [],
    tasks: ['GEN01', 'GEN02'].map((code) => ({
      objectId: fixture.objects[0].id,
      code,
      titleVi: code,
      evidence: { groups: [group], totals, issues: [] },
      sources: [
        {
          applicationId: 'a',
          serviceId: 'A',
          selected: true,
          intent: 'DEFAULT',
          outcome: 'REQUIRED',
        },
      ],
    })),
  })
  fireEvent.click(await screen.findByText('Xem trước checklist'))
  const inputs = await screen.findAllByLabelText('Số ảnh')
  fireEvent.change(inputs[0], { target: { value: '5' } })
  fireEvent.change(inputs[1], { target: { value: '8' } })
  fireEvent.click(screen.getAllByText('Tính lại')[0])
  await waitFor(() => expect(inputs[0]).not.toBeInTheDocument())
  expect(screen.getAllByLabelText('Số ảnh')[1]).toHaveValue(8)
})
it('keeps legacy drafts untouched with the flag off', async () => {
  const v = mount(false)
  await waitFor(() => expect(loadChecklistFeatures).toHaveBeenCalled())
  expect(v.container).toBeEmptyDOMElement()
  expect(apiRequest).not.toHaveBeenCalled()
})
it('aborts the previous preview before displaying another draft', async () => {
  const page = mount(true)
  let finish!: (value: unknown) => void
  vi.mocked(apiRequest).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  fireEvent.click(await screen.findByText('Xem trước checklist'))
  const signal = vi.mocked(apiRequest).mock.calls[0][1]?.signal
  expect(signal?.aborted).toBe(false)
  page.rerender(
    <ChecklistPreview
      id="second"
      version={1}
      body={fixture as unknown as BodyV2}
      tr={(_vi, en) => en}
      serviceName={(x) => x}
    />,
  )
  expect(signal?.aborted).toBe(true)
  finish({ tasks: [], uncovered: [], advice: [] })
  await waitFor(() => expect(loadChecklistFeatures).toHaveBeenCalledTimes(2))
  expect(apiRequest).toHaveBeenCalledTimes(1)
})
it('previews merged work and only deselects the optional source', async () => {
  mount(true)
  const data = {
    advice: [],
    uncovered: [],
    tasks: [
      {
        objectId: fixture.objects[0].id,
        code: 'GEN01',
        titleVi: 'Tổng quan',
        media: 'IMAGE',
        sources: [
          {
            applicationId: 'a',
            serviceId: 'A',
            selected: true,
            intent: 'DEFAULT',
            outcome: 'REQUIRED',
          },
          {
            applicationId: 'b',
            serviceId: 'B',
            selected: true,
            intent: 'DEFAULT',
            outcome: 'RECOMMENDED',
          },
        ],
      },
    ],
  }
  vi.mocked(apiRequest).mockResolvedValue(data)
  fireEvent.click(await screen.findByText('Xem trước checklist'))
  expect(
    await screen.findByRole('checkbox', { name: /Bắt buộc/ }),
  ).toBeDisabled()
  expect(screen.getAllByText('Tổng quan')).toHaveLength(1)
  fireEvent.click(screen.getByRole('checkbox', { name: /Đề xuất/ }))
  await waitFor(() =>
    expect(apiRequest).toHaveBeenLastCalledWith(
      '/api/order-drafts/draft/checklists/preview',
      {
        method: 'POST',
        signal: expect.any(AbortSignal),
        body: {
          version: 3,
          choices: [
            { applicationId: 'b', code: 'GEN01', intent: 'DESELECTED' },
          ],
        },
      },
    ),
  )
})
