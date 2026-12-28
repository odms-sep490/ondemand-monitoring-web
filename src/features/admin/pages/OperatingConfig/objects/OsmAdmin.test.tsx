import { it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import {
  setHttpTransport,
  resetHttpTransport,
} from '../../../../../shared/api/httpClient'
import { OsmAdmin } from './OsmAdmin'
afterEach(() => {
  cleanup()
  resetHttpTransport()
})
it('displays map status without automatically preparing an area', async () => {
  const calls: string[] = []
  setHttpTransport(async (url, init) => {
    calls.push(
      (init?.method ?? 'GET') + ' ' + new URL(url, 'http://localhost').pathname,
    )
    return Response.json({
      success: true,
      data: {
        enabled: false,
        regions: [],
        requests: 3,
        errors: 1,
        lastMillis: 250,
        cells: 2,
        objects: 34,
        bytes: 1048576,
        partial: 1,
      },
    })
  })
  render(<OsmAdmin t={(vi) => vi} />)
  await screen.findByText(/1.00 MB/)
  expect(screen.getByText('Chuẩn bị').closest('button')?.disabled).toBe(true)
  expect(calls).toEqual(['GET /api/admin/monitoring-objects/map'])
})
