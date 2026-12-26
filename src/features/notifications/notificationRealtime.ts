import { Client, type IMessage } from '@stomp/stompjs'

import { beginSocketBatch } from './useSocketRead'
import { env } from '../../config/env'
import { authSession, getReadyAccessToken } from '../auth/api/authApi'
import type { AppNotification } from './types'

const planningKinds = new Set([
  'MISSION_CREATED',
  'SCHEDULE_CHANGED',
  'ASSIGNMENT_CHANGED',
  'DEVICE_CHANGED',
  'PLANNING_CHANGED',
  'REMOVED',
])
type ScheduleWindow = { start: string | null; end: string | null }
type Planning = {
  kinds: string[]
  orderId?: string | null
  before?: ScheduleWindow | null
  after?: ScheduleWindow | null
}
export type MissionWorkspaceEvent = {
  planning?: Planning | null
  eventId: string
  missionId: string
  components: (
    'checklist' | 'result' | 'permissions' | 'media' | 'corrections'
  )[]
  occurredAt: string
}

export type ImageQualityEvent = {
  eventId: string
  checkId: string
  mediaId: string
  occurredAt: string
}
const qualityListeners = new Set<(event?: ImageQualityEvent) => void>()
const qualityEventIds = new Set<string>()
const QUALITY_DESTINATION = '/user/queue/image-quality-events'
function publishQuality(event?: ImageQualityEvent) {
  qualityListeners.forEach((listener) => {
    try {
      listener(event)
    } catch {
      /* One view cannot interrupt other consumers. */
    }
  })
}
export function subscribeImageQualityEvents(
  listener: (event?: ImageQualityEvent) => void,
) {
  qualityListeners.add(listener)
  startListening()
  return () => {
    qualityListeners.delete(listener)
    stopListeningIfUnused()
  }
}

const missionListeners = new Set<(event?: MissionWorkspaceEvent) => void>()
const missionEventIds = new Set<string>()
const MISSION_EVENT_LIMIT = 100
const MISSION_DESTINATION = '/user/queue/mission-events'
const MISSION_COMPONENTS = new Set([
  'checklist',
  'result',
  'permissions',
  'media',
  'corrections',
])

const REFRESH_DESTINATION = '/topic/notifications/refresh'
const WORK_DESTINATION = '/user/queue/work-events'
const CUSTOMER_ORDER_DESTINATION = '/user/queue/order-events'
const listeners = new Set<(pending: Batch) => void>()
const customerOrderEvents = new Map<string, AppNotification>()

let client: Client | undefined
let connectedToken: string | undefined
let unsubscribeAuth: (() => void) | undefined
let eventOwnerId: string | undefined
let eventOwnerEpoch: string | undefined

function socketUrl() {
  const url = new URL('/ws', env.apiBaseUrl)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.toString()
}

function stopClient() {
  const previous = client
  client = undefined
  connectedToken = undefined
  if (previous?.active) void previous.deactivate()
}

// Batch invalidations, not business actions. A legacy broadcast must still
// reach views whose order is not represented in the targeted frames.
const orderSignals = new Set([
  'ORDER_SUBMITTED',
  'ORDER_UPDATED',
  'INFORMATION_SUBMITTED',
  'ORDER_STATUS_CHANGED',
  'INFORMATION_REQUESTED',
  'QUOTE_ACCEPTED',
  'QUOTE_PUBLISHED',
  'PAYMENT_CHANGED',
  'REFUND_CHANGED',
])
const signalIds = new Set<string>()
type Batch = {
  planning: Map<string, Planning>
  orders: Set<string>
  accepted: Set<string>
  invoices: Set<string>
  payments: Set<string>
  refunds: Set<string>
  events: Map<string, AppNotification>
  broad: boolean
  resync: boolean
}
function emptyBatch(): Batch {
  return {
    planning: new Map(),
    orders: new Set(),
    accepted: new Set(),
    invoices: new Set(),
    payments: new Set(),
    refunds: new Set(),
    events: new Map(),
    broad: false,
    resync: false,
  }
}
let batch = emptyBatch()
let timer: ReturnType<typeof setTimeout> | undefined
let hasConnected = false

