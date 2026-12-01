import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLanguage } from '../../../../shared/i18n'
import RuntimePreflightCheck from './RuntimePreflightCheck'
import type { ControllerEvent } from '../../api/controllerEvents'
import type { RuntimePreflightStatus } from '../../pages/Preflight/preflightTypes'

const stream = vi.hoisted(() => ({ next: undefined as ((event: ControllerEvent) => void) | undefined, error: undefined as (() => void) | undefined, stopped: vi.fn() }))
vi.mock('../../api/controllerEvents', () => ({ subscribeControllerEvents: (next: typeof stream.next, error: typeof stream.error) => {
  stream.next = next; stream.error = error
  return stream.stopped
} }))
const ready: RuntimePreflightStatus = { checkId: 'PF-1', status: 'READY' as const, progress: 100, checks: [
  { key: 'PX4', name: 'PX4 Flight Controller', status: 'PASS' as const, message: 'Ready for takeoff', critical: true },
] }
const response = (checkId: string) => Promise.resolve({ ok: true, json: async () => ({ checkId, status: 'CHECKING' }) } as Response)
async function emit(payload = ready) {
  await waitFor(() => expect(stream.next).toBeDefined())
  act(() => stream.next?.({ status: { online: true }, preflight: payload }))
}
beforeEach(() => { setLanguage('en'); stream.next = undefined; stream.error = undefined; stream.stopped.mockClear() })
afterEach(() => { cleanup(); vi.restoreAllMocks() })
it('does not repeatedly POST when the controller is offline; retries only on the explicit action', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline')).mockImplementation(() => response('PF-1'))
  render(<RuntimePreflightCheck onReady={vi.fn()} />)
  await screen.findByText(/Waiting for flight controller preflight API/i)
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('button', { name: /ok - go to drone operator/i })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: /retry failed checks/i }))
  await emit()
  await waitFor(() => expect(screen.getByRole('button', { name: /ok - go to drone operator/i })).toBeEnabled())
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(fetch.mock.calls.every(([, init]) => init?.method === 'POST')).toBe(true)
})
it('enables continuation only for a matching READY event, without status polling', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(() => response('PF-1'))
  const onReady = vi.fn()
  render(<RuntimePreflightCheck onReady={onReady} />)
  await emit({ ...ready, checkId: 'another-check' })
  expect(screen.getByRole('button', { name: /ok - go to drone operator/i })).toBeDisabled()
  await emit()
  const button = screen.getByRole('button', { name: /ok - go to drone operator/i })
  await waitFor(() => expect(button).toBeEnabled())
  fireEvent.click(button)
  await waitFor(() => expect(onReady).toHaveBeenCalledOnce())
  expect(fetch).toHaveBeenCalledTimes(1)
})
it('shows backend refusal without leaving the preflight screen', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(() => response('PF-1'))
  const onReady = vi.fn().mockRejectedValue(new Error('Waiting for fresh drone telemetry'))
  render(<RuntimePreflightCheck onReady={onReady} />)
  await emit()
  const button = screen.getByRole('button', { name: /ok - go to drone operator/i })
  await waitFor(() => expect(button).toBeEnabled())
  fireEvent.click(button)
  await screen.findByText('Waiting for fresh drone telemetry')
  expect(onReady).toHaveBeenCalledOnce()
})
it('keeps critical failures blocked and starts a fresh check only after Retry', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementationOnce(() => response('PF-1')).mockImplementation(() => response('PF-2'))
  render(<RuntimePreflightCheck onReady={vi.fn()} />)
  await emit({ ...ready, status: 'FAILED', checks: [{ ...ready.checks[0], status: 'FAIL', message: 'PX4 heartbeat not available' }] })
  expect(screen.getByRole('button', { name: /ok - go to drone operator/i })).toBeDisabled()
  const previous = stream.next
  fireEvent.click(screen.getByRole('button', { name: /retry failed checks/i }))
  await waitFor(() => expect(stream.next).not.toBe(previous))
  await emit({ ...ready, checkId: 'PF-2' })
  await waitFor(() => expect(screen.getByRole('button', { name: /ok - go to drone operator/i })).toBeEnabled())
  expect(fetch).toHaveBeenCalledTimes(2)
})


it('blocks continuation on a lost telemetry stream and recovers from a fresh matching event', async () => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(() => response('PF-1'))
  render(<RuntimePreflightCheck onReady={vi.fn()} />)
  await emit()
  const button = screen.getByRole('button', { name: /ok - go to drone operator/i })
  await waitFor(() => expect(button).toBeEnabled())
  act(() => stream.error?.())
  expect(button).toBeDisabled()
  await emit()
  await waitFor(() => expect(button).toBeEnabled())
})
