import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { PreflightChecklistPanel } from '../components/PreflightChecklistPanel'
import { preflightGroups } from '../components/PreflightItem'
import {
  fetchCurrentPersistedPreflight,
  fetchPersistedPreflight,
  updatePersistedPreflightItem,
} from '../preflightApi'
import { collectPreflightSuggestions } from '../preflightTelemetry'
import type { PersistedPreflightCheck } from '../preflightTypes'
import { setLanguage } from '../../../../../shared/i18n'
vi.mock('../preflightApi', async (original) => ({
  ...(await original<typeof import('../preflightApi')>()),
  fetchCurrentPersistedPreflight: vi.fn(),
  fetchPersistedPreflight: vi.fn(),
  updatePersistedPreflightItem: vi.fn(),
}))
vi.mock('../preflightTelemetry', () => ({
  collectPreflightSuggestions: vi.fn(),
}))
vi.mock('../../../../notifications/notificationRealtime', () => ({
  subscribeMissionWorkspaceEvents: () => () => {},
}))
vi.mock('../usePreflightRuntimeEffects', () => ({
  usePreflightRuntimeEffects: vi.fn(),
}))
vi.mock('../usePreflightPersistenceEffects', () => ({
  usePreflightPersistenceEffects: vi.fn(),
}))
vi.mock('../usePreflightBackendSync', () => ({
  usePreflightBackendSync: () => ({ syncRuntimeStatusToBackend: vi.fn() }),
}))
let server: PersistedPreflightCheck
beforeEach(() => {
  vi.resetAllMocks()
  setLanguage('vi')
  const pending = [
    'camera_health',
    'flight_controller',
    'monitoring_connection',
  ]
  server = {
    id: 'check',
    deviceId: 'device',
    deviceAssignmentId: 'assignment',
    status: 'CHECKING',
    progressPercent: 72,
    startedAt: new Date().toISOString(),
    items: preflightGroups('vi')
      .flatMap((g) => g.items)
      .map((item) => ({
        checkType: item.key,
        checkName: item.label,
        status: pending.includes(item.key) ? 'PENDING' : 'PASSED',
        checkLevel: 'CRITICAL',
        measuredValue: item.key === 'battery_health' ? '100%' : undefined,
      })),
  }
  vi.mocked(fetchCurrentPersistedPreflight).mockImplementation(async () =>
    structuredClone(server),
  )
  vi.mocked(fetchPersistedPreflight).mockImplementation(async () =>
    structuredClone(server),
  )
  vi.mocked(collectPreflightSuggestions).mockResolvedValue({
    camera_health: { measuredValue: 'frame', result: 'ok' },
    flight_controller: { measuredValue: 'connected', result: 'ok' },
    monitoring_connection: { measuredValue: 'timestamp', result: 'ok' },
  })
  vi.mocked(updatePersistedPreflightItem).mockImplementation(
    async (_id, key, update) => {
      server.items = server.items.map((item) =>
        item.checkType === key
          ? {
              ...item,
              status: update.status,
              message: update.message,
              measuredValue: update.measuredValue,
            }
          : item,
      )
      const done = server.items.filter(
        (item) => item.status === 'PASSED' || item.status === 'FAILED',
      ).length
      server.progressPercent = Math.floor((done / server.items.length) * 100)
      server.status = server.items.some((item) => item.status === 'FAILED')
        ? 'FAILED'
        : done === server.items.length
          ? 'PASSED'
          : 'CHECKING'
      return structuredClone(server)
    },
  )
})
it('resumes an 8/11 checklist, saves telemetry and preserves a direct manual correction after remount', async () => {
  const view = render(
    <PreflightChecklistPanel
      missionId="mission"
      deviceId="device"
      deviceAssignmentId="assignment"
      manualOnly
    />,
  )
  expect(await screen.findByText('11/11')).toBeInTheDocument()
  expect(updatePersistedPreflightItem).toHaveBeenCalledTimes(3)
  expect(server.progressPercent).toBe(100)
  const row = screen
    .getByText('Hệ thống camera', { selector: '.preflight-item-row__title' })
    .closest('.preflight-item-row') as HTMLElement
  fireEvent.click(within(row).getByRole('button', { name: 'Không đạt' }))
  fireEvent.change(within(row).getByRole('textbox'), {
    target: { value: 'Camera bị mờ' },
  })
  fireEvent.click(within(row).getByRole('button', { name: 'Xác nhận' }))
  await waitFor(() => expect(screen.getByText('10/11')).toBeInTheDocument())
  expect(
    server.items.find((item) => item.checkType === 'camera_health')?.status,
  ).toBe('FAILED')
  expect(updatePersistedPreflightItem).toHaveBeenCalledTimes(4)
  expect(screen.getByText(/Đã ghi nhận các mục có dữ liệu telemetry/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Lập phiếu bảo trì' }))
  expect(await screen.findByRole('dialog')).toBeInTheDocument()
  view.unmount()
  render(
    <PreflightChecklistPanel missionId="mission" deviceId="device"
      deviceAssignmentId="assignment" manualOnly />,
  )
  expect(await screen.findByText('10/11')).toBeInTheDocument()
  const restoredRow = screen.getByText('Hệ thống camera', { selector: '.preflight-item-row__title' }).closest('.preflight-item-row') as HTMLElement
  expect(within(restoredRow).getByRole('button', { name: 'Không đạt' })).toHaveAttribute('aria-pressed', 'true')
  expect(within(restoredRow).queryByRole('button', { name: /Sửa/ })).not.toBeInTheDocument()
  expect(updatePersistedPreflightItem).toHaveBeenCalledTimes(4)
})
it('keeps the saved 8/11 results and manual controls when telemetry cannot be read', async () => {
  vi.mocked(collectPreflightSuggestions).mockResolvedValue({})
  render(
    <PreflightChecklistPanel
      missionId="mission"
      deviceId="device"
      deviceAssignmentId="assignment"
      manualOnly
    />,
  )
  expect(await screen.findByText('8/11')).toBeInTheDocument()
  await waitFor(() =>
    expect(collectPreflightSuggestions).toHaveBeenCalledOnce(),
  )
  expect(updatePersistedPreflightItem).not.toHaveBeenCalled()
})
