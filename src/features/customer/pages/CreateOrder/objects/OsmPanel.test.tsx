import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from '@testing-library/react'
import { it, expect, vi, afterEach } from 'vitest'
import {
  setHttpTransport,
  resetHttpTransport,
} from '../../../../../shared/api/httpClient'
import type { Draft, Selection } from './draft'
import OsmPanel from './OsmPanel'
import { rectangleCoverageArea } from '../../../lib/createOrder/coverageGeometry'

const geometry = rectangleCoverageArea([106, 10], [106.002, 10.002])
const draft = {
  id: 'one',
  version: 1,
  body: { objects: [], area: { coverageArea: geometry } },
} as unknown as Draft
const catalog = {
  settings: { objectLimit: 20 },
  types: [],
} as unknown as Selection
const props = {
  tr: (vi: string) => vi,
  catalog,
  draft,
  pending: false,
  choose: vi.fn(),
}
const result = {
  jobId: 'a',
  areaVersion: 'hash',
  state: 'READY',
  total: 1,
  items: [
    {
      key: 'way/45',
      name: 'FPT',
      geometry,
      typeCode: 'BUILDING',
      areaM2: 350,
      portion: 1,
      coverage: 0.1,
      status: 'INSIDE',
    },
  ],
  waitSeconds: 30,
}
const ok = (data: unknown) => Response.json({ success: true, data })
afterEach(() => {
  cleanup()
  resetHttpTransport()
  vi.clearAllMocks()
})
it('keeps manual drafting available when provider fails and distinguishes an empty result', async () => {
  setHttpTransport(async () =>
    ok({ ...result, state: 'ERROR', total: 0, items: [] }),
  )
  const view = render(<OsmPanel {...props} />)
  expect(
    (await screen.findByText(/Chưa tải được dữ liệu/)).textContent,
  ).not.toContain('· 0')
  view.unmount()
  setHttpTransport(async () =>
    ok({ ...result, state: 'EMPTY', total: 0, items: [] }),
  )
  render(<OsmPanel {...props} />)
  await screen.findByText(/Không có gợi ý phù hợp/)
})
it('does not restart a search for draft text changes and submits only a job/key/version', async () => {
  const seen: string[] = []
  setHttpTransport(async (input, init) => {
    const url = new URL(input, 'http://localhost')
    seen.push(url.pathname)
    if (url.pathname.endsWith('/select')) {
      expect(url.searchParams.get('key')).toBe('way/45')
      expect(url.searchParams.get('version')).toBe('2')
      expect(init?.body).toBeFalsy()
      return ok({
        ...draft,
        version: 3,
        body: { ...draft.body, objects: [{ id: 'selected' }] },
      })
    }
    return ok(result)
  })
  const view = render(<OsmPanel {...props} />)
  await screen.findByText(/FPT/)
  view.rerender(<OsmPanel {...props} draft={{ ...draft, version: 2 }} />)
  fireEvent.click(screen.getByText(/FPT/))
  fireEvent.click(screen.getByText('Chọn'))
  await waitFor(() =>
    expect(props.choose).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ version: 3 }),
      'selected',
    ),
  )
  expect(seen).toEqual([
    '/api/order-drafts/one/object-searches',
    '/api/order-drafts/one/object-searches/a/select',
  ])
})
it('stops tracking a pending job without editing the draft', async () => {
  const calls: string[] = []
  setHttpTransport(async (_, init) => {
    calls.push(init?.method ?? 'GET')
    return ok({ ...result, state: 'SEARCHING' })
  })
  render(<OsmPanel {...props} />)
  await new Promise((resolve) => setTimeout(resolve, 40))
  fireEvent.click(screen.getByText('Dừng tìm'))
  await screen.findByText('Đã dừng')
  expect(props.choose).not.toHaveBeenCalled()
  expect(calls).toEqual(['POST', 'DELETE'])
})

it('uses available cached data when retrying after a provider error', async () => {
  const queries: string[] = []
  setHttpTransport(async (input) => {
    queries.push(
      new URL(input, 'http://localhost').searchParams.get('refresh') ?? '',
    )
    return ok(
      queries.length === 1
        ? { ...result, state: 'ERROR', waitSeconds: 0, total: 0, items: [] }
        : result,
    )
  })
  render(<OsmPanel {...props} />)
  await screen.findByText(/Chưa tải được dữ liệu/)
  fireEvent.click(screen.getByText(/Tìm lại/))
  await screen.findByText(/Đã tìm thấy/)
  expect(queries).toEqual(['false', 'false'])
})

it('keeps a large surrounding zone out of campus results even with stale API results', async () => {
  const zone = {
    ...result.items[0],
    key: 'way/99',
    name: 'Khu công nghệ cao',
    status: 'MINOR',
    portion: 0.002,
    coverage: 1,
    areaM2: 9304999,
    geometry: rectangleCoverageArea([105.9, 9.9], [106.1, 10.1]),
  }
  setHttpTransport(async () =>
    ok({ ...result, total: 2, items: [...result.items, zone] }),
  )
  render(<OsmPanel {...props} />)
  await screen.findByText('FPT')
  expect(screen.queryByText(zone.name)).toBeNull()
  expect(screen.queryByRole('checkbox')).toBeNull()
  expect(screen.queryByText(/Trong vùng 100%/)).toBeNull()
  expect(props.choose).not.toHaveBeenCalled()
})

it('suggests using the inside portion for nearly complete objects', async () => {
  setHttpTransport(async () =>
    ok({
      ...result,
      items: [
        {
          ...result.items[0],
          status: 'ALMOST',
          portion: 0.9,
          insideGeometry: geometry,
        },
      ],
    }),
  )
  render(<OsmPanel {...props} />)
  fireEvent.click(await screen.findByText('FPT'))
  expect(screen.getByText(/Trong vùng 90%/)).toBeTruthy()
  fireEvent.click(screen.getByText('Xem phạm vi'))
  expect(screen.getByText(/Một phần nhỏ nằm ngoài/)).toBeTruthy()
  expect(props.choose).not.toHaveBeenCalled()
})

it('previews partial geometry without writing, then requests server clipping only on confirmation', async () => {
  const requests: URL[] = []
  setHttpTransport(async (input) => {
    const url = new URL(input, 'http://localhost')
    if (url.pathname.endsWith('/select')) {
      requests.push(url)
      return ok({ ...draft, body: { ...draft.body, objects: [{ id: 'cut' }] } })
    }
    return ok({
      ...result,
      items: [
        {
          ...result.items[0],
          status: 'PARTIAL',
          portion: 0.5,
          insideGeometry: geometry,
        },
      ],
    })
  })
  render(<OsmPanel {...props} />)
  fireEvent.click(await screen.findByText('FPT'))
  fireEvent.click(screen.getByText('Xem phạm vi'))
  fireEvent.click(screen.getByText(/Quay lại/))
  expect(requests).toHaveLength(0)
  expect(props.choose).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Xem phạm vi'))
  fireEvent.click(screen.getByText('Sử dụng phần trong vùng'))
  await waitFor(() =>
    expect(props.choose).toHaveBeenCalledWith(false, expect.anything(), 'cut'),
  )
  expect(requests).toHaveLength(1)
  expect(requests[0].searchParams.get('clip')).toBe('true')
})