function resetBatch() {
  clearTimeout(timer)
  timer = undefined
  batch = emptyBatch()
}
function flush() {
  timer = undefined
  if (document.hidden) return
  beginSocketBatch()
  const pending = batch
  batch = emptyBatch()
  listeners.forEach((listener) => {
    try {
      listener(pending)
    } catch {
      /* isolate consumers */
    }
  })
}
function receiveOrderSignal(body: string) {
  try {
    const signal = JSON.parse(body)
    if (!signal || !orderSignals.has(signal.eventType)) return false
    if (
      signal.schemaVersion !== 1 ||
      !validId(signal.eventId) ||
      !validId(signal.orderId) ||
      (signal.eventType === 'PAYMENT_CHANGED' && !validId(signal.invoiceId)) ||
      !validId(signal.occurredAt) ||
      !Number.isFinite(Date.parse(signal.occurredAt)) ||
      signalIds.has(signal.eventId)
    )
      return true
    signalIds.add(signal.eventId)
    if (signalIds.size > 100) signalIds.delete(signalIds.values().next().value!)
    if (listeners.size) {
      if (batch.orders.size >= 100 || batch.invoices.size >= 100)
        batch.resync = true
      else {
        batch.orders.add(signal.orderId)
        if (signal.eventType === 'PAYMENT_CHANGED') {
          batch.invoices.add(signal.invoiceId)
          batch.payments.add(signal.orderId)
        }
        if (signal.eventType === 'REFUND_CHANGED')
          batch.refunds.add(signal.orderId)
        if (signal.eventType === 'QUOTE_ACCEPTED')
          batch.accepted.add(signal.orderId)
      }
      scheduleFlush()
    }
    return true
  } catch {
    return true
  }
}
function scheduleFlush() {
  if (!timer && !document.hidden) timer = setTimeout(flush, 300)
}
function publish(notification?: AppNotification, resync = false) {
  if (!listeners.size) return
  if (notification) {
    batch.events.set(notification.id, notification)
    if (batch.events.size > 50) {
      batch.events.delete(batch.events.keys().next().value!)
      batch.resync = true
      batch.broad = true
    }
  } else batch.broad = true
  batch.resync ||= resync
  scheduleFlush()
}
function resume() {
  if (!document.hidden && connectedToken) publish(undefined, true)
}

const orderTypes = {
  QUOTE_APPROVED: 'ORDER_QUOTE_APPROVED',
  ORDER_APPROVED: 'ORDER_APPROVED',
  FINAL_PAYMENT_REQUIRED: 'ORDER_FINAL_PAYMENT_REQUIRED',
  DEPOSIT_REFUND_STATUS_CHANGED: 'ORDER_DEPOSIT_REFUND_CHANGED',
} as const
const validId = (value: unknown): value is string =>
  typeof value === 'string' && !!value.trim()

export function parseCustomerOrderNotification(
  body: string,
): AppNotification | undefined {
  try {
    const event = JSON.parse(body) as Record<string, unknown>
    if (
      !event ||
      !validId(event.orderId) ||
      !validId(event.occurredAt) ||
      !Number.isFinite(Date.parse(event.occurredAt)) ||
      !validId(event.eventType) ||
      !Object.hasOwn(orderTypes, event.eventType) ||
      (event.schemaVersion !== undefined && event.schemaVersion !== 1)
    )
      return
    const type = orderTypes[event.eventType as keyof typeof orderTypes]
    if (
      [event.eventId, event.quoteId, event.invoiceId, event.refundId].some(
        (v) => v != null && !validId(v),
      )
    )
      return
    const { eventId, quoteId, invoiceId, refundId } =
      event as Partial<AppNotification>
    if (
      event.schemaVersion === 1 &&
      (!eventId || (type === 'ORDER_QUOTE_APPROVED' && !quoteId))
    )
      return
    if (
      type === 'ORDER_DEPOSIT_REFUND_CHANGED' &&
      (!refundId ||
        !validId(event.status) ||
        ![
          'REQUESTED',
          'PROCESSING',
          'COMPLETED',
          'REJECTED',
          'CANCELLED',
        ].includes(event.status))
    )
      return
    return {
      id:
        'order:' +
        event.orderId +
        ':' +
        type +
        ':' +
        event.occurredAt +
        (refundId ? ':' + refundId : ''),
      type,
      entityId: event.orderId,
      reference: event.orderId,
      createdAt: event.occurredAt,
      ...(eventId && { eventId }),
      ...(quoteId && { quoteId }),
      ...(invoiceId && { invoiceId }),
      ...(refundId && { refundId }),
    }
  } catch {
    return
  }
}

function publishMissionEvent(event?: MissionWorkspaceEvent) {
  missionListeners.forEach((listener) => {
    try {
      listener(event)
    } catch {
      // A stale view must not prevent other mounted views from refreshing.
    }
  })
}

function parseMissionWorkspaceEvent(
  body: string,
): MissionWorkspaceEvent | undefined {
  try {
    const event = JSON.parse(body) as MissionWorkspaceEvent | null
    if (
      !event ||
      typeof event.eventId !== 'string' ||
      !event.eventId.trim() ||
      typeof event.missionId !== 'string' ||
      !event.missionId.trim() ||
      typeof event.occurredAt !== 'string' ||
      !event.occurredAt.trim() ||
      !Number.isFinite(Date.parse(event.occurredAt)) ||
      !Array.isArray(event.components) ||
      !event.components.length ||
      !event.components.every((component) => MISSION_COMPONENTS.has(component))
    )
      return
    return event
  } catch {
    return
  }
}

