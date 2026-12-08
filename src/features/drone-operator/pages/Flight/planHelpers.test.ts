import { describe, expect, it } from 'vitest'

import { buildConstructionChecklistWaypoints } from './planHelpers'

describe('construction checklist flight altitude', () => {
  it('keeps the original seven-waypoint route without intermediate video detours', () => {
    const points = buildConstructionChecklistWaypoints(60)
    expect(points).toHaveLength(7)
    expect(points.map(({ simX, simY }) => [simX, simY])).toEqual([
      [0, -280], [144.38, -113.89], [144.38, 61.11],
      [311.37, 61.11], [311.37, -113.89], [144.38, -113.89], [0, -280],
    ])
    expect(points.map((point) => point.sequence)).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(points.filter((point) => point.mediaActions?.includes('photo'))).toHaveLength(4)
    expect(points.some((point) => point.reason === 'CHECKLIST_VIDEO_TRANSIT')).toBe(false)
  })
  it.each([20, 60, 90])('uses the order altitude of %i m for media waypoints', (altitude) => {
    const waypoints = buildConstructionChecklistWaypoints(altitude)
    const checklistWaypoints = waypoints.filter((point) =>
      Boolean(point.mediaActions?.length),
    )

    expect(checklistWaypoints).toHaveLength(5)
    expect(checklistWaypoints.every((point) => point.altitudeM === altitude)).toBe(
      true,
    )
    expect(checklistWaypoints.flatMap((point) => point.mediaActions ?? []))
      .toEqual(expect.arrayContaining(['photo', 'video_start', 'video_stop']))
  })
})
