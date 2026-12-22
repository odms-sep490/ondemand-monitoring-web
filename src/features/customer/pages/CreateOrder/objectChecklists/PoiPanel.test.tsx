import { it, afterEach, expect, vi } from 'vitest'
import {
  render,
  fireEvent,
  screen,
  cleanup,
  waitFor,
} from '@testing-library/react'
import {
  PoiPanel,
  readPois,
  splitPoi,
  type PoiBody,
  type Poi,
} from './PoiPanel'
import fixture from '../objectServices/draft-v2.fixture.json'

afterEach(cleanup)
function body(): PoiBody {
  const base = fixture as unknown as PoiBody
  const app = base.serviceApplications[0]
  return {
    ...base,
    preview: { tasks: [], uncovered: [], advice: [] },
    serviceNames: { [app.serviceId!]: { vi: 'Khảo sát', en: 'Survey' } },
    serviceApplications: [
      {
        ...app,
        focusPoints: [
          {
            id: 'poi',
            longitude: 106,
            latitude: 10,
            position: 0,
            description: 'A',
          },
        ],
      },
    ],
  }
}
it('preserves the original V2 ID once and respects explicit removal', () => {
  const b = body()
  const pois = readPois(b)
  expect(pois).toHaveLength(1)
  expect(pois[0]).toMatchObject({ id: 'poi', vertices: [[106, 10]] })
  expect(readPois({ ...b, pois })).toEqual(pois)
  expect(readPois({ ...b, pois: [] })).toEqual([])
})
it('detaches one link without editing the shared coordinates', () => {
  const p = readPois(body())[0]
  const other = { ...p.links[0], applicationId: 'B' }
  const shared = { ...p, links: [...p.links, other] }
  const copy: Poi = {
    ...p,
    id: 'new',
    links: [other],
    vertices: [[106.1, 10]],
    floor: '2',
  }
  const result = splitPoi([shared], p.id, 'B', copy)
  expect(result).toEqual([p, copy])
  expect(shared.links).toHaveLength(2)
})
it('saves a floor without inventing coordinates', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  render(
    <PoiPanel body={body()} disabled={false} tr={(vi) => vi} save={save} />,
  )
  fireEvent.click(screen.getByText('Thêm vị trí'))
  fireEvent.change(await screen.findByLabelText('Loại vị trí'), {
    target: { value: 'RELATIVE' },
  })
  const submit = screen.getByText('Lưu vị trí').closest('button')
  expect(submit).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Tầng'), { target: { value: '3' } })
  fireEvent.click(submit!)
  await waitFor(() => expect(save).toHaveBeenCalledOnce())
  expect(save.mock.calls[0][0][1]).toMatchObject({
    kind: 'RELATIVE',
    floor: '3',
    vertices: [],
  })
})
it('keeps the other checklist of the same service when splitting a target', () => {
  const p = readPois(body())[0]
  const first = { ...p.links[0], code: 'GEN01' }
  const second = { ...first, code: 'GEN02' }
  const copy = { ...p, id: 'own', links: [second], floor: '4' }
  const result = splitPoi(
    [{ ...p, links: [first, second] }],
    p.id,
    second.applicationId,
    copy,
    second.code,
  )
  expect(result[0].links).toEqual([first])
  expect(result[1]).toEqual(copy)
})