function startListening() {
  if (!unsubscribeAuth) {
    unsubscribeAuth = authSession.subscribe(syncClient)
    document.addEventListener('visibilitychange', resume)
  }
  syncClient()
}

function stopListeningIfUnused() {
  if (listeners.size || missionListeners.size || qualityListeners.size) return
  document.removeEventListener('visibilitychange', resume)
  resetBatch()
  hasConnected = false
  unsubscribeAuth?.()
  unsubscribeAuth = undefined
  stopClient()
}

export function subscribeMissionWorkspaceEvents(
  listener: (event?: MissionWorkspaceEvent) => void,
) {
  missionListeners.add(listener)
  startListening()
  return () => {
    missionListeners.delete(listener)
    stopListeningIfUnused()
  }
}

function syncClient() {
  const token = authSession.getAccessToken()
  const userId = authSession.getUser()?.id
  const epoch = authSession.getEpoch()
  const ownerChanged = eventOwnerId !== userId || eventOwnerEpoch !== epoch
  if (ownerChanged || !token) {
    resetBatch()
    hasConnected = false
    missionEventIds.clear()
    qualityEventIds.clear()
    signalIds.clear()
    customerOrderEvents.clear()
    eventOwnerId = userId
    eventOwnerEpoch = epoch
  }
  // The backend STOMP handshake validates Cognito JWTs. Do not attempt a
  // websocket connection with mock or stale non-JWT credentials.
  if (
    !token ||
    token.split('.').length !== 3 ||
    typeof WebSocket === 'undefined'
  ) {
    stopClient()
    return
  }
  if (client?.active && connectedToken === token && !ownerChanged) return

  stopClient()
  connectedToken = token
  const next = new Client({
    brokerURL: socketUrl(),
    connectHeaders: { Authorization: `Bearer ${token}` },
    reconnectDelay: 5_000,
    beforeConnect: async () => {
      try {
        const readyToken = await getReadyAccessToken()
        // A refresh notifies syncClient and replaces this client. Never let
        // the old instance reconnect with the token captured at construction.
        if (!isCurrent() || !readyToken) {
          void next.deactivate()
          return
        }
        next.connectHeaders = { Authorization: `Bearer ${readyToken}` }
      } catch {
        void next.deactivate()
      }
    },
    heartbeatIncoming: 10_000,
    heartbeatOutgoing: 10_000,
    onConnect: () => {
      if (!isCurrent()) return
      if (hasConnected) publish(undefined, true)
      hasConnected = true
      next.subscribe(REFRESH_DESTINATION, () => {
        if (isCurrent()) publish()
      })
      const receiveOrder = (message: IMessage) => {
        if (!isCurrent()) return
        const notification = parseCustomerOrderNotification(message.body)
        if (!notification) return
        const key = notification.eventId ?? notification.id
        if (customerOrderEvents.has(key)) return
        customerOrderEvents.set(key, notification)
        while (customerOrderEvents.size > 50) {
          const oldestId = customerOrderEvents.keys().next().value
          if (!oldestId) break
          customerOrderEvents.delete(oldestId)
        }
        publish(notification)
      }
      next.subscribe(CUSTOMER_ORDER_DESTINATION, receiveOrder)
      // Enable only after deploying the server allowlist. Mixed sessions retain order-events.
      if (import.meta.env.VITE_REALTIME_WORK_EVENTS === 'true')
        next.subscribe(WORK_DESTINATION, (message) => {
          if (isCurrent() && !receiveOrderSignal(message.body))
            receiveOrder(message)
        })
      next.subscribe(MISSION_DESTINATION, (message) => {
        if (!isCurrent()) return
        const event = parseMissionWorkspaceEvent(message.body)
        if (!event || missionEventIds.has(event.eventId)) return
        missionEventIds.add(event.eventId)
        while (missionEventIds.size > MISSION_EVENT_LIMIT) {
          missionEventIds.delete(missionEventIds.values().next().value!)
        }
        const plan = event.planning
        if (
          import.meta.env.VITE_REALTIME_PLANNING === 'true' &&
          listeners.size &&
          Array.isArray(plan?.kinds) &&
          plan.kinds.length &&
          plan.kinds.every((kind) => planningKinds.has(kind))
        ) {
          if (batch.planning.size >= 100) batch.resync = true
          else batch.planning.set(event.eventId, plan)
          scheduleFlush()
        }
        publishMissionEvent(event)
      })
      next.subscribe(QUALITY_DESTINATION, (message) => {
        if (!isCurrent()) return
        try {
          const event = JSON.parse(message.body) as ImageQualityEvent | null
          if (
            !event ||
            !['eventId', 'checkId', 'mediaId', 'occurredAt'].every(
              (key) =>
                typeof event[key as keyof ImageQualityEvent] === 'string' &&
                event[key as keyof ImageQualityEvent].trim(),
            ) ||
            !Number.isFinite(Date.parse(event.occurredAt)) ||
            qualityEventIds.has(event.eventId)
          )
            return
          qualityEventIds.add(event.eventId)
          while (qualityEventIds.size > MISSION_EVENT_LIMIT)
            qualityEventIds.delete(qualityEventIds.values().next().value!)
          publishQuality(event)
        } catch {
          /* Ignore malformed frames. */
        }
      })
      publishQuality()
      publishMissionEvent()
    },
    onStompError: () => {
      // Notification feeds retain their fallback. Mission workspaces probe versions on reconnect.
    },
  })
  function isCurrent() {
    return (
      client === next &&
      authSession.getAccessToken() === token &&
      authSession.getUser()?.id === userId &&
      authSession.getEpoch() === epoch
    )
  }
  client = next
  void next.activate()
}

