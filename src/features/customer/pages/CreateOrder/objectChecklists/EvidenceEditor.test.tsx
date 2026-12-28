import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent } from '@testing-library/react'
import { EvidenceEditor, type Group } from './EvidenceEditor'
afterEach(cleanup)
const base: Group = {
  key: 'MAIN',
  mode: 'IMAGE',
  selected: 'IMAGE',
  images: { min: 4, standard: 4, max: 8 },
  requiredAngles: ['TOP'],
  suggestedAngles: ['LEFT'],
  angles: ['TOP'],
  points: { p: 3 },
  sharePoints: true,
  continuous: false,
  segmentSeconds: 0,
  totals: { images: 4, videos: 0, seconds: 0 },
  issues: [],
}
function mount(g: Group) {
  const apply = vi.fn()
  render(
    <EvidenceEditor
      busy={false}
      edits={[]}
      tr={(v) => v}
      apply={apply}
      plan={{ groups: [g], totals: g.totals, issues: [] }}
    />,
  )
  return apply
}
it('changes requested count and required angle without modifying limits', () => {
  const apply = mount({ ...base, issues: ['ANGLE_MISSING'] })
  expect(screen.getByRole('alert')).toHaveTextContent('Thiếu góc bắt buộc')
  fireEvent.change(screen.getByLabelText('Số ảnh'), { target: { value: '6' } })
  fireEvent.click(screen.getByLabelText(/TOP/))
  fireEvent.click(screen.getByText('Tính lại'))
  expect(apply).toHaveBeenCalledWith([{ key: 'MAIN', images: 6, angles: [] }])
})
it('requires an explicit media choice and supports duration', () => {
  const apply = mount({
    ...base,
    mode: 'IMAGE_OR_VIDEO',
    selected: null,
    videos: { min: 1, standard: 1, max: 3 },
    seconds: { min: 10, standard: 20, max: 60 },
    issues: ['CHOOSE_MEDIA'],
  })
  expect(screen.queryByLabelText('Số ảnh')).toBeNull()
  fireEvent.change(screen.getByLabelText(/Loại bằng chứng/), {
    target: { value: 'VIDEO' },
  })
  fireEvent.change(screen.getByLabelText('Giây mỗi video'), {
    target: { value: '30' },
  })
  fireEvent.click(screen.getByText('Tính lại'))
  expect(apply).toHaveBeenCalledWith([
    { key: 'MAIN', media: 'VIDEO', seconds: 30 },
  ])
})
