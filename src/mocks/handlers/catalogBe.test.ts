import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { customPreferredTimeOption, suggestedTimeWindows, timeWindowId } from '../../features/customer/lib/createOrder/customPreferredTime'
import { env } from '../../config/env'
import { resetMockDb } from '../db'
import { mockFetch } from '../mockServer'
import '../index'

async function call(method: string, path: string, body?: unknown) {
  const response = await mockFetch(`${env.apiBaseUrl}${path}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { status: response.status, payload: await response.json() }
}

beforeEach(() => resetMockDb())
afterEach(() => resetMockDb())

describe('/api/services (BE shape)', () => {
  it('lists services as a plain array in the envelope', async () => {
    const { status, payload } = await call('GET', '/api/services')
    expect(status).toBe(200)
    expect(payload.success).toBe(true)
    expect(Array.isArray(payload.data)).toBe(true)
    expect(payload.data[0]).toHaveProperty('isActive')
  })

  it('creates, updates and deletes a service', async () => {
    const created = await call('POST', '/api/services', {
      name: 'Mới',
    })
    expect(created.status).toBe(201)
    const id = created.payload.data.id
    const put = await call('PUT', `/api/services/${id}`, {
      name: 'Sửa',
      isActive: false,
    })
    expect(put.payload.data).toMatchObject({ name: 'Sửa', isActive: false })
    expect((await call('DELETE', `/api/services/${id}`)).status).toBe(200)
    expect((await call('GET', `/api/services/${id}`)).status).toBe(404)
  })

  it('rejects a blank name with field errors', async () => {
    const { status, payload } = await call('POST', '/api/services', { name: ' ' })
    expect(status).toBe(400)
    expect(payload.errors.name).toBeTruthy()
  })
})

describe('customer time windows (no preferred-times endpoint)', () => {
  it('lists all four suggested windows', () => {
    expect(suggestedTimeWindows.map((w) => w.code)).toEqual(['MORNING', 'AFTERNOON', 'EVENING', 'NIGHT'])
  })

  it('round-trips the API time range through the picker', () => {
    for (const window of suggestedTimeWindows) {
      expect(timeWindowId(window.startTime, window.endTime)).toBe(window.id)
      expect(customPreferredTimeOption(window.id)).toMatchObject({
        startTime: window.startTime, endTime: window.endTime,
      })
    }
  })

  it('does not synthesize a window if either boundary is missing', () => {
    expect(timeWindowId(null, '11:00')).toBe('')
    expect(timeWindowId('07:00', null)).toBe('')
  })

  it('keeps suggestion codes and picker IDs unique', () => {
    expect(new Set(suggestedTimeWindows.map((w) => w.code)).size).toBe(suggestedTimeWindows.length)
    expect(new Set(suggestedTimeWindows.map((w) => w.id)).size).toBe(suggestedTimeWindows.length)
  })
})
