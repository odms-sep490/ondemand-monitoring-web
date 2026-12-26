import { authSession } from '../../auth/api/authApi'
import { useEffect } from 'react'
import { subscribeNotificationRefresh } from '../../notifications/notificationRealtime'
import { financeApi } from '../api'
import type { Payment } from '../types'

export function usePendingPayment(
  reference: string | null,
  payment: Payment | null,
  update: (value: Payment) => void,
) {
  const invoiceId =
    payment?.status === 'PENDING' || payment?.status === 'PROCESSING'
      ? payment.invoiceId
      : null

  useEffect(() => {
    if (!reference || !invoiceId) return
    const controller = new AbortController()
    const epoch = authSession.getEpoch()
    let busy = false
    let dirty = false
    async function read() {
      if (!reference || controller.signal.aborted || epoch !== authSession.getEpoch()) return
      if (busy) {
        dirty = true
        return
      }
      busy = true
      try {
        const current = await financeApi.getPaymentByReference(reference, controller.signal)
        if (controller.signal.aborted || epoch !== authSession.getEpoch() ||
          current.invoiceId !== invoiceId || current.transactionReference !== reference) return
        if (current.status !== 'PENDING' && current.status !== 'PROCESSING') controller.abort()
        update(current)
      } catch {
        // Keep the last confirmed result and the existing manual check.
      } finally {
        busy = false
        if (dirty) {
          dirty = false
          void read()
        }
      }
    }
    const unsubscribe = subscribeNotificationRefresh(read, { invoiceId })
    return () => {
      unsubscribe()
      controller.abort()
    }
  }, [invoiceId, reference, update])
}