export function subscribeNotificationRefresh(
  listener: (notification?: AppNotification, replay?: boolean) => void,
  options: {
    orderId?: string
    quotesOnly?: boolean
    feed?: boolean
    orders?: boolean
    finance?: boolean
    invoiceId?: string
    payments?: boolean
    refunds?: boolean
    includeBroadcast?: boolean
    planning?: boolean
    range?: { start: Date; end: Date }
    onOutsideRange?: () => void
  } = {},
) {
  const receive = ({
    events,
    broad,
    resync,
    orders,
    accepted,
    payments,
    invoices,
    refunds,
    planning,
  }: Batch) => {
    const scoped =
      options.planning && import.meta.env.VITE_REALTIME_PLANNING === 'true'
    const affectsPlanning =
      scoped &&
      [...planning.values()].some((plan) => {
        if (options.orderId && plan.orderId && plan.orderId !== options.orderId)
          return false
        const range = options.range
        if (!range || (!plan.before && !plan.after)) return true
        return [plan.before, plan.after].some((window) => {
          if (!window) return false
          const start = Date.parse(window.start ?? '')
          const end = Date.parse(window.end ?? '')
          return (
            !Number.isFinite(start) ||
            (start < range.end.getTime() &&
              (end > range.start.getTime() || start >= range.start.getTime()))
          )
        })
      })
    if (options.planning && !options.orderId) {
      if (scoped && options.range && planning.size && !affectsPlanning && !resync)
        options.onOutsideRange?.()
      if (resync || affectsPlanning || (!scoped && broad))
        listener(undefined, false)
      return
    }
    if (options.invoiceId) {
      if (invoices.has(options.invoiceId)) listener()
      return
    }
    if (options.refunds && options.orderId) {
      if (resync || refunds.has(options.orderId)) listener()
      return
    }
    if (options.feed) {
      // Preserve every bell item but trigger just one REST reload per batch.
      const items = [...events.values()]
      if (!items.length) listener(undefined, false)
      else
        items.forEach((item, index) => listener(item, index < items.length - 1))
      return
    }
    if (options.orders && !options.quotesOnly) {
      if (
        resync ||
        (broad && options.includeBroadcast) ||
        (options.orderId
          ? orders.has(options.orderId)
          : orders.size || [...events.values()].some((item) => item.quoteId))
      )
        listener(undefined, false)
      return
    }
    // Unscoped consumers are operational lists, not customer order panels.
    if (!options.orderId) {
      if (broad || resync) listener(undefined, false)
      return
    }
    const match = [...events.values()]
      .reverse()
      .find(
        (item) =>
          item.entityId === options.orderId &&
          (!options.quotesOnly || item.type === 'ORDER_QUOTE_APPROVED'),
      )
    if (
      match ||
      resync ||
      affectsPlanning ||
      (broad && !scoped && !options.quotesOnly) ||
      (options.orders && orders.has(options.orderId)) ||
      ((options.payments || options.finance) &&
        payments.has(options.orderId)) ||
      (options.finance && accepted.has(options.orderId))
    )
      listener(match, false)
  }
  listeners.add(receive)
  startListening()
  if (options.feed)
    customerOrderEvents.forEach((notification) => {
      try {
        listener(notification, true)
      } catch {
        /* isolate remaining replay */
      }
    })
  return () => {
    listeners.delete(receive)
    stopListeningIfUnused()
  }
}
