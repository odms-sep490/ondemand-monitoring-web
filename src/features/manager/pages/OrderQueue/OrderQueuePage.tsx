import { readPendingOrders } from '../../api/readPendingOrders'
import { subscribeNotificationRefresh } from '../../../notifications/notificationRealtime'
import { useRealtimeReload } from '../../../notifications/useRealtimeReload'
import './orderQueueBanner.css'
import { OrderIntake } from '../../../../shared/components/OrderIntake'
import { useEffect, useMemo, useState } from 'react'

import { Alert, Button, Select, Skeleton } from 'antd'
import { matchesReview } from '../../../../shared/lib/orderServices'
import { ReloadOutlined, RocketOutlined } from '@ant-design/icons'

import { CardComponent } from '../../../../shared/components/antd'
import { useApiQuery } from '../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../shared/i18n'
import { displayOrderCode } from '../../../../shared/lib/orderCode'
import { financeApi } from '../../../finance/api'
import type { DepositStatus } from '../../../finance/types'
import { ordersApi } from '../../api/ordersApi'
import { planningApi } from '../../api/planningApi'
import { EmptyState } from '../../components/common/EmptyState'
import { ErrorState } from '../../components/common/ErrorState'
import { FilterBar, FilterSegments } from '../../components/common/FilterBar'
import { PageHeader } from '../../components/common/PageHeader'
import { managerHref } from '../../routes'
import type { OrderCreateResponse } from '../../types/orders'
import { QueueSkeleton } from './components/QueueSkeleton'
import { QueueTable, type QueueTableMode } from './components/QueueTable'
import { orderQueuePageMessages } from './OrderQueuePage.messages'
import { ALL_FILTERS } from './queueHelpers'

function matchesSearch(order: OrderCreateResponse, search: string): boolean {
  const needle = search.trim().toLowerCase()
  if (!needle) return true
  return [displayOrderCode(order.orderCode, order.id), order.customerName, order.serviceName]
    .join(' ')
    .toLowerCase()
    .includes(needle)
}

