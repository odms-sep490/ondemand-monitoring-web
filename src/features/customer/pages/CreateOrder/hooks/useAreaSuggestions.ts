import { useEffect, useState } from 'react'

import { itemPricingApi, type AreaSuggestionResult } from '../../../api/itemPricingApi'
import type { CoverageAreaGeometry } from '../../../lib/createOrder/types'

export type AreaSuggestionState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; result: AreaSuggestionResult }
  | { kind: 'error' }

/** Named objects inside the drawn area; refetched (debounced) when the area changes. */
export function useAreaSuggestions(area: CoverageAreaGeometry | null, enabled: boolean, delayMs = 700) {
  const [state, setState] = useState<AreaSuggestionState>({ kind: 'idle' })
  const [attempt, setAttempt] = useState(0)
  const key = enabled && area ? JSON.stringify(area.coordinates) : ''

  useEffect(() => {
    if (!key) {
      setState({ kind: 'idle' })
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setState({ kind: 'loading' })
      itemPricingApi
        .areaSuggestions({ type: 'Polygon', coordinates: JSON.parse(key) }, controller.signal)
        .then((result) => setState({ kind: 'ready', result }))
        .catch(() => {
          if (!controller.signal.aborted) setState({ kind: 'error' })
        })
    }, delayMs)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [key, attempt, delayMs])

  return { state, retry: () => setAttempt((n) => n + 1) }
}
