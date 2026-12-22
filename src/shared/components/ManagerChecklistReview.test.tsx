import { afterEach, it, expect, vi } from 'vitest'
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react'
import { apiRequest } from '../api/httpClient'
import { setLanguage } from '../i18n'
import { ManagerChecklistReview } from './ManagerChecklistReview'
import { loadChecklistFeatures } from '../../features/customer/pages/CreateOrder/objectChecklists/contract'
vi.mock('../api/httpClient', () => ({ apiRequest: vi.fn() }))
vi.mock('./ChecklistReadiness', () => ({
  ChecklistReadiness: () => <div>Trial readiness</div>,
}))
vi.mock(
  '../../features/customer/pages/CreateOrder/objectChecklists/contract',
  () => ({ loadChecklistFeatures: vi.fn() }),
)
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})
const review = {
  version: 2,
  editable: true,
  options: [],
  targets: [
    { title: 'Toàn cảnh', risk: 'STANDARD', key: 'a', original: {} },
    {
      title: 'Mái nhà',
      risk: 'ADVICE',
      key: 'b',
      original: { description: 'Cần hỗ trợ' },
    },
  ],
}
const trial = { ...review, trial: true }
function show(enabled = true, ai = false, order = 'o', data = review) {
  setLanguage('vi')
  vi.mocked(loadChecklistFeatures).mockResolvedValue({
    review: enabled,
    ai,
  } as Awaited<ReturnType<typeof loadChecklistFeatures>>)
  vi.mocked(apiRequest).mockResolvedValue(data)
  render(<ManagerChecklistReview order={order} scope="s" />)
}
it.each([
  ['o', review, false],
  ['o', trial, false],
  ['sandbox-o', review, false],
  ['sandbox-o', trial, true],
] as const)('gates readiness for %s with %o', async (id, data, visible) => {
  show(true, false, id, data)
  await screen.findByLabelText('Toàn cảnh')
  expect(Boolean(screen.queryByText('Trial readiness'))).toBe(visible)
})
it('does not load manager data if disabled', async () => {
  show(false)
  await waitFor(() => expect(loadChecklistFeatures).toHaveBeenCalled())
  expect(apiRequest).not.toHaveBeenCalled()
})
it('only batches pending standard items with the loaded version', async () => {
  show()
  fireEvent.click(await screen.findByLabelText('Toàn cảnh'))
  expect(screen.queryByLabelText('Mái nhà')).toBeNull()
  fireEvent.click(screen.getByText(/Xác nhận nhóm tiêu chuẩn/))
  await waitFor(() =>
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/orders/o/scope-revisions/s/checklist-review',
      expect.objectContaining({
        method: 'POST',
        body: expect.objectContaining({
          version: 2,
          keys: ['a'],
          action: 'ACCEPT',
        }),
      }),
    ),
  )
})
it('keeps the original visible and requires a field and reason for clarification', async () => {
  show()
  fireEvent.click((await screen.findAllByText('Xem chi tiết'))[1])
  expect(await screen.findByText('Cần hỗ trợ')).toBeTruthy()
  expect(screen.queryByText('Gợi ý chuẩn hóa bằng AI')).toBeNull()
  const button = screen.getByText('Yêu cầu bổ sung').closest('button')!
  expect(button.disabled).toBe(true)
  fireEvent.change(screen.getByLabelText(/Lý do/), {
    target: { value: 'Vị trí mái?' },
  })
  fireEvent.click(screen.getByText('Vị trí'))
  fireEvent.click(button)
  await waitFor(() =>
    expect(apiRequest).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        body: expect.objectContaining({
          keys: ['b'],
          action: 'REQUEST_INFO',
          reason: 'Vị trí mái?',
          responseFields: ['LOCATION'],
        }),
      }),
    ),
  )
})

const suggested = {
  status: 'OK',
  simulated: true,
  output: {
    guidance: {
      description: 'Ghi nhận hiện trạng',
      executionSteps: ['Ghi hình'],
      inputRequirements: ['Phạm vi'],
      expectedOutputs: ['Ảnh rõ'],
    },
    criteria: 'Bao phủ mặt tiền',
    aiCriteria: '',
  },
}
it('requests AI only on demand and applies one field locally without saving', async () => {
  show(true, true)
  fireEvent.click((await screen.findAllByText('Xem chi tiết'))[0])
  const button = await screen.findByText('Gợi ý chuẩn hóa bằng AI')
  expect(apiRequest).toHaveBeenCalledTimes(1)
  const description = screen.getByLabelText('Mô tả') as HTMLTextAreaElement
  fireEvent.change(description, { target: { value: 'Đã nhập' } })
  vi.mocked(apiRequest).mockResolvedValueOnce(suggested)
  fireEvent.click(button)
  const apply = await screen.findByLabelText('Áp dụng Tiêu chí nghiệm thu')
  expect(apiRequest).toHaveBeenLastCalledWith(
    '/api/orders/o/scope-revisions/s/checklist-review/suggestions',
    expect.objectContaining({
      method: 'POST',
      body: { version: 2, key: 'a', outputNumber: 1 },
    }),
  )
  expect(screen.getByText('Mô phỏng')).toBeTruthy()
  const criteria = screen.getByLabelText(
    'Tiêu chí nghiệm thu',
  ) as HTMLTextAreaElement
  expect(criteria.value).toBe('')
  fireEvent.click(apply)
  expect(criteria.value).toBe('Bao phủ mặt tiền')
  expect(description.value).toBe('Đã nhập')
  expect(apiRequest).toHaveBeenCalledTimes(2)
})
it.each(['TIMEOUT', 'INVALID', 'OFFLINE'])(
  'preserves manual editing after %s',
  async (status) => {
    show(true, true)
    fireEvent.click((await screen.findAllByText('Xem chi tiết'))[0])
    const button = await screen.findByText('Gợi ý chuẩn hóa bằng AI')
    if (status === 'OFFLINE')
      vi.mocked(apiRequest).mockRejectedValueOnce(new Error('network'))
    else
      vi.mocked(apiRequest).mockResolvedValueOnce(
        status === 'TIMEOUT'
          ? { status }
          : { status: 'OK', output: { criteria: '<script>' } },
      )
    fireEvent.click(button)
    expect(await screen.findByText(/vẫn có thể nhập thủ công/)).toBeTruthy()
    const input = screen.getByLabelText('Mô tả') as HTMLTextAreaElement
    fireEvent.change(input, { target: { value: 'Tự nhập' } })
    expect(input.value).toBe('Tự nhập')
    expect(screen.queryByText('So sánh hướng dẫn')).toBeNull()
  },
)
