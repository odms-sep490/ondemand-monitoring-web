import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ReferenceMissionPanel } from '../components/ReferenceMissionPanel'

vi.mock('../components/MissionDrone3DStage', () => ({ default: () => null }))

const mission = {
  missionId: 'm1',
  missionCode: 'MS-1',
  orderId: 'o1',
  orderCode: 'ORD-1',
  operatorName: 'Pilot',
  droneName: 'DRN-1',
  status: 'IN_PROGRESS',
  scheduledStartAt: '2026-12-06T01:00:00Z',
  attentionRequired: false,
}

describe('dashboard flight lifecycle', () => {
  it('does not show a completed flight as live while mission acceptance is pending', () => {
    render(
      <ReferenceMissionPanel
        missions={[{ ...mission, operationStatus: 'COMPLETED' }]}
        totalCount={1}
      />,
    )
    expect(
      document.querySelector('.mgr-dash-mp-title strong'),
    ).toHaveTextContent('Nghiệm thu')
    expect(document.querySelector('.mgr-dash-mission-item.is-live')).toBeNull()
  })

  it('shows live flight only for a currently operating device', () => {
    render(
      <ReferenceMissionPanel
        missions={[{ ...mission, operationStatus: 'IN_PROGRESS' }]}
        totalCount={1}
      />,
    )
    expect(
      document.querySelector('.mgr-dash-mp-title strong'),
    ).toHaveTextContent('Bay')
    expect(
      document.querySelector('.mgr-dash-mission-item.is-live'),
    ).not.toBeNull()
  })

  it('shows the true total when the backend preview contains fewer missions', () => {
    render(
      <ReferenceMissionPanel
        missions={[{ ...mission, operationStatus: 'COMPLETED' }]}
        totalCount={9}
      />,
    )
    expect(
      screen.getByText('Hiển thị 1/9 nhiệm vụ đang xử lý.'),
    ).toBeInTheDocument()
  })
})
