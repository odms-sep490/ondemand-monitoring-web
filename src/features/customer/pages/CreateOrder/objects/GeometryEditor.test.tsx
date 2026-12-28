import { fireEvent, render, screen, cleanup } from '@testing-library/react'
import { afterEach, it, expect, vi } from 'vitest'
import { GeometryEditor, editRing, translate } from './GeometryEditor'
import { Relations, zoneText } from './Relations'
import {
  api,
  combine,
  polygons,
  type Item,
  type Body,
  type Zone,
  type Report,
} from './draft'
import { rectangleCoverageArea } from '../../../lib/createOrder/coverageGeometry'
const rect = rectangleCoverageArea([106, 10], [106.002, 10.002])
const left = rectangleCoverageArea([106, 10], [106.001, 10.002])
const right = rectangleCoverageArea([106.001, 10], [106.002, 10.002])
const tr = (vi: string) => vi
const item: Item = {
  id: 'a',
  typeCode: 'BUILDING',
  name: 'A',
  shape: 'RECTANGLE',
  geometry: rect,
  answers: {},
  description: '',
}
const body: Body = {
  objects: [item],
  step: 'OBJECTS',
  catalogVersion: 1,
  area: {
    address: 'A',
    coverageArea: rect,
    coverageAreaCenter: null,
    radiusM: 10,
    coverageAreaShape: 'RECTANGLE',
  },
}
const zone: Zone = {
  id: 'a',
  areaM2: 100,
  status: 'PARTIAL',
  objectRatio: 0.4,
  areaRatio: 0.9,
  pieces: [left, right],
  origin: { typeCode: 'BUILDING', geometry: rect },
}
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})
function editor() {
  const apply = vi.fn()
  render(
    <GeometryEditor
      id="draft"
      version={3}
      body={body}
      zone={zone}
      item={item}
      pending={false}
      apply={apply}
      redraw={vi.fn()}
      editing={vi.fn()}
      tr={tr}
    />,
  )
  return apply
}
it('preserves holes and disconnected parts when moving or editing the first vertex', () => {
  const hole = rectangleCoverageArea([106.0002, 10.0002], [106.0004, 10.0004])
  const g = combine([
    { ...left, coordinates: [...left.coordinates, ...hole.coordinates] },
    right,
  ])
  const changed = polygons(editRing(g, [0, 0, 0], [106.0001, 10]))
  expect(changed[0].coordinates[0].at(-1)).toEqual([106.0001, 10])
  expect(changed[0].coordinates[1]).toEqual(hole.coordinates[0])
  expect(changed[1]).toEqual(right)
  expect(polygons(translate(g, 1, 1))[0].coordinates[1][0]).toEqual([
    107.0002, 11.0002,
  ])
  expect(polygons(g)[0].coordinates[0][0]).toEqual([106, 10])
})
it('retains id and fields when clipping and keeps only selected fragments', () => {
  const apply = editor()
  fireEvent.click(screen.getByText('Giữ phần 2'))
  fireEvent.click(screen.getByText('Cắt theo vùng'))
  expect(apply).toHaveBeenCalledWith([
    { ...item, geometry: left, shape: 'POLYGON' },
  ])
})
it('previews before splitting, with two new IDs and one source', async () => {
  const apply = editor()
  vi.spyOn(api, 'inspect').mockResolvedValue({
    zones: [],
    pairs: [],
    split: [left, right],
  })
  fireEvent.click(screen.getByText('Tách đối tượng'))
  fireEvent.click(screen.getByText('Xem trước'))
  const accept = await screen.findByText('Tách thành 2')
  expect(apply).not.toHaveBeenCalled()
  fireEvent.click(accept)
  const children = apply.mock.calls[0][0] as Item[]
  expect(new Set(children.map((i) => i.id)).size).toBe(2)
  expect(children.every((i) => i.splitFrom === 'a' && i.id !== 'a')).toBe(true)
})
it('supports cancel before saving and distinguishes area decisions', () => {
  const apply = editor()
  fireEvent.click(screen.getByText('Sửa hình'))
  fireEvent.click(screen.getByText('Hủy'))
  expect(apply).not.toHaveBeenCalled()
  expect(
    new Set(
      (['ALMOST', 'INSIDE', 'PARTIAL', 'MINOR', 'OUTSIDE'] as const).map(
        (status) => zoneText({ ...zone, status }, tr),
      ),
    ).size,
  ).toBe(5)
})
it('collects a reason against the exact server signature', () => {
  const reason = vi.fn()
  const report: Report = {
    zones: [],
    split: [],
    pairs: [
      {
        a: 'a',
        b: 'b',
        relation: 'OVERLAPS',
        decision: 'CONFIRM',
        iou: 0.55,
        onA: 0.6,
        onB: 0.7,
        signature: 'sig',
        overlap: left,
      },
    ],
  }
  render(
    <Relations
      item={item}
      body={{ ...body, objects: [item, { ...item, id: 'b', name: 'B' }] }}
      report={report}
      tr={tr}
      reason={reason}
      patch={vi.fn()}
    />,
  )
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: 'Different floors' },
  })
  expect(reason).toHaveBeenCalledWith('sig', 'Different floors')
})
