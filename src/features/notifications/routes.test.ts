import { describe, expect, it } from 'vitest'

import { parseCustomerRoute } from '../customer/routes'
import { parseManagerRoute } from '../manager/routes'
import { parseOperatorRoute } from '../drone-operator/routes'
import { notificationHref, notificationsHref } from './routes'
import type { AppNotification } from './types'

const orderNotification: AppNotification = {
  id: 'order:order-1:created',
  type: 'ORDER_CREATED',
  entityId: 'order-1',
  reference: 'ORD-1',
  createdAt: '2026-11-12T10:00:00Z',
}

const missionNotification: AppNotification = {
  id: 'mission:mission-1:completed',
  type: 'MISSION_COMPLETED',
  entityId: 'mission-1',
  relatedEntityId: 'order-1',
  reference: 'MS-1',
  createdAt: '2026-11-12T10:00:00Z',
}

describe('notification routes', () => {
  it.each(['ORDER_CONTRACT_ISSUED', 'ORDER_CONTRACT_SUBMITTED', 'ORDER_CONTRACT_CHANGES_REQUESTED', 'ORDER_CONTRACT_CONFIRMED'] as const)(
    'opens the contract tab for %s', (type) => {
      const href = notificationHref({ ...orderNotification, type }, 'CUSTOMER')!
      expect(href).toBe('#portal/customer/orders/order-1?tab=contract')
      expect(parseCustomerRoute(href)).toEqual({ screen: 'orderDetail', orderId: 'order-1' })
    },
  )
  it.each(['MISSION_STAFF_REPLACEMENT_REQUIRED', 'MISSION_DRONE_REPLACEMENT_REQUIRED'] as const)(
    'opens the saved plan for %s', (type) => {
      const href = notificationHref({ ...missionNotification, type }, 'MANAGER')!
      expect(href).toBe('#portal/manager/missions/mission-1/detail?tab=plan')
      expect(parseManagerRoute(href)).toEqual({ screen: 'missionDetail', missionId: 'mission-1' })
    },
  )
  it('maps order notifications to existing customer and manager order details', () => {
    expect(
      parseCustomerRoute(notificationHref(orderNotification, 'CUSTOMER')!),
    ).toEqual({
      screen: 'orderDetail',
      orderId: 'order-1',
    })
    expect(
      parseManagerRoute(notificationHref(orderNotification, 'MANAGER')!),
    ).toEqual({
      screen: 'orderReview',
      orderId: 'order-1',
    })
  })

  it.each([
    'ORDER_CREATED',
    'ORDER_INFORMATION_SUBMITTED',
    'ORDER_UNDER_REVIEW',
    'ORDER_NEEDS_INFO',
    'ORDER_APPROVED',
    'ORDER_REJECTED',
    'ORDER_IN_PROGRESS',
    'ORDER_COMPLETED',
    'ORDER_CANCELLED',
    'ORDER_DEPOSIT_PAID',
    'ORDER_QUOTE_APPROVED',
    'ORDER_FINAL_PAYMENT_REQUIRED',
  ] as const)(
    'routes %s to the related order for customer and admin',
    (type) => {
      const notification = { ...orderNotification, type }
      expect(
        parseCustomerRoute(notificationHref(notification, 'CUSTOMER')!),
      ).toEqual({ screen: 'orderDetail', orderId: 'order-1' })
      expect(
        parseManagerRoute(notificationHref(notification, 'ADMIN')!),
      ).toEqual({ screen: 'orderReview', orderId: 'order-1' })
    },
  )

  it('does not force ?step=1 when routing ORDER_INFORMATION_SUBMITTED to manager review', () => {
    const href = notificationHref(
      { ...orderNotification, type: 'ORDER_INFORMATION_SUBMITTED' },
      'MANAGER',
    )
    expect(href).toBe('#portal/manager/orders/order-1')
    expect(href).not.toContain('step=1')
  })

  it('maps mission notifications to an implemented route for each role', () => {
    expect(
      parseCustomerRoute(notificationHref(missionNotification, 'CUSTOMER')!),
    ).toEqual({
      screen: 'orderDetail',
      orderId: 'order-1',
    })
    expect(
      parseCustomerRoute(
        notificationHref(
          { ...missionNotification, relatedEntityId: undefined },
          'CUSTOMER',
        )!,
      ),
    ).toEqual({ screen: 'notifications' })
    expect(
      parseManagerRoute(notificationHref(missionNotification, 'MANAGER')!),
    ).toEqual({
      screen: 'missionDetail',
      missionId: 'mission-1',
    })
    expect(
      parseOperatorRoute(notificationHref(missionNotification, 'STAFF')!),
    ).toEqual({
      screen: 'missionDetail',
      missionId: 'mission-1',
    })
  })

  it('uses an implemented notification center for each role', () => {
    expect(parseCustomerRoute(notificationsHref('CUSTOMER')!)).toEqual({
      screen: 'notifications',
    })
    expect(parseManagerRoute(notificationsHref('MANAGER')!)).toEqual({
      screen: 'notifications',
    })
    expect(parseOperatorRoute(notificationsHref('STAFF')!)).toEqual({
      screen: 'notifications',
    })
    expect(parseManagerRoute(notificationsHref('ADMIN')!)).toEqual({
      screen: 'notifications',
    })
  })
})


describe('manager pending mission action links', () => {
  const action = {
    id: 'a', kind: 'CUSTOMER_REVISION' as const, missionId: 'source', sourceMissionId: 'source',
    orderId: 'order', reference: 'MS-1', revisionCaseId: 'case', occurredAt: '2026-11-29T00:00:00Z',
  }
  const notification: AppNotification = { ...missionNotification, type: 'MANAGER_MISSION_ACTION_REQUIRED', action }
  it('opens the exact customer revision and never routes a customer or pilot to manager work', () => {
    expect(notificationHref(notification, 'MANAGER')).toBe('#portal/manager/missions/source/detail?tab=result&revision=case')
    expect(notificationHref(notification, 'CUSTOMER')).toBeUndefined()
    expect(notificationHref(notification, 'STAFF')).toBeUndefined()
  })
  it('opens the correct planner for customer rework and inspector flight requests', () => {
    expect(notificationHref({ ...notification, action: { ...action, kind: 'REWORK_PLANNING' } }, 'MANAGER'))
      .toBe('#portal/manager/orders/order/rework/case')
    expect(notificationHref({ ...notification, action: { ...action, kind: 'INSPECTION_FLIGHT_PLANNING', correctionId: 'corr' } }, 'MANAGER'))
      .toBe('#portal/manager/orders/order/inspection/source/corr')
    expect(notificationHref({ ...notification, action: null }, 'MANAGER')).toBeUndefined()
  })
})
