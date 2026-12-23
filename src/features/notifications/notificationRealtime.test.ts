import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { parseCustomerOrderNotification } from './notificationRealtime'

type FakeClient = {
  active: boolean
  config: {
    beforeConnect: () => Promise<void>
    onConnect: () => void
    connectHeaders: { Authorization: string }
    reconnectDelay: number
  }
  handlers: Map<string, (message: { body: string }) => void>
  activate: ReturnType<typeof vi.fn>
  deactivate: ReturnType<typeof vi.fn>
  subscribe: ReturnType<typeof vi.fn>
}

const state = vi.hoisted(() => ({
  clients: [] as FakeClient[],
  token: 'first.jwt.token' as string | undefined,
  userId: 'user-1' as string | undefined,
  epoch: 'session-1',
  authListeners: new Set<() => void>(),
}))

vi.mock('@stomp/stompjs', () => ({
  Client: class {
    active = false
    handlers = new Map<string, (message: { body: string }) => void>()
    activate = vi.fn(() => {
      this.active = true
    })
    deactivate = vi.fn(() => {
      this.active = false
      return Promise.resolve()
    })
    subscribe = vi.fn(
      (destination: string, handler: (message: { body: string }) => void) => {
        this.handlers.set(destination, handler)
        return { unsubscribe: vi.fn() }
      },
    )
    config: FakeClient['config']
    constructor(config: FakeClient['config']) {
      this.config = config
      state.clients.push(this)
    }
  },
}))

vi.mock('../auth/api/authApi', () => ({
  getReadyAccessToken: async () => state.token,
  authSession: {
    getAccessToken: () => state.token,
    getUser: () => (state.userId ? { id: state.userId } : undefined),
    getEpoch: () => state.epoch,
    subscribe: (listener: () => void) => {
      state.authListeners.add(listener)
      return () => state.authListeners.delete(listener)
    },
  },
}))

vi.mock('../../config/env', () => ({
  env: { apiBaseUrl: 'https://api.example.test' },
}))

describe('customer order websocket events', () => {
  it.each([
    ['QUOTE_APPROVED', 'ORDER_QUOTE_APPROVED'],
    ['FINAL_PAYMENT_REQUIRED', 'ORDER_FINAL_PAYMENT_REQUIRED'],
  ] as const)(
    'maps %s to an actionable order notification',
    (eventType, type) => {
      expect(
        parseCustomerOrderNotification(
          JSON.stringify({
            eventType,
            orderId: 'order-123',
            occurredAt: '2026-11-12T10:00:00Z',
          }),
        ),
      ).toEqual({
        id: `order:order-123:${type}:2026-11-12T10:00:00Z`,
        type,
        entityId: 'order-123',
        reference: 'order-123',
        createdAt: '2026-11-12T10:00:00Z',
      })
    },
  )

  it('ignores unknown or malformed event messages', () => {
    expect(parseCustomerOrderNotification('{bad json')).toBeUndefined()
    expect(
      parseCustomerOrderNotification(
        JSON.stringify({
          eventType: 'ORDER_CANCELLED',
          orderId: 'order-123',
          occurredAt: '2026-11-12T10:00:00Z',
        }),
      ),
    ).toBeUndefined()
  })
})

const MISSION_DESTINATION = '/user/queue/mission-events'
const event = {
  eventId: 'event-1',
  missionId: 'mission-1',
  components: ['checklist', 'result', 'permissions', 'media', 'corrections'],
  occurredAt: '2026-11-27T10:00:00Z',
}

function connect(client = state.clients.at(-1)!) {
  client.handlers.clear()
  client.config.onConnect()
  return client
}

function emit(payload: unknown, client = state.clients.at(-1)!) {
  client.handlers.get(MISSION_DESTINATION)!({ body: JSON.stringify(payload) })
}

function authChanged() {
  state.authListeners.forEach((listener) => listener())
}

