import { afterEach, describe, expect, it } from 'vitest'

import {
  resetHttpTransport,
  setHttpTransport,
} from '../../../shared/api/httpClient'
import { resetMockDb } from '../../../mocks/db'
import { mockFetch } from '../../../mocks'
import { managerApi } from './dashboardApi'

// Exercises `managerApi.getDashboard()` through the real mock transport
// (mockFetch + the registered `managerDashboard` handler), not a stubbed
// response — this is the "API fn in mock mode" test AGENT-RULES.md asks for.
describe('managerApi.getDashboard (mock mode)', () => {
  afterEach(() => {
    resetHttpTransport()
    resetMockDb()
  })

  it('resolves the dashboard payload served by the mock handler', async () => {
    setHttpTransport(mockFetch)

    const data = await managerApi.getDashboard()

    expect(data.actionItems).toHaveLength(6)
  })

  it('sends the selected period preset to the aggregate endpoint', async () => {
    let requestedUrl = ''
    setHttpTransport(async (input) => {
      requestedUrl = String(input)
      return new Response(
        JSON.stringify({ success: true, data: { summary: {} } }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      )
    })

    await managerApi.getDashboard('90D')

    expect(requestedUrl).toContain('/api/manager/dashboard?range=90D')
  })

  it('requests custom dates from the backend instead of filtering cached buckets', async () => {
    let requestedUrl = ''
    setHttpTransport(async (input) => {
      requestedUrl = String(input)
      return new Response(
        JSON.stringify({ success: true, data: { missionTrend: [] } }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      )
    })
    await managerApi.getDashboard('CUSTOM', undefined, {
      from: '2026-11-01',
      to: '2026-11-10',
    })
    const url = new URL(requestedUrl, 'http://localhost')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      range: 'CUSTOM',
      from: '2026-11-01',
      to: '2026-11-10',
    })
  })
})
