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
  /** Item id per server `itemIndex - 1`. */
  itemIds: string[]
  error: unknown
  retry: () => void
}

/** Catalog of observation types and the admin-managed pricing parameters. */
export function useItemPricingCatalog() {
  return useApiQuery((signal) => itemPricingApi.catalog(signal), [])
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
  const [state, setState] = useState<Omit<ItemQuoteState, 'retry'>>({
    status: 'idle',
    breakdown: null,
    itemIds: [],
    error: undefined,
  })

  useEffect(() => {
    const current = planRef.current
    if (!current) {
      setState({ status: 'idle', breakdown: null, itemIds: [], error: undefined })
      return
    }
    const controller = new AbortController()
    setState((previous) => ({ ...previous, status: 'loading', error: undefined }))
    const timer = window.setTimeout(() => {
      itemPricingApi
        .preview(current.request, controller.signal)
        .then((response) => {
          if (controller.signal.aborted) return
          setState({
            status: 'ready',
            breakdown: response.breakdown,
            itemIds: current.itemIds,
            error: undefined,
          })
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return
          if (error instanceof DOMException && error.name === 'AbortError') return
          setState((previous) => ({ ...previous, status: 'error', error }))
        })
    }, QUOTE_DEBOUNCE_MS)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [requestKey, retryToken])

  return { ...state, retry: () => setRetryToken((token) => token + 1) }
}