export function OrderQueuePage() {
  const { t, lang } = useI18n(orderQueuePageMessages)
  const [review, setReview] = useState('')
  const [tab, setTab] = useState<QueueTableMode | null>(null)
  const [filter, setFilter] = useState<(typeof ALL_FILTERS)[number]>('ALL')
  const [search, setSearch] = useState('')

  const query = useApiQuery(async (signal) => {
    const [pending, approved] = await Promise.all([
      readPendingOrders(),
      ordersApi.getApproved(signal),
    ])
    const invoices = (
      await Promise.all(
        approved.map(async (order) => {
          try {
            const [invoice, allocation] = await Promise.all([
              financeApi.getManagerInvoice(order.id, signal),
              financeApi.getManagerMissionPaymentAllocations(order.id, signal).catch(() => null),
            ])
            if (!invoice) return null
            const depositStatus = invoice.depositStatus ??
              (invoice.paidAmount >= invoice.depositAmount ? 'DEPOSIT_PAID' : 'WAITING_DEPOSIT')
            return {
              order,
              depositStatus,
              missionPaymentDue: Boolean(allocation?.milestones.some((milestone) =>
                ['UNPAID', 'PENDING', 'EXPIRED'].includes(milestone.status),
              )),
            }
          } catch {
            return null
          }
        }),
      )
    ).filter(
      (
        row,
      ): row is {
        order: OrderCreateResponse
        depositStatus: DepositStatus
        missionPaymentDue: boolean
      } => row !== null,
    )
    const depositStatusByOrder = Object.fromEntries(
      invoices.map(({ order, depositStatus }) => [order.id, depositStatus]),
    ) as Record<string, DepositStatus>
    const missionPaymentDueByOrder = Object.fromEntries(
      invoices
        .filter(({ missionPaymentDue }) => missionPaymentDue)
        .map(({ order }) => [order.id, true]),
    ) as Record<string, boolean>
    const paid = (
      await Promise.all(
        invoices
          .filter(({ depositStatus }) => depositStatus === 'DEPOSIT_PAID')
          .map(async ({ order }) => {
            try {
              const missions = await planningApi.getOrderMissions(order.id, signal)
              return missions.some((mission) => mission.status !== 'CANCELLED') ? null : order
            } catch {
              return null
            }
          }),
      )
    ).filter((order): order is OrderCreateResponse => order !== null)
    return { pending, approved, paid, depositStatusByOrder, missionPaymentDueByOrder }
  }, [])

  // Every order, newest first, so an order never "disappears" once it leaves the review queue.
  const allQuery = useApiQuery(async (signal) => {
    const orders = await ordersApi.getManaged(undefined, signal)
    // An approved order stays APPROVED until its work is done; it is "in progress" once it has a live Mission.
    const started = new Set<string>()
    await Promise.all(
      orders
        .filter((order) => order.orderStatus === 'APPROVED')
        .map(async (order) => {
          try {
            const missions = await planningApi.getOrderMissions(order.id, signal)
            if (missions.some((mission) => mission.status !== 'CANCELLED'))
              started.add(order.id)
          } catch {
            /* keep it under "Đã duyệt" */
          }
        }),
    )
    return { orders, started }
  }, [])

  const refresh = useRealtimeReload('queue', query.loading || allQuery.loading, () => {
    query.reload()
    allQuery.reload()
  })
  useEffect(() => {
    const unsubscribe = subscribeNotificationRefresh(refresh, { orders: true })
    window.addEventListener('focus', refresh)
    return () => {
      unsubscribe()
      window.removeEventListener('focus', refresh)
    }
  }, [refresh])

  const pendingOrders = query.data?.pending ?? []
  const approvedOrders = query.data?.approved ?? []
  const paidOrders = query.data?.paid ?? []
  const depositStatusByOrder = query.data?.depositStatusByOrder ?? {}
  const allOrders = allQuery.data?.orders
  const needsInfoOrders = allOrders?.filter((order) => order.orderStatus === 'NEEDS_INFO')
  const completedOrders = allOrders?.filter((order) => order.orderStatus === 'COMPLETED')
  const cancelledOrders = allOrders?.filter((order) => order.orderStatus === 'CANCELLED')
  const started = allQuery.data?.started

  const groupOf = (order: OrderCreateResponse) =>
    ['DRAFT', 'SUBMITTED', 'PENDING', 'UNDER_REVIEW'].includes(order.orderStatus)
      ? 'PENDING'
      : order.orderStatus

  const kpiExtras = useMemo(() => {
    if (!allOrders || !started || !query.data) return { needsInfo: null, waitingDeposit: null }
    return {
      needsInfo: allOrders.filter((order) => order.orderStatus === 'NEEDS_INFO').length,
      waitingDeposit: Object.values(depositStatusByOrder)
        .filter((status) => status === 'WAITING_DEPOSIT').length,
    }
  }, [allOrders, started, depositStatusByOrder, query.data])

  if (query.loading && query.data === undefined) return <QueueSkeleton />

  if (query.error && query.data === undefined) {
    return (
      <div className="mgr-view mgr-order-queue">
        <PageHeader
          title={t.title}
          actions={<Button icon={<ReloadOutlined aria-hidden="true" />} onClick={query.reload}>{t.refresh}</Button>}
        />
        <ErrorState title={t.loadError} error={query.error} onRetry={query.reload} />
      </div>
    )
  }

  const activeTab: QueueTableMode =
    tab ?? (pendingOrders.length > 0
      ? 'pending'
      : paidOrders.length > 0
        ? 'ready'
        : (kpiExtras.waitingDeposit ?? 0) > 0
          ? 'approved'
          : 'pending')

  const filteredAll = (allOrders ?? []).filter((order) =>
    filter === 'ALL'
      ? true
      : groupOf(order) === filter,
  )
  const source = {
    pending: pendingOrders,
    needsInfo: needsInfoOrders ?? [],
    approved: approvedOrders,
    completed: completedOrders ?? [],
    ready: paidOrders,
    cancelled: cancelledOrders ?? [],
    all: filteredAll,
  }[activeTab]
  const usesAllOrders = activeTab === 'all' || activeTab === 'completed' || activeTab === 'needsInfo' || activeTab === 'cancelled'
  const total = activeTab === 'all' ? (allOrders ?? []).length : source.length
  const showReview = source.some((order) => order.managerReview)
  const rows = source.filter((order) => matchesSearch(order, search) &&
    (!showReview || matchesReview(order, review)))

  const missionsLink = (
    <Button icon={<RocketOutlined aria-hidden="true" />} href={managerHref({ screen: 'missions' })}>
      {t.viewMissions}
    </Button>
  )

  let body
  if (usesAllOrders && allQuery.loading) {
    body = (
      <CardComponent>
        <Skeleton active paragraph={{ rows: 5 }} />
      </CardComponent>
    )
  } else if (usesAllOrders && allQuery.error) {
    body = <ErrorState title={t.allLoadError} error={allQuery.error} onRetry={allQuery.reload} />
  } else if (rows.length === 0) {
    const empty =
      search.trim() && source.length > 0
        ? { title: t.emptySearch }
        : activeTab === 'pending'
          ? { title: t.emptyTitle, description: t.emptyDescription, action: missionsLink }
          : activeTab === 'ready'
            ? { title: t.emptyReady }
            : { title: t.emptyAll }
    body = (
      <CardComponent>
        <EmptyState {...empty} />
      </CardComponent>
    )
  } else {
    body = (
      <QueueTable
        rows={rows}
        total={total}
        mode={activeTab}
        depositStatusByOrder={depositStatusByOrder}
      />
    )
  }

  return (
    <div className="mgr-view mgr-order-queue">
      {import.meta.env.VITE_ORDER_V2_ASSIGNMENT_ENABLED === 'true' && <OrderIntake />}
      <PageHeader
        title={t.title}
        description={t.summary(
          pendingOrders.length,
          paidOrders.length,
          kpiExtras.waitingDeposit ?? 0,
        )}
        actions={
          <>
            {missionsLink}
            <Button
              icon={<ReloadOutlined aria-hidden="true" />}
              loading={query.loading}
              onClick={() => {
                query.reload()
                allQuery.reload()
              }}
            >
              {t.refresh}
            </Button>
          </>
        }
      />

      {query.error ? (
        <Alert type="warning" showIcon message={t.refreshError} />
      ) : null}


      <FilterBar
        start={
          <FilterSegments<QueueTableMode>
            ariaLabel={t.tabs.aria}
            value={activeTab}
            onChange={setTab}
            options={[
              { value: 'pending', label: t.tabs.pending, count: pendingOrders.length },
              { value: 'needsInfo', label: t.tabs.needsInfo, count: needsInfoOrders?.length },
              { value: 'approved', label: t.filters.APPROVED, count: approvedOrders.length },
              { value: 'completed', label: t.tabs.completed, count: completedOrders?.length },
              { value: 'ready', label: t.tabs.ready, count: paidOrders.length },
              { value: 'cancelled', label: t.tabs.cancelled, count: cancelledOrders?.length },
              { value: 'all', label: t.tabs.all, count: allOrders?.length },
            ]}
          />
        }
        search={{
          value: search,
          onChange: setSearch,
          placeholder: t.searchPlaceholder,
          ariaLabel: t.searchAria,
        }}
        end={
          activeTab === 'all' ? (
            <div className="mgr-order-status-scroll" role="region" aria-label={t.filtersAria}>
              <FilterSegments
                ariaLabel={t.filtersAria}
                value={filter}
                onChange={setFilter}
                options={ALL_FILTERS.map((value) => ({ value, label: t.filters[value] }))}
              />
            </div>
          ) : null
        }
      />

      {showReview && (
        <Select
          style={{ width: 'min(100%, 290px)', marginBottom: 12 }}
          aria-label={lang === 'vi' ? 'Lọc yêu cầu' : 'Review filter'}
          value={review} onChange={setReview}
          options={[
            ['', 'Tất cả yêu cầu', 'All requests'],
            ['custom', 'Yêu cầu riêng', 'Custom requests'],
            ['outside', 'Ngoài đề xuất', 'Outside recommendations'],
            ['advice', 'Cần tư vấn', 'Advice requested'],
            ['changed', 'Đã thay đổi', 'Revised'],
            ['open', 'Cần xem xét', 'Open issues'],
            ['actionRequired', 'Cần phương án xử lý', 'Action required'],
            ['resolved', 'Có mục đã xử lý', 'Includes resolved issues'],
          ].map(([value, vi, en]) => ({ value, label: lang === 'vi' ? vi : en }))}
        />
      )}
      {body}
    </div>
  )
}
