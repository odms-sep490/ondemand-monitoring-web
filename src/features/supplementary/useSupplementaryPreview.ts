import { useEffect, useRef, useState } from 'react'

import { QUOTE_DEBOUNCE_MS } from '../customer/lib/createOrder/itemPricing'
import type { SupplementaryPreview, SupplementaryPreviewRequest } from './types'

export type PreviewState = {
  status: 'idle' | 'loading' | 'ready' | 'error'
  /** May answer an older request unless `status` is `ready`. */
  data: SupplementaryPreview | null
  error: unknown
  retry: () => void
}

/** Debounced price preview; superseded requests are aborted and never reported as current. */
export function useSupplementaryPreview(
  body: SupplementaryPreviewRequest | null,
  fetcher: (body: SupplementaryPreviewRequest, signal: AbortSignal) => Promise<SupplementaryPreview>,
): PreviewState {
  const key = body ? JSON.stringify(body) : ''
  const latest = useRef({ body, fetcher })
  latest.current = { body, fetcher }
  const [retryToken, setRetryToken] = useState(0)
  const [state, setState] = useState<Omit<PreviewState, 'retry'> & { forKey: string }>({
    status: 'idle',
    data: null,
    error: undefined,
    forKey: '',
  })

  useEffect(() => {
    const current = latest.current.body
    if (!current) {
      setState({ status: 'idle', data: null, error: undefined, forKey: '' })
      return
    }
    const controller = new AbortController()
    setState((previous) => ({ ...previous, status: 'loading', error: undefined, forKey: key }))
    const timer = window.setTimeout(() => {
      latest.current
        .fetcher(current, controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) setState({ status: 'ready', data, error: undefined, forKey: key })
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) setState((previous) => ({ ...previous, status: 'error', error, forKey: key }))
        })
    }, QUOTE_DEBOUNCE_MS)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [key, retryToken])

  const retry = () => setRetryToken((token) => token + 1)
  if (!body) return { status: 'idle', data: null, error: undefined, retry }
  return {
    status: state.forKey === key ? state.status : 'loading',
    data: state.data,
    error: state.error,
    retry,
  }
}
