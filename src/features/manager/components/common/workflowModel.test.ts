import { describe, expect, it } from 'vitest'

import {
  MISSION_PLANNING_STAGES,
  MISSION_STAGES,
  missionProgress,
} from './workflowModel'

describe('Mission workflow', () => {
  it('moves directly to execution and completion without a flight permit stage', () => {
    expect(MISSION_STAGES).toEqual([
      'execute',
      'done',
    ])
    expect(MISSION_PLANNING_STAGES).toEqual([
      'execute',
    ])
    expect(missionProgress('READY').current).toBe('execute')
    expect(missionProgress('SCHEDULED').current).toBe('execute')
    expect(missionProgress('AWAITING_REVIEW').current).toBe('done')
  })
})
