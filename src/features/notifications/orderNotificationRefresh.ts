import type { AppNotification } from './types'

/** An empty event asks mounted views to reconcile after reconnecting. */
export function shouldRefreshOrder(notification: AppNotification | undefined, orderId: string) {
  return !notification || (notification.entityId === orderId && notification.type.startsWith('ORDER_'))
}

