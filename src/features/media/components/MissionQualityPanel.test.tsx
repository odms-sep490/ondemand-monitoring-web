import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MissionQualityPanel } from './MissionQualityPanel'
import { apiRequest } from '../../../shared/api/httpClient'
import { missionApi } from '../../mission/api/missionApi'
import { subscribeMissionWorkspace } from '../../mission/realtime/missionWorkspaceUpdates'
vi.mock('../../mission/realtime/missionWorkspaceUpdates', () => ({ subscribeMissionWorkspace: vi.fn(() => () => undefined) }))
vi.mock('../../../shared/api/httpClient', () => ({ apiRequest: vi.fn() }))
vi.mock('../../mission/api/missionApi', () => ({
  missionApi: {
    getPermissions: vi.fn(),
    getMissionResult: vi.fn().mockResolvedValue(null),
    getMissionMedia: vi.fn().mockResolvedValue([]),
  },
}))
vi.mock('./ImageQualityPanel', () => ({ ImageQualityPanel: ({ mediaId, readOnly }: { mediaId: string; readOnly?: boolean }) => <div>Chi tiết {mediaId}{readOnly ? ' chỉ xem' : ''}</div> }))
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(subscribeMissionWorkspace).mockImplementation(() => () => undefined)
  vi.mocked(missionApi.getPermissions).mockResolvedValue({ canReviewMissionMedia: true } as never)
  vi.mocked(missionApi.getMissionResult).mockResolvedValue(null)
  vi.mocked(missionApi.getMissionMedia).mockResolvedValue([])
})
it('shows actual batch counts and opens existing image quality detail', async () => {
  vi.mocked(apiRequest).mockResolvedValue([
    { media_id: 'one', file_name: 'Ảnh nét', status: 'COMPLETED', decision: 'PASS' },
    { media_id: 'two', file_name: 'Ảnh chờ' },
  ])
  render(<MissionQualityPanel missionId="mission" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Mở kiểm duyệt' }))
  expect(await screen.findByText(/Tổng ảnh: 2/)).toBeInTheDocument()
  fireEvent.click(screen.getAllByRole('button', { name: 'Xem và duyệt' })[0])
  expect(screen.getByText('Chi tiết one')).toBeInTheDocument()
})
it('shows authorization error without inventing gallery statuses', async () => {
  vi.mocked(apiRequest).mockRejectedValue(new Error('Forbidden'))
  render(<MissionQualityPanel missionId="mission" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Mở kiểm duyệt' }))
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Xem và duyệt' })).not.toBeInTheDocument()
})

it('opens accepted inspection results without batch or review actions', async () => {
  vi.mocked(missionApi.getPermissions).mockResolvedValue({ canViewMissionMedia: true, canReviewImageQuality: false, canReviewMissionMedia: true } as never)
  vi.mocked(apiRequest).mockResolvedValue([{ media_id: 'one', file_name: 'Ảnh đã nghiệm thu', status: 'COMPLETED', decision: 'PASS' }])
  render(<MissionQualityPanel missionId="mission" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Mở kết quả kiểm tra' }))
  expect(await screen.findByText('Ảnh đã nghiệm thu')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Kiểm tra tất cả' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Xem và duyệt' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Xem kết quả' }))
  expect(screen.getByText('Chi tiết one chỉ xem')).toBeInTheDocument()
  expect(vi.mocked(apiRequest).mock.calls.every(([, options]) => !options?.method || options.method === 'GET')).toBe(true)
})
it('locks an open review when acceptance changes permissions through realtime', async () => {
  vi.mocked(apiRequest).mockResolvedValue([{ media_id: 'one', file_name: 'Ảnh', status: 'COMPLETED', decision: 'PASS' }])
  render(<MissionQualityPanel missionId="mission" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Mở kiểm duyệt' }))
  await screen.findByRole('button', { name: 'Xem và duyệt' })
  vi.mocked(missionApi.getPermissions).mockResolvedValue({ canViewMissionMedia: true, canReviewImageQuality: false } as never)
  const listener = vi.mocked(subscribeMissionWorkspace).mock.calls[0][1]
  await act(async () => listener(['permissions']))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Kiểm tra tất cả' })).toBeNull())
  expect(screen.getByRole('button', { name: 'Xem kết quả' })).toBeInTheDocument()
})
it('does not request quality results when the account cannot view mission media', async () => {
  vi.mocked(missionApi.getPermissions).mockResolvedValue({ canViewMissionMedia: false, canReviewImageQuality: false } as never)
  const { container } = render(<MissionQualityPanel missionId="mission" />)
  await waitFor(() => expect(missionApi.getPermissions).toHaveBeenCalled())
  expect(container).toBeEmptyDOMElement()
  expect(apiRequest).not.toHaveBeenCalled()
})

it('refreshes list results on quality checklist invalidations without polling', async () => {
  const api = vi.mocked(apiRequest)
  api.mockResolvedValue([{ media_id: 'one', file_name: 'Ảnh mới', status: 'PENDING' }])
  render(<MissionQualityPanel missionId="mission" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Mở kiểm duyệt' }))
  await screen.findByText('Đang xử lý')
  api.mockResolvedValue([{ media_id: 'one', file_name: 'Ảnh mới', status: 'COMPLETED', decision: 'PASS' }])
  act(() => vi.mocked(subscribeMissionWorkspace).mock.calls.forEach(([, notify]) => notify(['checklist'])))
  expect(await screen.findByText('Đạt')).toBeVisible()
  expect(screen.queryByText('Đang xử lý')).toBeNull()
})
