import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  resetHttpTransport,
  setHttpTransport,
} from '../../../shared/api/httpClient'
import { itemPricingApi } from './itemPricingApi'

afterEach(resetHttpTransport)

function transport(data: unknown = {}) {
  const fetch = vi.fn().mockImplementation(() =>
    Promise.resolve(
      new Response(JSON.stringify({ success: true, data }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  )
  setHttpTransport(fetch)
  return fetch
}

const call = (fetch: ReturnType<typeof transport>, index = 0) => {
  const [url, init] = fetch.mock.calls[index] as [string, RequestInit]
  return {
    path: new URL(url).pathname,
    method: init.method,
    body: init.body ? JSON.parse(String(init.body)) : undefined,
  }
}

describe('itemPricingApi', () => {
  it('reads the config overview and unwraps the envelope', async () => {
    const overview = { current: null, versions: [] }
    const fetch = transport(overview)
    await expect(itemPricingApi.getConfig()).resolves.toEqual(overview)
    expect(call(fetch)).toMatchObject({
      path: '/api/admin/item-pricing/config',
      method: 'GET',
    })
  })

  it('posts a new config version with the full parameter body', async () => {
    const fetch = transport()
    const body = {
      deployFee: 1,
      areaFreeHa: 2,
      areaStepHa: 3,
      areaStepPrice: 4,
      heightFreeM: 5,
      heightPricePerM: 6,
      heightMaxM: 7,
      photoPrice: 8,
      photoMin: 9,
      clipPrice: 10,
      clipBlockSeconds: 11,
      clipBlockPrice: 12,
      changeNote: 'note',
      lineTemplates: {},
    }
    await itemPricingApi.createConfigVersion(body)
    expect(call(fetch)).toEqual({
      path: '/api/admin/item-pricing/config',
      method: 'POST',
      body,
    })
  })

  it('maps observation type endpoints', async () => {
    const fetch = transport([])
    await itemPricingApi.listObservationTypes()
    await itemPricingApi.createObservationType({
      code: 'ROOF',
      nameVi: 'a',
      nameEn: 'b',
      description: null,
      basePrice: 5,
      sortOrder: null,
    })
    await itemPricingApi.updateObservationType('a/b', {
      nameVi: 'a',
      nameEn: 'b',
      description: 'd',
      basePrice: 6,
      sortOrder: 2,
    })
    await itemPricingApi.setObservationTypeActive('t1', true)
    await itemPricingApi.setObservationTypeActive('t1', false)
    expect(call(fetch, 0)).toMatchObject({ path: '/api/admin/item-pricing/observation-types', method: 'GET' })
    expect(call(fetch, 1)).toMatchObject({ path: '/api/admin/item-pricing/observation-types', method: 'POST' })
    expect(call(fetch, 2).method).toBe('PUT')
    expect(call(fetch, 2).path).toBe('/api/admin/item-pricing/observation-types/a%2Fb')
    expect(call(fetch, 2).body).toEqual({
      nameVi: 'a',
      nameEn: 'b',
      description: 'd',
      basePrice: 6,
      sortOrder: 2,
    })
    expect(call(fetch, 3)).toMatchObject({ path: '/api/admin/item-pricing/observation-types/t1/activate', method: 'POST' })
    expect(call(fetch, 4).path).toBe('/api/admin/item-pricing/observation-types/t1/deactivate')
  })

  it('maps difficulty level endpoints', async () => {
    const fetch = transport([])
    await itemPricingApi.listDifficultyLevels()
    await itemPricingApi.createDifficultyLevel({
      code: 'HARD',
      nameVi: 'a',
      nameEn: 'b',
      coefficient: 1.5,
      sortOrder: null,
    })
    await itemPricingApi.updateDifficultyLevel('l1', {
      nameVi: 'a',
      nameEn: 'b',
      coefficient: 2,
      sortOrder: 3,
    })
    await itemPricingApi.setDifficultyLevelActive('l1', true)
    await itemPricingApi.setDifficultyLevelActive('l1', false)
    expect(call(fetch, 0).path).toBe('/api/admin/item-pricing/difficulty-levels')
    expect(call(fetch, 1)).toMatchObject({ method: 'POST', body: { code: 'HARD', coefficient: 1.5 } })
    expect(call(fetch, 2)).toMatchObject({ method: 'PUT', path: '/api/admin/item-pricing/difficulty-levels/l1' })
    expect(call(fetch, 3).path).toBe('/api/admin/item-pricing/difficulty-levels/l1/activate')
    expect(call(fetch, 4).path).toBe('/api/admin/item-pricing/difficulty-levels/l1/deactivate')
  })
})