describe('shared mission workspace websocket events', () => {
  const cleanups: (() => void)[] = []

  beforeEach(() => {
    vi.resetModules()
    state.clients.length = 0
    state.authListeners.clear()
    state.token = 'first.jwt.token'
    state.userId = 'user-1'
    state.epoch = 'session-1'
    vi.stubGlobal('WebSocket', class {})
  })

  afterEach(() => {
    cleanups.splice(0).forEach((cleanup) => cleanup())
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('stops an obsolete reconnect after the session token changes', async () => {
    const { subscribeMissionWorkspaceEvents } = await import('./notificationRealtime')
    cleanups.push(subscribeMissionWorkspaceEvents(vi.fn()))
    const old = state.clients.at(-1)!
    state.token = 'new.jwt.token'
    authChanged()
    await old.config.beforeConnect()
    expect(old.deactivate).toHaveBeenCalled()
    const current = state.clients.at(-1)!
    await current.config.beforeConnect()
    expect(current.deactivate).not.toHaveBeenCalled()
  })

  it.each(['notification', 'mission'] as const)(
    'reuses one client when %s subscribes first and retains it until both sets are empty',
    async (first) => {
      const api = await import('./notificationRealtime')
      const notification = vi.fn()
      const mission = vi.fn()
      const subscribeNotification = () =>
        api.subscribeNotificationRefresh(notification)
      const subscribeMission = () =>
        api.subscribeMissionWorkspaceEvents(mission)
      const stopFirst =
        first === 'notification' ? subscribeNotification() : subscribeMission()
      cleanups.push(stopFirst)
      const client = connect()
      const stopSecond =
        first === 'notification' ? subscribeMission() : subscribeNotification()
      cleanups.push(stopSecond)
      expect(state.clients).toHaveLength(1)
      expect(state.authListeners.size).toBe(1)
      expect(client.activate).toHaveBeenCalledTimes(1)
      expect([...client.handlers.keys()]).toEqual([
        '/topic/notifications/refresh',
        '/user/queue/order-events',
        MISSION_DESTINATION,
        '/user/queue/image-quality-events',
      ])
      emit(event)
      expect(mission).toHaveBeenLastCalledWith(event)
      client.handlers.get('/topic/notifications/refresh')!({ body: '' })
      await vi.waitFor(() => expect(notification).toHaveBeenCalledWith(undefined, false))
      stopFirst()
      expect(client.deactivate).not.toHaveBeenCalled()
      stopSecond()
      expect(client.deactivate).toHaveBeenCalledTimes(1)
      expect(state.authListeners.size).toBe(0)
    },
  )

  it('resyncs every listener on every successful connect and reconnect, without replaying duplicate events', async () => {
    const { subscribeMissionWorkspaceEvents } =
      await import('./notificationRealtime')
    const first = vi.fn()
    const second = vi.fn()
    cleanups.push(
      subscribeMissionWorkspaceEvents(first),
      subscribeMissionWorkspaceEvents(second),
    )
    const client = connect()
    expect(first.mock.calls).toEqual([[undefined]])
    expect(second.mock.calls).toEqual([[undefined]])
    emit(event)
    emit(event)
    connect(client)
    emit(event)
    expect(first.mock.calls).toEqual([[undefined], [event], [undefined]])
    expect(second.mock.calls).toEqual(first.mock.calls)
    expect(state.clients).toHaveLength(1)
  })

  it('routes invalidations by order without adding synthetic bell items or refreshing missions', async () => {
    vi.useFakeTimers()
    vi.stubEnv('VITE_REALTIME_WORK_EVENTS', 'true')
    try {
      const { subscribeNotificationRefresh: subscribe } = await import('./notificationRealtime')
      const detail = vi.fn(), list = vi.fn(), feed = vi.fn(), missions = vi.fn(), other = vi.fn()
      cleanups.push(subscribe(detail, {orders:true, orderId:'a'}), subscribe(other, {orders:true, orderId:'b'}),
        subscribe(list, {orders:true}), subscribe(feed,{feed:true}), subscribe(missions))
      const handler = connect().handlers.get('/user/queue/work-events')!
      const send = (schemaVersion: number) => handler({body: JSON.stringify({
        schemaVersion, eventType:'INFORMATION_SUBMITTED', eventId:'x', orderId:'a', occurredAt:event.occurredAt,
      })})
      send(2)
      vi.advanceTimersByTime(300)
      expect(feed).not.toHaveBeenCalled()
      send(1)
      vi.advanceTimersByTime(300)
      send(1)
      vi.advanceTimersByTime(300)
      expect(feed).toHaveBeenCalledExactlyOnceWith(undefined, false)
      expect(detail).toHaveBeenCalledTimes(1)
      expect(list).toHaveBeenCalledTimes(1)
      expect(missions).not.toHaveBeenCalled()
      expect(other).not.toHaveBeenCalled()
    } finally { vi.unstubAllEnvs() }
  })

  it('opts in to the work queue and shares duplicate suppression with legacy delivery', async () => {
    vi.useFakeTimers()
    vi.stubEnv('VITE_REALTIME_WORK_EVENTS', 'true')
    try {
      const { subscribeNotificationRefresh } = await import('./notificationRealtime')
      const listener = vi.fn()
      cleanups.push(subscribeNotificationRefresh(listener, { orderId: 'a' }))
      const client = connect()
      const frame = { body: JSON.stringify({
        schemaVersion: 1, eventId: 'work', eventType: 'QUOTE_APPROVED',
        orderId: 'a', quoteId: 'q', occurredAt: event.occurredAt,
      }) }
      client.handlers.get('/user/queue/work-events')!(frame)
      vi.advanceTimersByTime(300)
      client.handlers.get('/user/queue/order-events')!(frame)
      vi.advanceTimersByTime(300)
      expect(listener).toHaveBeenCalledTimes(1)
      expect(state.clients).toHaveLength(1)
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('keeps quote and refund identifiers, batches reads and isolates other orders', async () => {
    vi.useFakeTimers()
    const { subscribeNotificationRefresh } = await import('./notificationRealtime')
    const list = vi.fn(), detail = vi.fn(), finance = vi.fn(), feed = vi.fn()
    cleanups.push(
      subscribeNotificationRefresh(list),
      subscribeNotificationRefresh(detail, { orderId:'a', quotesOnly:true }),
      subscribeNotificationRefresh(finance, {orderId:'a'}),
      subscribeNotificationRefresh(feed,{feed:true}),
    )
    const client = connect()
    const send = (data: object) => client.handlers.get('/user/queue/order-events')!({
      body: JSON.stringify({eventType:'QUOTE_APPROVED',orderId:'a',occurredAt:event.occurredAt,...data})
    })
    send({schemaVersion:2,quoteId:'bad'})
    send({schemaVersion:1, eventId:'missing-quote'})
    send({orderId:'b',quoteId:'q2'})
    vi.advanceTimersByTime(300)
    expect(detail).not.toHaveBeenCalled()
    expect(finance).not.toHaveBeenCalled()
    expect(list).not.toHaveBeenCalled()
    expect(feed).toHaveBeenCalledTimes(1)
    send({schemaVersion:1, eventId:'issued',quoteId:'q1'})
    send({schemaVersion:1, eventId:'issued',quoteId:'q1'})
    send({eventType:'DEPOSIT_REFUND_STATUS_CHANGED',refundId:'r1',status:'REQUESTED'})
    client.handlers.get('/topic/notifications/refresh')!({body:''})
    vi.advanceTimersByTime(300)
    expect(detail).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({quoteId:'q1'}),false)
    expect(finance).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({refundId:'r1'}),false)
    expect(feed).toHaveBeenCalledTimes(3)
    expect(list).toHaveBeenCalledExactlyOnceWith(undefined, false)
    const replay = vi.fn()
    cleanups.push(subscribeNotificationRefresh(replay,{feed:true}))
    expect(replay).toHaveBeenCalledTimes(3)
    expect(replay.mock.calls.every(([,cached])=>cached)).toBe(true)
  })

  it('matches both calendar days and the planning order, without media or unrelated broadcasts', async () => {
    vi.useFakeTimers()
    vi.stubEnv('VITE_REALTIME_PLANNING', 'true')
    try {
      const { subscribeNotificationRefresh: subscribe } = await import('./notificationRealtime')
      const days = [vi.fn(), vi.fn(), vi.fn()]
      const skipped = vi.fn()
      days.forEach((fn, i) => cleanups.push(subscribe(fn, { planning: true, onOutsideRange: skipped,
        range: { start: new Date(i * 86400000), end: new Date((i + 1) * 86400000) } })))
      const current = vi.fn(), unrelated = vi.fn()
      cleanups.push(subscribe(current, { planning: true, orderId: 'o' }),
        subscribe(unrelated, { planning: true, orderId: 'x' }))
      const client = connect()
      const send = client.handlers.get(MISSION_DESTINATION)!
      const base = { missionId: 'm', occurredAt: new Date().toISOString(), components: ['media'] }
      client.handlers.get('/topic/notifications/refresh')!({body:''})
      send({body:JSON.stringify({...base,eventId:'media'})})
      vi.advanceTimersByTime(400)
      expect(current).not.toHaveBeenCalled()
      expect(days[0]).not.toHaveBeenCalled()
      const planning = { kinds: ['SCHEDULE_CHANGED'], orderId: 'o',
        before: { start: new Date(0).toISOString(), end: new Date(3600000).toISOString() },
        after: { start: new Date(86400000).toISOString(), end: new Date(90000000).toISOString() } }
      for (const eventId of ['a','a','b']) send({body:JSON.stringify({...base, eventId, planning})})
      vi.advanceTimersByTime(400)
      expect(days.map(fn => fn.mock.calls.length)).toEqual([1,1,0])
      expect(skipped).toHaveBeenCalledTimes(1)
      expect(current).toHaveBeenCalledTimes(1)
      expect(unrelated).not.toHaveBeenCalled()
    } finally { vi.unstubAllEnvs() }
  })

  it('scopes ledger signals to the order and invoice and merges repeats', async () => {
    vi.useFakeTimers()
    vi.stubEnv('VITE_REALTIME_WORK_EVENTS', 'true')
    try {
      const { subscribeNotificationRefresh } = await import('./notificationRealtime')
      const result = vi.fn(), other = vi.fn(), planning = vi.fn(), refund = vi.fn()
      cleanups.push(
        subscribeNotificationRefresh(result, { invoiceId: 'i1' }),
        subscribeNotificationRefresh(other, { invoiceId: 'i2' }),
        subscribeNotificationRefresh(planning, { orderId: 'o1', payments: true }),
        subscribeNotificationRefresh(refund, { orderId: 'o1', refunds: true }),
      )
      const handler = connect().handlers.get('/user/queue/work-events')!
      const frame = { schemaVersion: 1, eventId: 'e1', orderId: 'o1', eventType: 'PAYMENT_CHANGED', occurredAt: new Date().toISOString() }
      handler({ body: JSON.stringify(frame) })
      vi.advanceTimersByTime(400)
      expect(planning).not.toHaveBeenCalled()
      for (const eventId of ['e1','e1','e2']) handler({ body: JSON.stringify({ ...frame, eventId, invoiceId: 'i1' }) })
      vi.advanceTimersByTime(400)
      expect(refund).not.toHaveBeenCalled()
      handler({ body: JSON.stringify({ ...frame, eventId: 'e3', eventType: 'REFUND_CHANGED' }) })
      vi.advanceTimersByTime(400)
      expect(refund).toHaveBeenCalledTimes(1)
      expect(planning).toHaveBeenCalledTimes(1)
      expect(result).toHaveBeenCalledTimes(1)
      expect(other).not.toHaveBeenCalled()
    } finally { vi.unstubAllEnvs() }
  })

  it('reconciles after reconnect and visibility, discards pending events after logout', async () => {
    vi.useFakeTimers()
    const { subscribeNotificationRefresh } = await import('./notificationRealtime')
    const listener = vi.fn()
    cleanups.push(subscribeNotificationRefresh(listener))
    const client = connect()
    const hidden = vi.spyOn(document,'hidden','get').mockReturnValue(true)
    try {
      client.handlers.get('/topic/notifications/refresh')!({body:''})
      vi.advanceTimersByTime(600)
      expect(listener).not.toHaveBeenCalled()
      hidden.mockReturnValue(false)
      document.dispatchEvent(new Event('visibilitychange'))
      connect(client)
      vi.advanceTimersByTime(300)
      expect(listener).toHaveBeenCalledTimes(1)
      client.handlers.get('/topic/notifications/refresh')!({body:''})
      state.token=undefined
      authChanged()
      vi.advanceTimersByTime(300)
      expect(listener).toHaveBeenCalledTimes(1)
    } finally {hidden.mockRestore()}
  })

  it('bounds duplicate suppression while retaining recent event ids', async () => {
    const { subscribeMissionWorkspaceEvents } =
      await import('./notificationRealtime')
    const listener = vi.fn()
    cleanups.push(subscribeMissionWorkspaceEvents(listener))
    connect()
    listener.mockClear()
    for (let i = 0; i <= 100; i++) emit({ ...event, eventId: `event-${i}` })
    emit({ ...event, eventId: 'event-100' })
    expect(listener).toHaveBeenCalledTimes(101)
    emit({ ...event, eventId: 'event-0' })
    expect(listener).toHaveBeenCalledTimes(102)
  })

  it('ignores malformed messages and unknown components without poisoning deduplication', async () => {
    const { subscribeMissionWorkspaceEvents } =
      await import('./notificationRealtime')
    const listener = vi.fn()
    cleanups.push(subscribeMissionWorkspaceEvents(listener))
    const client = connect()
    listener.mockClear()
    client.handlers.get(MISSION_DESTINATION)!({ body: '{bad json' })
    const malformed = [
      null,
      [],
      'event',
      {},
      { ...event, eventId: '' },
      { ...event, eventId: 1 },
      { ...event, missionId: ' ' },
      { ...event, missionId: null },
      { ...event, occurredAt: 123 },
      { ...event, occurredAt: 'invalid' },
      { ...event, components: [] },
      { ...event, components: 'media' },
      { ...event, components: ['media', 'unknown'] },
      { ...event, components: [null] },
    ]
    malformed.forEach((payload) => emit(payload))
    expect(listener).not.toHaveBeenCalled()
    emit(event)
    expect(listener).toHaveBeenCalledExactlyOnceWith(event)
  })

  it('isolates throwing listeners and does not deliver after unsubscribe', async () => {
    const { subscribeMissionWorkspaceEvents } =
      await import('./notificationRealtime')
    const listener = vi.fn()
    const stopThrowing = subscribeMissionWorkspaceEvents(() => {
      throw new Error('unmounted')
    })
    cleanups.push(stopThrowing, subscribeMissionWorkspaceEvents(listener))
    expect(() => connect()).not.toThrow()
    expect(() => emit(event)).not.toThrow()
    expect(listener).toHaveBeenLastCalledWith(event)
  })

  it('reuses auth headers and reconnect settings on token refresh while preserving duplicate suppression', async () => {
    const { subscribeMissionWorkspaceEvents } =
      await import('./notificationRealtime')
    const listener = vi.fn()
    cleanups.push(subscribeMissionWorkspaceEvents(listener))
    const old = connect()
    emit(event)
    const lateMessage = old.handlers.get(MISSION_DESTINATION)!
    state.token = 'refreshed.jwt.token'
    authChanged()
    expect(old.deactivate).toHaveBeenCalledTimes(1)
    const current = connect()
    expect(current.config.connectHeaders.Authorization).toBe(
      'Bearer refreshed.jwt.token',
    )
    expect(current.config.reconnectDelay).toBe(5000)
    listener.mockClear()
    lateMessage({ body: JSON.stringify({ ...event, eventId: 'late' }) })
    old.config.onConnect()
    emit(event)
    expect(listener).not.toHaveBeenCalled()
    emit({ ...event, eventId: 'fresh' })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it.each(['user switch', 'new session', 'logout'] as const)(
    'clears deduplication and rejects stale callbacks on %s, even with the same token',
    async (change) => {
      const { subscribeMissionWorkspaceEvents, subscribeNotificationRefresh } =
        await import('./notificationRealtime')
      const listener = vi.fn()
      const notification = vi.fn()
      cleanups.push(
        subscribeMissionWorkspaceEvents(listener),
        subscribeNotificationRefresh(notification),
      )
      const old = connect()
      emit(event)
      const lateMission = old.handlers.get(MISSION_DESTINATION)!
      const lateOrder = old.handlers.get('/user/queue/order-events')!
      const lateRefresh = old.handlers.get('/topic/notifications/refresh')!
      if (change === 'user switch') state.userId = 'user-2'
      if (change === 'new session') state.epoch = 'session-2'
      if (change === 'logout') {
        state.token = undefined
        state.userId = undefined
      }
      authChanged()
      listener.mockClear()
      lateMission({ body: JSON.stringify(event) })
      lateOrder({
        body: JSON.stringify({
          eventType: 'ORDER_APPROVED',
          orderId: 'order-1',
          occurredAt: event.occurredAt,
        }),
      })
      lateRefresh({ body: '' })
      old.config.onConnect()
      expect(listener).not.toHaveBeenCalled()
      expect(notification).not.toHaveBeenCalled()
      expect(old.deactivate).toHaveBeenCalledTimes(1)
      if (change === 'logout') {
        expect(state.clients).toHaveLength(1)
        state.token = 'first.jwt.token'
        state.userId = 'user-1'
        authChanged()
      }
      connect()
      emit(event)
      expect(listener.mock.calls).toEqual([[undefined], [event]])
    },
  )

  it('does not connect with missing or mock tokens and stops a mission-only client', async () => {
    state.token = 'mock-token'
    const { subscribeMissionWorkspaceEvents } =
      await import('./notificationRealtime')
    const listener = vi.fn()
    const stop = subscribeMissionWorkspaceEvents(listener)
    cleanups.push(stop)
    expect(state.clients).toHaveLength(0)
    state.token = 'valid.jwt.token'
    authChanged()
    const client = connect()
    stop()
    listener.mockClear()
    emit(event, client)
    client.config.onConnect()
    expect(listener).not.toHaveBeenCalled()
    expect(client.deactivate).toHaveBeenCalledTimes(1)
    expect(state.authListeners.size).toBe(0)
  })

  it('quality jobs share the socket, deduplicate events and recover on reconnect', async () => {
    const { subscribeImageQualityEvents } = await import('./notificationRealtime')
    const listener = vi.fn()
    const stop = subscribeImageQualityEvents(listener)
    cleanups.push(stop)
    const client = connect()
    const handler = client.handlers.get('/user/queue/image-quality-events')!
    const quality = { eventId: 'quality-1', checkId: 'job', mediaId: 'image', occurredAt: event.occurredAt }
    handler({ body: JSON.stringify(quality) })
    handler({ body: JSON.stringify(quality) })
    handler({ body: JSON.stringify({ ...quality, eventId: 'bad', occurredAt: 'invalid' }) })
    handler({ body: '{invalid' })
    expect(listener.mock.calls).toEqual([[undefined], [quality]])
    client.config.onConnect()
    expect(listener).toHaveBeenLastCalledWith(undefined)
    state.token = 'replacement.jwt.token'
    state.epoch = 'quality-session-2'
    authChanged()
    listener.mockClear()
    handler({ body: JSON.stringify({ ...quality, eventId: 'late' }) })
    expect(listener).not.toHaveBeenCalled()
    const replacement = connect()
    replacement.handlers.get('/user/queue/image-quality-events')!({ body: JSON.stringify(quality) })
    expect(listener.mock.calls).toEqual([[undefined], [quality]])
    stop()
    expect(replacement.deactivate).toHaveBeenCalledTimes(1)
  })

})
