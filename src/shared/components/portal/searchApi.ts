import { useEffect, useState } from 'react'
import { adminHref } from '../../../features/admin/routes'
import type { UserRole } from '../../../features/auth/types'
import { customerHref } from '../../../features/customer/routes'
import { operatorHref } from '../../../features/drone-operator/routes'
import { managerHref } from '../../../features/manager/routes'
import { apiRequest } from '../../api/httpClient'

export type Kind = 'ORDER' | 'MISSION' | 'SERVICE' | 'ACCOUNT'
export type Hit = {
  id: string
  orderId?: string | null
  title: string
  subtitle?: string | null
  description?: string | null
}
export type Group = { type: Kind; items: Hit[]; hasMore: boolean }

export function destination(role: UserRole, type: Kind, item: Hit) {
  const { id, orderId } = item
  if (role === 'CUSTOMER') {
    if (type === 'ORDER')
      return customerHref({ screen: 'orderDetail', orderId: id })
    if (type === 'MISSION' && orderId)
      return customerHref({ screen: 'missionReport', orderId, missionId: id })
  }
  if (role === 'MANAGER') {
    if (type === 'ORDER')
      return managerHref({ screen: 'orderReview', orderId: id })
    if (type === 'MISSION')
      return managerHref({ screen: 'missionDetail', missionId: id })
  }
  if (role === 'STAFF' && type === 'MISSION')
    return operatorHref({ screen: 'missionDetail', missionId: id })
  if (role === 'ADMIN' && type === 'SERVICE')
    return adminHref({ screen: 'serviceChecklists', serviceId: id })
  if (role === 'ADMIN' && type === 'ACCOUNT')
    return adminHref({ screen: 'accountDetail', accountId: id })
}

export function useSearchEnabled(session: string) {
  const [available, setAvailable] = useState('')
  useEffect(() => {
    if (!session || import.meta.env.VITE_GLOBAL_SEARCH !== 'true') return
    const controller = new AbortController()
    void apiRequest<boolean>('/api/search/enabled', {
      signal: controller.signal,
      timeoutMs: 4000,
    })
      .then((ok) => {
        if (!controller.signal.aborted) setAvailable(ok ? session : '')
      })
      .catch(() => {
        if (!controller.signal.aborted) setAvailable('')
      })
    return () => controller.abort()
  }, [session])
  return Boolean(session && available === session)
}

export function useSearchResults(
  term: string,
  type: Kind | undefined,
  attempt: number,
) {
  const [result, setResult] = useState<{
    term: string
    type?: Kind
    attempt: number
    groups: Group[]
    error?: number
  }>()
  useEffect(() => {
    if (!term) return
    const controller = new AbortController()
    const { signal } = controller
    const timer = window.setTimeout(async () => {
      try {
        const { groups } = await apiRequest<{ groups: Group[] }>(
          '/api/search/query',
          {
            method: 'POST',
            signal,
            timeoutMs: 5000,
            body: type
              ? { query: term, types: [type], limit: 10 }
              : { query: term },
          },
        )
        if (!signal.aborted) setResult({ term, type, attempt, groups })
      } catch (error) {
        if (!signal.aborted)
          setResult({
            term,
            type,
            attempt,
            groups: [],
            error: (error as { status?: number })?.status || 500,
          })
      }
    }, 300)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [term, type, attempt])
  if (
    term &&
    result?.term === term &&
    result.type === type &&
    result.attempt === attempt
  )
    return result
}
