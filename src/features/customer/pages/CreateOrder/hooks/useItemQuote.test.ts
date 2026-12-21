import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ItemPricingBreakdown } from '../../../api/itemPricingApi'
import type { CoverageAreaGeometry, MonitoringItemDraft } from '../../../lib/createOrder/types'

const preview = vi.hoisted(() => vi.fn())
vi.mock('../../../api/itemPricingApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/itemPricingApi')>()),
  itemPricingApi: { catalog: vi.fn(), preview },
}))

import { useItemQuote } from './useItemQuote'

const area: CoverageAreaGeometry = {
  type: 'Polygon',
  coordinates: [[[106.0, 10.0], [106.01, 10.0], [106.01, 10.01], [106.0, 10.01], [106.0, 10.0]]],
}

function item(patch: Partial<MonitoringItemDraft> = {}): MonitoringItemDraft {
  return {
    id: 'a', name: 'Cột', observationTypeCode: 'TOWER', heightM: 10, pin: [106.005, 10.005], footprint: null,
    monitoringDescription: 'x', referenceImageUrl: '', photoCount: 2, clipSeconds: [], ...patch,
  }
}

const breakdown = (subtotal: number): ItemPricingBreakdown => ({
  configVersion: 1, currency: 'VND', lines: [], orderLevelSubtotal: 0, itemSubtotals: [],
  subtotalBeforeVat: subtotal, vatConfirmed: false,
})

beforeEach(() => preview.mockReset())

describe('useItemQuote freshness', () => {
  it('is ready only for the request it answered, then loading again after an edit, then error without a ready flag', async () => {
    preview.mockResolvedValueOnce({ configVersion: 1, breakdown: breakdown(100) })
    const { result, rerender } = renderHook(({ items }) => useItemQuote(area, items), {
      initialProps: { items: [item()] },
    })
    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(result.current.breakdown?.subtotalBeforeVat).toBe(100)

    preview.mockRejectedValueOnce(new Error('network'))
    rerender({ items: [item({ heightM: 20 })] })
    // Immediately after the edit the old breakdown is kept but can never be reported as ready.
    expect(result.current.status).toBe('loading')
    await waitFor(() => expect(result.current.status).toBe('error'))
    expect(result.current.status).not.toBe('ready')

    preview.mockResolvedValueOnce({ configVersion: 1, breakdown: breakdown(250) })
    act(() => result.current.retry())
    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(result.current.breakdown?.subtotalBeforeVat).toBe(250)
  })

  it('sends areaPolygon, exposes the server areaHa and re-requests when the polygon changes', async () => {
    preview.mockResolvedValue({ configVersion: 1, areaHa: 1.2345, breakdown: breakdown(100) })
    const { result, rerender } = renderHook(({ a }) => useItemQuote(a, [item()]), {
      initialProps: { a: area },
    })
    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(preview).toHaveBeenCalledTimes(1)
    expect(preview.mock.calls[0][0].areaPolygon).toEqual(area)
    expect(preview.mock.calls[0][0].areaHa).toBeUndefined()
    expect(result.current.areaHa).toBe(1.2345)

    const bigger: CoverageAreaGeometry = {
      type: 'Polygon',
      coordinates: [[[106.0, 10.0], [106.02, 10.0], [106.02, 10.02], [106.0, 10.02], [106.0, 10.0]]],
    }
    rerender({ a: bigger })
    await waitFor(() => expect(preview).toHaveBeenCalledTimes(2))
    expect(preview.mock.calls[1][0].areaPolygon).toEqual(bigger)
  })

  it('reports idle with no breakdown when nothing can be priced', () => {
    const { result } = renderHook(() => useItemQuote(area, []))
    expect(result.current.status).toBe('idle')
    expect(result.current.breakdown).toBeNull()
  })
})
