import { useEffect, useMemo, useRef, useState } from 'react'

import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import {
  itemPricingApi,
  type ItemPricingBreakdown,
} from '../../../api/itemPricingApi'
import {
  buildPreviewPlan,
  QUOTE_DEBOUNCE_MS,
} from '../../../lib/createOrder/itemPricing'
import type {
  CoverageAreaGeometry,
  MonitoringItemDraft,
} from '../../../lib/createOrder/types'

export type ItemQuoteState = {
  status: 'idle' | 'loading' | 'ready' | 'error'
  breakdown: ItemPricingBreakdown | null
  /** Hectares the server priced (measured from the polygon it received), or null until a quotation arrives. */
  areaHa: number | null
  /** Item id per server `itemIndex - 1`. */
  itemIds: string[]
  /** Server-measured footprint area (m²) per item id; informational, never priced. */
  footprintAreaM2ById: Record<string, number | null>
  error: unknown
  retry: () => void
}

/** Catalog of observation types and the admin-managed pricing parameters. */
export function useItemPricingCatalog() {
  const query = useApiQuery((signal) => itemPricingApi.catalog(signal), [])
  const notConfigured = query.data?.configured === false
  // Without a price list there is nothing to read from the catalog.
  return { ...query, data: notConfigured ? undefined : query.data, notConfigured }
}

/**
 * Live quotation: re-prices through POST /api/item-pricing/preview ~300 ms after the area or any item changes.
 * Only complete items are priced; the server is the single source of every amount.
 */
export function useItemQuote(
  area: CoverageAreaGeometry | null | undefined,
  items: MonitoringItemDraft[],
): ItemQuoteState {
  const plan = useMemo(() => buildPreviewPlan(area, items), [area, items])
  const requestKey = plan ? JSON.stringify(plan.request) : ''
  const planRef = useRef(plan)
  planRef.current = plan
  const [retryToken, setRetryToken] = useState(0)
  const [state, setState] = useState<Omit<ItemQuoteState, 'retry'> & { forKey: string }>({
    status: 'idle',
    breakdown: null,
    areaHa: null,
    itemIds: [],
    footprintAreaM2ById: {},
    error: undefined,
    forKey: '',
  })

  useEffect(() => {
    const current = planRef.current
    if (!current) {
      setState({
        status: 'idle',
        breakdown: null,
        areaHa: null,
        itemIds: [],
        footprintAreaM2ById: {},
        error: undefined,
        forKey: '',
      })
      return
    }
    const controller = new AbortController()
    setState((previous) => ({ ...previous, status: 'loading', error: undefined, forKey: requestKey }))
    const timer = window.setTimeout(() => {
      itemPricingApi
        .preview(current.request, controller.signal)
        .then((response) => {
          if (controller.signal.aborted) return
          setState({
            status: 'ready',
            breakdown: response.breakdown,
            areaHa: response.areaHa ?? response.breakdown.areaHa ?? null,
            itemIds: current.itemIds,
            footprintAreaM2ById: Object.fromEntries(
              (response.itemFootprints ?? []).flatMap((entry): Array<[string, number | null]> => {
                const id = current.itemIds[entry.itemIndex - 1]
                return id ? [[id, entry.footprintAreaM2 ?? null]] : []
              }),
            ),
            error: undefined,
            forKey: requestKey,
          })
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return
          if (error instanceof DOMException && error.name === 'AbortError') return
          setState((previous) => ({ ...previous, status: 'error', error, forKey: requestKey }))
        })
    }, QUOTE_DEBOUNCE_MS)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [requestKey, retryToken])

  const retry = () => setRetryToken((token) => token + 1)
  if (!plan) {
    return { status: 'idle', breakdown: null, areaHa: null, itemIds: [], footprintAreaM2ById: {}, error: undefined, retry }
  }
  // A result only counts as current for the request it answered; between an edit and the next effect run the
  // previous breakdown stays visible as "stale" but is never reported as ready.
  const { forKey, ...rest } = state
  const status = forKey === requestKey ? state.status : 'loading'
  return { ...rest, status, retry }
}
