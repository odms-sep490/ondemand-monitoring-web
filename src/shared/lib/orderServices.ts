import type { OrderServiceSummary } from '../../features/customer/pages/CreateOrder/objectServices/contract'

export type OrderServices = {
  workflow?: import('./orderWorkflow').OrderWorkflow | null
  managerReview?: {
    outside: boolean
    advice: boolean
    changed: boolean
    actionRequired: boolean
    resolved: boolean
  }
  serviceModel?: OrderServiceSummary['serviceModel']
  serviceSummary?: OrderServiceSummary | null
}

export function matchesReview(order: OrderServices, filter: string) {
  if (!filter) return true
  if (filter === 'custom')
    return (order.serviceSummary?.customRequestCount ?? 0) > 0
  if (filter === 'open')
    return (order.serviceSummary?.managerReviewCount ?? 0) > 0
  return (
    order.managerReview?.[
      filter as keyof NonNullable<OrderServices['managerReview']>
    ] === true
  )
}

export function objectServices(order: OrderServices) {
  return (
    order.serviceModel === 'OBJECT_SERVICES' ||
    order.serviceSummary?.serviceModel === 'OBJECT_SERVICES'
  )
}

export function serviceNames(
  order: OrderServices & { serviceName?: string | null },
) {
  if (objectServices(order) && order.serviceSummary?.serviceNames?.length)
    return order.serviceSummary.serviceNames
  return order.serviceName ? [order.serviceName] : []
}

export function orderServices<
  T extends OrderServices & { serviceName?: string | null },
>(order: T): T {
  if (!objectServices(order)) return order
  return {
    ...order,
    serviceModel: 'OBJECT_SERVICES',
    serviceName: serviceNames(order).join(', '),
  }
}
