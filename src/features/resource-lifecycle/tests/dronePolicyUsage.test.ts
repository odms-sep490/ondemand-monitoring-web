import { expect, it } from 'vitest'
import { dronePolicyUsage } from '../dronePolicyUsage'
import type { DroneHealthResponse, PolicyResponse } from '../types'

const drone = {
  deviceId: 'd1',
  deviceName: 'Drone A',
  lifetimeActualSeconds: 360000,
  sinceMaintenanceSeconds: 7200,
  remainingSeconds: 10800,
  activePolicyId: 'p1',
  activePolicyRevision: 2,
  activePolicyName: 'Bảo trì 5 giờ',
} as DroneHealthResponse
const policy = {
  id: 'p1',
  family: 'MAINTENANCE', targetId: 'd1', name: 'Maintenance', active: true,
  effectiveAt: '2026-11-30T00:00:00Z', reason: 'Test',
  createdBy: 'manager', updatedAt: '2026-11-30T00:00:00Z',
  revision: 2,
  rules: { maxFlightHours: 5 },
} satisfies PolicyResponse

it('uses hours in the maintenance cycle and the applied policy rather than lifetime hours', () => {
  expect(dronePolicyUsage(drone, [policy])).toMatchObject({
    usedHours: 2,
    limitHours: 5,
    remainingHours: 3,
  })
})
it('keeps missing usage distinct from a recorded zero and never guesses a policy threshold', () => {
  expect(
    dronePolicyUsage({ ...drone, sinceMaintenanceSeconds: null }, []),
  ).toMatchObject({ usedHours: null, limitHours: null })
  expect(
    dronePolicyUsage({ ...drone, sinceMaintenanceSeconds: 0 }, [policy])
      .usedHours,
  ).toBe(0)
  expect(
    dronePolicyUsage(drone, [{ ...policy, revision: 3 }]).limitHours,
  ).toBeNull()
})
it('preserves usage beyond the limit even when remaining time is clamped to zero', () => {
  expect(
    dronePolicyUsage(
      { ...drone, sinceMaintenanceSeconds: 21600, remainingSeconds: 0 },
      [policy],
    ),
  ).toMatchObject({ usedHours: 6, limitHours: 5, remainingHours: 0 })
})
