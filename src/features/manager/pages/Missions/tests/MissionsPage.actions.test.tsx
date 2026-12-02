import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { missionActionsApi, type ManagerMissionAction } from '../../../api/missionActionsApi'
import { missionsApi } from '../../../api/missionsApi'
import { planningApi } from '../../../api/planningApi'
import type { ExecutionPlan } from '../../../types/planning'
import type { MissionCalendarItem } from '../../../types/missions'
import { setLanguage } from '../../../../../shared/i18n'
import { MissionsPage } from '../MissionsPage'

const realtime = vi.hoisted(() => ({ listener: undefined as undefined | ((event?: unknown, replay?: boolean) => void) }))
vi.mock('../../../../notifications/notificationRealtime', () => ({
  subscribeNotificationRefresh: (listener: typeof realtime.listener) => {
    realtime.listener = listener
    return () => { realtime.listener = undefined }
  },
}))
const customer: ManagerMissionAction = {
  id: 'customer', kind: 'CUSTOMER_REVISION', missionId: 'source', sourceMissionId: 'source',
  orderId: 'order', reference: 'MS-SOURCE', revisionCaseId: 'case', occurredAt: '2026-11-29T00:00:00Z',
}
const flight: ManagerMissionAction = {
  ...customer, id: 'flight', kind: 'INSPECTION_FLIGHT_PLANNING', missionId: 'child', correctionId: 'correction',
}
const missionDefaults = {
  orderCode: 'ORD-1', droneId: null, operatorId: null, droneAssignmentId: null, operatorAssignmentId: null,
  scheduledStartAt: null, scheduledEndAt: null, addressText: null, centerLat: null, centerLon: null,
  radiusM: null, requiredSensor: null, mediaRequirements: [], flightPlan: null, waypoints: [],
  serviceLabel: null, droneCode: null, droneName: null, operatorName: null,
}
beforeEach(() => {
  setLanguage('vi')
  vi.spyOn(planningApi, 'getExecutionPlan').mockResolvedValue({ planStatus: 'FINALIZED' } as ExecutionPlan)
  vi.spyOn(missionActionsApi, 'list').mockResolvedValue([customer, flight])
  vi.spyOn(missionsApi, 'listMissions').mockResolvedValue({ items: [
    { ...missionDefaults, id: 'source', missionCode: 'MS-SOURCE', orderId: 'order', status: 'COMPLETED', staffAssignments: [] },
    { ...missionDefaults, id: 'child', missionCode: 'MS-CHILD', orderId: 'order', status: 'PLANNING', staffAssignments: [] },
    { ...missionDefaults, id: 'other', missionCode: 'MS-OTHER', orderId: 'order', status: 'COMPLETED', staffAssignments: [] },
  ] satisfies MissionCalendarItem[] })
})
afterEach(() => { vi.restoreAllMocks() })
it('exposes customer revisions and supplemental drafts even before the order plan is finalized', async () => {
  const plan = vi.spyOn(planningApi, 'getExecutionPlan')
  render(<MissionsPage />)
  const source = (await screen.findByText('MS-SOURCE')).closest('tr')!
  expect(within(source).getByText('Khách yêu cầu chỉnh sửa')).toBeInTheDocument()
  expect(within(source).getByRole('link', { name: 'Xử lý yêu cầu' })).toHaveAttribute('href', '#portal/manager/missions/source/detail?tab=result&revision=case')
  const child = screen.getByText('MS-CHILD').closest('tr')!
  expect(within(child).getByRole('link', { name: 'Lập kế hoạch' })).toHaveAttribute('href', '#portal/manager/orders/order/inspection/source/correction')
  expect(within(child).queryByRole('link', { name: 'Tiếp tục thiết lập' })).not.toBeInTheDocument()
  expect(plan).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Cần xử lý' }))
  await waitFor(() => expect(screen.queryByText('MS-OTHER')).not.toBeInTheDocument())
  expect(screen.getByText('MS-SOURCE')).toBeInTheDocument()
})
it('refreshes after a realtime event without replacing the existing table while fetching', async () => {
  render(<MissionsPage />)
  await screen.findByText('MS-SOURCE')
  const table = screen.getByRole('table')
  let complete!: (value: ManagerMissionAction[]) => void
  vi.mocked(missionActionsApi.list).mockImplementationOnce(() => new Promise(resolve => { complete = resolve }))
  act(() => realtime.listener?.())
  await waitFor(() => expect(complete).toBeDefined())
  expect(screen.getByRole('table')).toBe(table)
  expect(screen.getByText('Khách yêu cầu chỉnh sửa')).toBeInTheDocument()
  act(() => complete([]))
  await waitFor(() => expect(screen.queryByText('Khách yêu cầu chỉnh sửa')).not.toBeInTheDocument())
  expect(screen.getByText('MS-SOURCE')).toBeInTheDocument()
})

it('keeps data on focus and reconciles only when Refresh is clicked without websocket events', async () => {
  render(<MissionsPage />)
  await screen.findByText('Khách yêu cầu chỉnh sửa')
  vi.mocked(missionActionsApi.list).mockResolvedValue([])
  const calls = vi.mocked(missionActionsApi.list).mock.calls.length
  await act(async () => { fireEvent.focus(window) })
  expect(missionActionsApi.list).toHaveBeenCalledTimes(calls)
  fireEvent.click(screen.getByRole('button', { name: /Làm mới/ }))
  await waitFor(() => expect(screen.queryByText('Khách yêu cầu chỉnh sửa')).not.toBeInTheDocument())
  expect(screen.getByText('MS-SOURCE')).toBeInTheDocument()
})
