import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { setLanguage } from '../../../../shared/i18n'
import ReturnToBase from './ReturnToBase'
import type { Drone } from '../../types/omss'
import type { ControllerEvent } from '../../api/controllerEvents'
const channel = vi.hoisted(() => ({ next: undefined as ((event: ControllerEvent) => void) | undefined, error: undefined as (() => void) | undefined }))
vi.mock('../../api/controllerEvents', () => ({ subscribeControllerEvents: (next: typeof channel.next, error: typeof channel.error) => { channel.next = next; channel.error = error; return () => {} } }))
afterEach(() => vi.restoreAllMocks())

vi.mock('../../api/flightControlApi', () => ({
  flightControlApi: {
    status: vi.fn().mockResolvedValue({ online: true }),
  },
}))

const drone = {
  id: 'DRN-1',
  name: 'DRN-1',
  model: 'X500',
  serialNumber: 'DRN-1',
  state: 'ACTIVE_MISSION',
  battery: 60,
  gpsCount: 10,
  storageMB: 100,
} as Drone

describe('ReturnToBase', () => {
  it('renders Vietnamese text by default', () => {
    render(<ReturnToBase drone={drone} missionId="MS-1" onLanded={vi.fn()} />)
    expect(screen.getByText('Quay về căn cứ')).toBeInTheDocument()
  })

  it('renders English text after switching language', () => {
    render(<ReturnToBase drone={drone} missionId="MS-1" onLanded={vi.fn()} />)
    act(() => setLanguage('en'))
    expect(screen.getByText('Return to base')).toBeInTheDocument()
  })
})


it('requires live matching telemetry stable for two seconds and resets landing confirmation after disconnection', () => {
  let now = 0
  vi.spyOn(Date, 'now').mockImplementation(() => now)
  const onLanded = vi.fn()
  render(<ReturnToBase drone={drone} missionId="MS-1" onLanded={onLanded} />)
  const emit = (missionId = 'MS-1') => act(() => channel.next?.({ status: {
    online: true, missionId, deviceId: drone.id, connection: { px4Connected: true },
    positionReady: true, inAir: false, altitudeM: 0.2, speedMps: 0,
  } }))
  emit('another-mission')
  now = 5000
  emit()
  now = 5200
  emit()
  expect(onLanded).not.toHaveBeenCalled()
  act(() => channel.error?.())
  now = 7000
  emit()
  now = 8800
  emit()
  expect(onLanded).not.toHaveBeenCalled()
  now = 9000
  emit()
  expect(onLanded).toHaveBeenCalledOnce()
  now = 9200
  emit()
  expect(onLanded).toHaveBeenCalledOnce()
})
