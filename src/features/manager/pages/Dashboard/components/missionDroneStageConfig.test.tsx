import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { resolveDrone3DStageParams } from './missionDroneStageConfig'
import { MissionDroneStaticFallback } from './MissionDroneStaticFallback'
import { ReferenceMissionPanel } from './ReferenceMissionPanel'
import type { ActiveMission } from '../../../types/dashboard'

describe('missionDroneStageConfig (all 7 workflow stages)', () => {
  it('Stage 0 (Nhận): stationary on platform with propellers stopped', () => {
    const p = resolveDrone3DStageParams('CREATED')
    expect(p.stageIndex).toBe(0)
    expect(p.targetAltitude).toBe(0)
    expect(p.targetPropSpeed).toBe(0)
    expect(p.scanActive).toBe(false)
    expect(p.showCompletionBadge).toBe(false)
  })

  it('Stage 1 (Sẵn sàng): powers on and activates navigation LEDs', () => {
    const p = resolveDrone3DStageParams('SCHEDULED')
    expect(p.stageIndex).toBe(1)
    expect(p.targetAltitude).toBe(0)
    expect(p.ledIntensity).toBeGreaterThan(1.5)
    expect(p.ledPulse).toBe(true)
  })

  it('Stage 2 (Trước bay): activates scanning animation and handles FAILED_PREFLIGHT alert', () => {
    const ok = resolveDrone3DStageParams('PREFLIGHT_CHECKING')
    expect(ok.stageIndex).toBe(2)
    expect(ok.scanActive).toBe(true)
    expect(ok.isFailed).toBe(false)

    const failed = resolveDrone3DStageParams('FAILED_PREFLIGHT')
    expect(failed.stageIndex).toBe(2)
    expect(failed.scanActive).toBe(true)
    expect(failed.isFailed).toBe(true)
    expect(failed.targetPropSpeed).toBe(0)
  })

  it('Stage 3 (Bàn giao): propellers slowly begin rotating', () => {
    const p = resolveDrone3DStageParams('READY_TO_FLY')
    expect(p.stageIndex).toBe(3)
    expect(p.targetPropSpeed).toBeGreaterThan(0)
    expect(p.targetPropSpeed).toBeLessThan(12)
  })

  it('Stage 4 (Bay): takes off, hovers, spins propellers continuously, and enables flight cone', () => {
    const fly = resolveDrone3DStageParams('IN_FLIGHT')
    expect(fly.stageIndex).toBe(4)
    expect(fly.targetAltitude).toBeGreaterThan(0.5)
    expect(fly.targetPropSpeed).toBeGreaterThan(20)
    expect(fly.hoverAmplitude).toBeGreaterThan(0)
    expect(fly.flightConeActive).toBe(true)

    const ret = resolveDrone3DStageParams('RETURNING')
    expect(ret.stageIndex).toBe(4)
    expect(ret.targetAltitude).toBeLessThan(fly.targetAltitude)
  })

  it('Stage 5 (Sau bay): lands smoothly and propellers gradually stop', () => {
    const p = resolveDrone3DStageParams('POSTFLIGHT_CHECKING')
    expect(p.stageIndex).toBe(5)
    expect(p.targetAltitude).toBe(0)
    expect(p.targetPropSpeed).toBeLessThan(3)
    expect(p.flightConeActive).toBe(false)
  })

  it('Stage 6 (Nghiệm thu): displays 3D completion checkmark with green confirmation ring', () => {
    const review = resolveDrone3DStageParams('AWAITING_REVIEW')
    expect(review.stageIndex).toBe(6)
    expect(review.showCompletionBadge).toBe(true)
    expect(review.targetPropSpeed).toBe(0)

    const done = resolveDrone3DStageParams('COMPLETED')
    expect(done.stageIndex).toBe(6)
    expect(done.showCompletionBadge).toBe(true)
    expect(done.isCompleted).toBe(true)
  })

  it('renders static fallback cleanly and preserves Open Mission button + 7-stage progress bar', () => {
    const { container } = render(<MissionDroneStaticFallback status="COMPLETED" accent="#10b981" />)
    expect(container.querySelector('[data-stage="6"]')).toBeTruthy()

    const missions: ActiveMission[] = [
      {
        missionId: 'ms-1',
        missionCode: 'MS-51025',
        orderId: 'ord-1',
        orderCode: 'ORD-20261130-59FC64',
        status: 'IN_FLIGHT',
        scheduledStartAt: '2026-12-07T08:00:00Z',
        operatorName: 'Seed Staff 1',
        droneName: 'DRN-009',
        attentionRequired: false,
      },
    ]
    render(<ReferenceMissionPanel missions={missions} />)
    expect(screen.getByText('MS-51025')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Mở nhiệm vụ|Open mission/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/Tiến trình nhiệm vụ|Mission progress/i)).toBeInTheDocument()
  })
})
