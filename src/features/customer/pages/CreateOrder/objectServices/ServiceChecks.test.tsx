import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { ServiceChecks } from './ServiceChecks'

afterEach(cleanup)
const legacy = [{ content: 'Legacy task', required: true }]
const service = {
  checklists: legacy,
  checksByObject: {
    building: [
      {
        code: 'GEN08',
        titleVi: 'Quay video',
        titleEn: 'Video',
        media: 'VIDEO',
        outcome: 'OPTIONAL' as const,
      },
    ],
    sports: [],
  },
}
it('uses the active object and never revives a hidden task', () => {
  const { rerender } = render(
    <ServiceChecks service={service} objectId="building" tr={(vi) => vi} />,
  )
  expect(screen.getByText('Quay video')).toBeTruthy()
  expect(screen.getByText('Tùy chọn')).toBeTruthy()
  rerender(
    <ServiceChecks service={service} objectId="sports" tr={(vi) => vi} />,
  )
  expect(screen.queryByText('Quay video')).toBeNull()
  expect(screen.queryByText('Legacy task')).toBeNull()
  expect(screen.getByText(/Chưa có checklist/)).toBeTruthy()
})
it('supports old responses without Phase 4 rules', () => {
  render(
    <ServiceChecks
      service={{ checklists: legacy }}
      objectId="building"
      tr={(_, en) => en}
    />,
  )
  expect(screen.getByText('Legacy task')).toBeTruthy()
  expect(screen.getByText('Required')).toBeTruthy()
})
