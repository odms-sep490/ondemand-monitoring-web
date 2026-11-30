import { act, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ImageQualityPanel } from './ImageQualityPanel'
import { subscribeMissionWorkspace } from '../../mission/realtime/missionWorkspaceUpdates'
import { subscribeImageQualityEvents } from '../../notifications/notificationRealtime'
vi.mock('../../mission/realtime/missionWorkspaceUpdates', () => ({ subscribeMissionWorkspace: vi.fn(() => () => undefined) }))
vi.mock('../../notifications/notificationRealtime', () => ({ subscribeImageQualityEvents: vi.fn(() => () => undefined) }))
import { apiRequest } from '../../../shared/api/httpClient'
vi.mock('../../../shared/api/httpClient', () => ({ apiRequest: vi.fn() }))
const api = vi.mocked(apiRequest)
describe('ImageQualityPanel', () => {
  beforeEach(() => { vi.resetAllMocks(); vi.mocked(subscribeMissionWorkspace).mockReturnValue(() => undefined); vi.mocked(subscribeImageQualityEvents).mockReturnValue(() => undefined) })
  it('shows real measurements without claiming classifier success', async () => {
    api.mockResolvedValue([{ id: 'job', media_id: 'image', created_at: new Date().toISOString(), status: 'COMPLETED', decision: 'REVIEW_REQUIRED', result: {
      decision: 'REVIEW_REQUIRED', profileVersion: '1-provisional', algorithmVersion: 'quality-metrics-1.0',
      criteria: [{ code: 'BLUR', status: 'REVIEW_REQUIRED', message: 'Ảnh có dấu hiệu mờ' }], warnings: [], unchecked: ['Phân loại AI'], metrics: {}, classifier: { status: 'NOT_CONFIGURED' },
    } }])
    render(<ImageQualityPanel mediaId="image" customer />)
    expect(await screen.findByText('Ảnh có dấu hiệu mờ')).toBeInTheDocument()
    expect(screen.getByText('Kết quả tham khảo. Người duyệt xác nhận trước khi bàn giao.')).toBeInTheDocument()
    expect(screen.queryByText('Lưu quyết định')).not.toBeInTheDocument()
    expect(api).toHaveBeenCalledWith('/api/customer/media/image/quality-checks', expect.anything())
  })
  it('submits a persisted job and shows actual pending state', async () => {
    const pendingJob = { id: 'job', media_id: 'image', created_at: new Date().toISOString(), status: 'PENDING' }
    api.mockResolvedValueOnce([]).mockResolvedValueOnce(pendingJob).mockResolvedValue([pendingJob])
    render(<ImageQualityPanel mediaId="image" customer />)
    await screen.findByText('Chưa kiểm tra ảnh này.')
    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra chất lượng AI' }))
    expect(await screen.findByText('Đang chờ')).toBeInTheDocument()
    expect(api).toHaveBeenCalledWith('/api/customer/media/image/quality-checks', expect.objectContaining({ method: 'POST', body: expect.objectContaining({ profile: 'PANORAMA' }) }))
  })
  it('enables review after a realtime event returns a completed check and saves the Inspector decision', async () => {
    const job = { id: 'job', media_id: 'image', mission_id: 'mission', created_at: '2026-11-26T00:00:00Z' }
    const completed = { ...job, status: 'COMPLETED', decision: 'REVIEW_REQUIRED' }
    const onChanged = vi.fn()
    let complete = false
    api.mockImplementation(async (path, options) => {
      if (options?.method === 'POST' && String(path).endsWith('/reviews')) return {
        ...completed, reviews: [{ decision: 'PASS', note: 'Chi tiết cần kiểm tra vẫn rõ', reviewed_at: job.created_at }],
      }
      if (options?.method === 'POST') return { ...job, status: 'PENDING' }
      if (String(path).includes('/image-quality/checks/')) return complete ? completed : { ...job, status: 'PENDING' }
      return complete ? [completed] : api.mock.calls.some(([, options]) => options?.method === 'POST') ? [{ ...job, status: 'PENDING' }] : []
    })

    render(<ImageQualityPanel mediaId="image" missionId="mission" onChanged={onChanged} />)
    const save = screen.getByRole('button', { name: 'Lưu quyết định' })
    await screen.findByText('Chưa kiểm tra ảnh này.')
    expect(save).toBeDisabled()
    expect(screen.getByText('Chọn Kiểm tra chất lượng AI và chờ kết quả để lưu quyết định.')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra chất lượng AI' }))
    expect(await screen.findByText('Đang kiểm tra chất lượng ảnh. Bạn có thể lưu quyết định khi có kết quả.')).toBeVisible()
    expect(save).toBeDisabled()
    await waitFor(() => expect(subscribeMissionWorkspace).toHaveBeenCalled())
    complete = true
    act(() => vi.mocked(subscribeMissionWorkspace).mock.calls.at(-1)![1](['checklist']))
    await waitFor(() => expect(save).toBeEnabled())
    fireEvent.click(screen.getByRole('radio', { name: 'Đạt' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Ghi chú kiểm duyệt' }), {
      target: { value: 'Chi tiết cần kiểm tra vẫn rõ' },
    })
    fireEvent.click(save)
    expect(api).toHaveBeenLastCalledWith('/api/image-quality/checks/job/reviews', {
      method: 'POST',
      body: { decision: 'PASS', note: 'Chi tiết cần kiểm tra vẫn rõ' },
    })
    expect(await screen.findByText('Chi tiết cần kiểm tra vẫn rõ')).toBeVisible()
    expect(onChanged).toHaveBeenCalledTimes(2)
  })

  it.each(['FAILED', 'CANCELLED'])('asks the Inspector to retry a %s check', async (status) => {
    const job = { id: 'job', media_id: 'image', mission_id: 'mission', created_at: '2026-11-26T00:00:00Z', status }
    api.mockResolvedValueOnce([job]).mockResolvedValueOnce(job)
    render(<ImageQualityPanel mediaId="image" />)

    expect(await screen.findByText('Chọn Kiểm tra lại và chờ kết quả để lưu quyết định.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Lưu quyết định' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Kiểm tra lại' })).toBeEnabled()
  })

  it('does not display a fake result after forbidden request', async () => {
    api.mockRejectedValue(new Error('Forbidden'))
    render(<ImageQualityPanel mediaId="other" customer />)
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
    expect(screen.queryByText('Đạt các tiêu chí đã kiểm tra')).not.toBeInTheDocument()
  })
})

it('shows stored decisions and notes in read-only mode without checking or review controls', async () => {
  const job = { id: 'job', media_id: 'image', mission_id: 'mission', created_at: '2026-11-26T00:00:00Z', status: 'COMPLETED', decision: 'PASS',
    reviews: [{ decision: 'PASS', note: 'Ảnh đã được xác nhận', reviewed_at: '2026-11-26T00:00:00Z' }] }
  api.mockResolvedValueOnce([job]).mockResolvedValueOnce(job)
  render(<ImageQualityPanel mediaId="image" readOnly />)
  expect(await screen.findByText('Ảnh đã được xác nhận')).toBeVisible()
  expect(screen.getByText('Kết quả xác nhận')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Kiểm tra lại' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Lưu quyết định' })).toBeNull()
  expect(screen.queryByRole('radiogroup')).toBeNull()
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(api.mock.calls.every(([, options]) => !options?.method || options.method === 'GET')).toBe(true)
})
it('customer jobs update only from their media invalidation or reconnect, without internal workspace access', async () => {
  const job = { id: 'customer-job', media_id: 'image', mission_id: 'mission', created_at: '2026-11-30T00:00:00Z', status: 'PENDING' }
  api.mockResolvedValue([job])
  render(<ImageQualityPanel mediaId="image" customer />)
  await screen.findByText('Đang chờ')
  const listener = vi.mocked(subscribeImageQualityEvents).mock.calls.at(-1)![0]
  const before = api.mock.calls.length
  act(() => listener({ eventId: 'other', mediaId: 'other-image', checkId: 'other-job', occurredAt: job.created_at }))
  expect(api.mock.calls.length).toBe(before)
  const completed = { ...job, status: 'COMPLETED', decision: 'PASS' }
  api.mockResolvedValue([completed])
  act(() => listener({ eventId: 'completed', mediaId: 'image', checkId: job.id, occurredAt: job.created_at }))
  await waitFor(() => expect(screen.queryByText('Đang chờ')).toBeNull())
  expect(screen.getByText('Đã kiểm tra')).toBeVisible()
  expect(subscribeMissionWorkspace).not.toHaveBeenCalled()
  const after = api.mock.calls.length
  act(() => listener())
  await waitFor(() => expect(api.mock.calls.length).toBe(after + 1))
  expect(api.mock.calls.every(([path]) => String(path).startsWith('/api/customer/media/'))).toBe(true)
})
