import { useEffect, useState } from 'react'

import { financeApi } from './api'

let request: Promise<boolean> | null = null

/** Asked once per page load; a failed request hides the buttons and is retried on the next mount. */
function loadTestPayments() {
  request ??= financeApi
    .getPaymentCapabilities()
    .then((capabilities) => capabilities?.testPaymentsEnabled === true)
    .catch(() => {
      request = null
      return false
    })
  return request
}

export function resetTestPaymentsCache() {
  request = null
}

export function useTestPaymentsEnabled() {
  const [enabled, setEnabled] = useState(false)
  useEffect(() => {
    let mounted = true
    void loadTestPayments().then((value) => {
      if (mounted) setEnabled(value)
    })
    return () => {
      mounted = false
    }
  }, [])
  return enabled
}
