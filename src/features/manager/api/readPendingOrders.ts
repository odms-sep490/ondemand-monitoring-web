import { authSession } from '../../auth/api/authApi'
import { ordersApi } from './ordersApi'

// Navigation and the queue page mount together. Share only the outstanding
// read, leaving each useApiQuery responsible for ignoring outdated responses.
const reads = new Map<string, ReturnType<typeof ordersApi.getQueue>>()
export function readPendingOrders() {
  const key = JSON.stringify([authSession.getEpoch(), authSession.getUser()?.id])
  const running = reads.get(key)
  if (running) return running
  const request = ordersApi.getQueue().finally(() => reads.delete(key))
  reads.set(key, request)
  return request
}
