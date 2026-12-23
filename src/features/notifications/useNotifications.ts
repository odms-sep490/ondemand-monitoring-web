import { useCallback, useEffect, useMemo, useState } from 'react'

import { authSession } from '../auth/api/authApi'
import { useApiQuery } from '../../shared/hooks/useApiQuery'
import { useRealtimeReload } from './useRealtimeReload'
import { notificationApi } from './notificationApi'
import { subscribeNotificationRefresh } from './notificationRealtime'
import type { NotificationFeed } from './types'
import {
  persistReadNotificationIds,
  readNotificationIds,
  subscribeReadNotificationIds,
} from './readState'

// Only share concurrent reads. AbortSignal belongs to the view, not to
// every consumer of the request. useApiQuery ignores results after unmount.
const reads = new Map<string, Promise<NotificationFeed>>()
function readFeed(owner: string) {
  const running = reads.get(owner)
  if (running) return running
  const request = notificationApi.list().finally(() => reads.delete(owner))
  reads.set(owner, request)
  return request
}

export function useNotifications() {
  const userId = authSession.getUser()?.id ?? ''
  const owner = JSON.stringify([authSession.getEpoch(), userId])
  const query = useApiQuery(
    () =>
      userId
        ? readFeed(owner).then((feed) => ({ ownerId: owner, feed }))
        : Promise.resolve({ ownerId: owner, feed: { items: [] } }),
    [owner],
  )
  const refresh = useRealtimeReload(owner, query.loading, query.reload)
  const [readIds, setReadIds] = useState(() => readNotificationIds(userId))
  const [realtimeItems, setRealtimeItems] = useState<NotificationFeed['items']>(
    [],
  )
  const feed: NotificationFeed | undefined =
    query.data?.ownerId === owner ? query.data.feed : undefined
  const items = useMemo(() => {
    const merged = new Map(
      (feed?.items ?? []).map((notification) => [
        notification.id,
        notification,
      ]),
    )
    realtimeItems.forEach((notification) =>
      merged.set(notification.id, notification),
    )
    return [...merged.values()].sort(
      (left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt),
    )
  }, [feed?.items, realtimeItems])

  useEffect(() => {
    setReadIds(readNotificationIds(userId))
    setRealtimeItems([])
    return subscribeReadNotificationIds(() => {
      setReadIds(readNotificationIds(userId))
    })
  }, [userId, owner])

  useEffect(() => {
    if (!userId) return
    return subscribeNotificationRefresh(
      (notification, replay) => {
        if (notification) {
          setRealtimeItems((current) => {
            const next = new Map(current.map((item) => [item.id, item]))
            next.set(notification.id, notification)
            return [...next.values()].slice(-50)
          })
        }
        if (!replay) refresh()
      },
      { feed: true },
    )
  }, [refresh, userId, owner])

  const markRead = useCallback(
    (id: string) => {
      const next = new Set(readNotificationIds(userId))
      next.add(id)
      persistReadNotificationIds(userId, next)
      setReadIds(next)
    },
    [userId],
  )

  const markAllRead = useCallback(() => {
    const next = new Set(readIds)
    for (const notification of items) next.add(notification.id)
    persistReadNotificationIds(userId, next)
    setReadIds(next)
  }, [items, readIds, userId])

  const unreadCount = useMemo(
    () => items.filter((item) => !readIds.has(item.id)).length,
    [items, readIds],
  )

  return {
    items,
    readIds,
    loaded: query.data?.ownerId === owner,
    loading: query.loading,
    error: query.error,
    unreadCount,
    markRead,
    markAllRead,
    reload: query.reload,
  }
}
