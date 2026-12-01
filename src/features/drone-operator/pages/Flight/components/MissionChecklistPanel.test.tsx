import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MissionChecklistPanel } from './MissionChecklistPanel'
import { notifyFlightLocalMediaChanged } from './MissionCapturedMediaPanel'
import type { Mission } from '../../../types/omss'
import type { MissionChecklistResponse } from '../../../../mission/types/checklistExecution'

const state = vi.hoisted(() => ({
  reload: vi.fn(),
  loading: false,
  canDetach: false,
  queueBusy: false,
  forget: vi.fn().mockResolvedValue(undefined),
  local: undefined as MissionChecklistResponse | undefined,
  jobs: [] as Array<{ id: string; stage: string }>,
}))
vi.mock('./MissionCapturedMediaPanel', () => ({ notifyFlightLocalMediaChanged: vi.fn() }))
vi.mock('../../../../mission/hooks/useMissionMonitoring', () => ({
  useMissionMonitoring: () => ({
    reload: state.reload, loading: state.loading, error: undefined,
    data: { checklist: { missionId: 'm1', executions: [] }, permissions: { canDetachChecklistEvidence: state.canDetach }, result: null },
  }),
}))
vi.mock('../../../../media/upload/useStaffLocalEvidence', () => ({
  useStaffLocalEvidence: () => ({ data: state.local, loading: !state.local }),
}))
vi.mock('../../../../mission/hooks/useMissionEvidenceQueue', () => ({
  useMissionEvidenceQueue: () => ({ jobs: state.jobs, busy: state.queueBusy, forget: state.forget }),
}))
vi.mock('../../../../mission/components/MonitoringChecklistSection', () => ({
  MonitoringChecklistSection: ({ data, refresh, loading, resultKnown, canDetach, evidenceDetached }: { data?: MissionChecklistResponse; refresh: () => void; loading: boolean; resultKnown: boolean; canDetach: boolean; evidenceDetached: (executionId: string, mediaId: string) => Promise<void> }) => (
    <div>
      {canDetach && <button onClick={() => void evidenceDetached("execution-1", "media-1")}>Detach evidence</button>}
      <button onClick={refresh}>Refresh checklist</button>
      <output aria-label="Result known">{String(resultKnown)}</output>
      {data && <input aria-label="Row draft" disabled={loading} />}
    </div>
  ),
}))
const mission = { id: 'MS-1', backendId: 'm1', maxAltitudeM: 10, estimatedMinutes: 20 } as Mission
const checklist = { missionId: 'm1', executions: [], readyForSubmission: false, legacySnapshot: false }
beforeEach(() => {
  vi.clearAllMocks()
  state.canDetach = false
  state.queueBusy = false
  state.loading = false
  state.local = checklist
  state.jobs = []
  state.reload = vi.fn()
})

it('does not replay finished queue refreshes when callback identities change', async () => {
  state.jobs = [{ id: 'job1', stage: 'DONE' }]
  const first = vi.fn()
  const { rerender } = render(<MissionChecklistPanel mission={mission} progress={0} onChecklistChanged={first} />)
  await waitFor(() => expect(first).toHaveBeenCalledOnce())
  expect(notifyFlightLocalMediaChanged).toHaveBeenCalledExactlyOnceWith('m1')
  const latest = vi.fn()
  const latestReload = vi.fn()
  state.reload = latestReload
  rerender(<MissionChecklistPanel mission={mission} progress={1} onChecklistChanged={latest} />)
  expect(latest).not.toHaveBeenCalled()
  expect(latestReload).not.toHaveBeenCalled()
  expect(notifyFlightLocalMediaChanged).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByText('Refresh checklist'))
  expect(latest).toHaveBeenCalledOnce()
  expect(latestReload).toHaveBeenCalledOnce()
})

it('keeps checklist rows and drafts mounted while local evidence resolves', () => {
  const { rerender } = render(<MissionChecklistPanel mission={mission} progress={0} />)
  const input = screen.getByRole('textbox', { name: 'Row draft' })
  fireEvent.change(input, { target: { value: 'unsaved observation' } })
  state.local = undefined
  rerender(<MissionChecklistPanel mission={mission} progress={1} />)
  expect(screen.getByRole('textbox')).toBe(input)
  expect(input).toHaveValue('unsaved observation')
  expect(input).toBeDisabled()
  state.local = { ...checklist }
  rerender(<MissionChecklistPanel mission={mission} progress={2} />)
  expect(screen.getByRole('textbox')).toBe(input)
  expect(input).toBeEnabled()
  state.local = undefined
  rerender(<MissionChecklistPanel mission={{ ...mission, backendId: 'm2' }} progress={0} />)
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
})

it('retains the known result during background workspace refresh', () => {
  const { rerender } = render(<MissionChecklistPanel mission={mission} progress={0} />)
  expect(screen.getByLabelText('Result known')).toHaveTextContent('true')
  state.loading = true
  rerender(<MissionChecklistPanel mission={mission} progress={1} />)
  expect(screen.getByLabelText('Result known')).toHaveTextContent('true')
  expect(screen.getByRole('textbox')).toBeDisabled()
})

it('enables authorized flight detach and forgets the completed attach job for reattachment', async () => {
  state.canDetach = true
  render(<MissionChecklistPanel mission={mission} progress={0} />)
  fireEvent.click(screen.getByRole('button', { name: 'Detach evidence' }))
  await waitFor(() => expect(state.forget).toHaveBeenCalledExactlyOnceWith('execution-1', 'media-1'))
})

it('does not enable flight detach without server permission or during an active transfer', () => {
  const { rerender } = render(<MissionChecklistPanel mission={mission} progress={0} />)
  expect(screen.queryByRole('button', { name: 'Detach evidence' })).not.toBeInTheDocument()
  state.canDetach = true
  state.queueBusy = true
  rerender(<MissionChecklistPanel mission={mission} progress={1} />)
  expect(screen.queryByRole('button', { name: 'Detach evidence' })).not.toBeInTheDocument()
  expect(state.forget).not.toHaveBeenCalled()
})
