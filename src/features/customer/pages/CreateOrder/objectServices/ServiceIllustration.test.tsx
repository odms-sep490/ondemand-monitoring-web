import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { ServiceIllustration } from './ServiceIllustration'
import { serviceExample } from './serviceExamples'

const viText = (vi: string) => vi
it('illustrates each standard service and keeps custom catalog entries usable', () => {
  const codes = [
    'AREA_MONITORING',
    'EXTERIOR_INSPECTION',
    'ROOF_INSPECTION',
    'CONSTRUCTION_PROGRESS',
    'FOREST_MONITORING',
    'WATER_MONITORING',
    'LANDSCAPE_MONITORING',
    'CROP_MONITORING',
    'INFRASTRUCTURE_INSPECTION',
  ]
  const view = render(
    <>
      {[...codes, 'UNLISTED'].map((code) => (
        <ServiceIllustration code={code} tr={viText} key={code} />
      ))}
    </>,
  )
  const scenes = [...view.container.querySelectorAll('.osp-scene')]
  expect(scenes).toHaveLength(codes.length)
  expect(new Set(scenes.map((s) => s.innerHTML)).size).toBe(codes.length)
  expect(view.container.querySelector('.osp-symbol')).toBeTruthy()
  view.unmount()
})
it('matches the survey example to the active object with a general fallback', () => {
  const example = (type: string) =>
    serviceExample('AREA_MONITORING', viText, type).example
  expect(example('SPORTS')).toContain('mặt sân')
  expect(example('BUILDING')).toContain('tòa nhà')
  expect(example('WHOLE_AREA')).toContain('khuôn viên')
})
