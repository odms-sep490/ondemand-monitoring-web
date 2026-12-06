import { describe, expect, it } from 'vitest'

import { buildConstructionChecklistWaypoints } from './planHelpers'

describe('construction checklist flight altitude', () => {
  it.each([20, 60, 90])('uses the order altitude of %i m for media waypoints', (altitude) => {
    const waypoints = buildConstructionChecklistWaypoints(altitude)
    const checklistWaypoints = waypoints.filter((point) =>
      point.reason.startsWith('CHECKLIST_'),
    )

    expect(checklistWaypoints).toHaveLength(5)
    expect(checklistWaypoints.every((point) => point.altitudeM === altitude)).toBe(
      true,
    )
    expect(checklistWaypoints.flatMap((point) => point.mediaActions ?? []))
      .toEqual(expect.arrayContaining(['photo', 'video_start', 'video_stop']))
  })
})
