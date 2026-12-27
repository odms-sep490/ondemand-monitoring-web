import { useOrderRefresh } from '../../../notifications/useOrderRefresh'
import { HistoryOutlined } from '@ant-design/icons'
import { Badge, Tabs } from 'antd'
import { subscribeNotificationRefresh } from '../../../notifications/notificationRealtime'
import { useCallback, useEffect, useState } from 'react'

import { Card } from '../../components/common/ui'
import { ErrorState, LoadingState } from '../../components/common/StateView'
import { useI18n } from '../../../../shared/i18n'
import { ContextAwareHelpWidget } from '../../../support/components/ContextAwareHelpWidget'
import { deliveryProgressMessages } from '../../../delivery/deliveryProgress.messages'
import { CustomerDeliveryPanel } from '../../../delivery/CustomerDeliveryPanel'
import type { Delivery } from '../../../delivery/types'
import {
  CustomerFinancePanel,
  type CustomerFinanceState,
} from '../../../finance/CustomerFinance'
import { customerMissionReportApi } from '../../api/customerMissionReportApi'
import { checklistMessages } from '../../lib/checklist/messages'
import { getOrderStatusMeta } from '../../lib/orderStatus'
import { ChecklistSnapshotCard } from '../../components/checklist/ChecklistSnapshotCard'
import { OrderHeader } from './components/OrderHeader'
import { ScopeHistory } from '../../../../shared/components/ScopeHistory'
import { ChecklistHistory } from '../../../../shared/components/ChecklistHistory'
import {
  ObjectServiceOrder,
  type CustomerOrderParts,
} from '../../../../shared/components/ObjectServiceOrder'
import { OrderWorkflowTimeline } from '../../../../shared/components/OrderWorkflowTimeline'
import { SubmittedObjects } from './components/SubmittedObjects'
import { ApiError } from '../../../../shared/api/httpClient'
import { workflowMessages } from '../../../../shared/lib/orderWorkflow'
import { objectServices } from '../../../../shared/lib/orderServices'
import { OrderInfoCard } from './components/OrderInfoCard'
import { OrderOverviewVisualCard } from './components/OrderOverviewVisualCard'
import { ReviewNotice } from './components/ReviewNotice'
import { OrderCancellationNotice } from '../../../finance/OrderCancellationNotice'
import { OrderFeedbackCard } from './components/OrderFeedbackCard'
import { CardTitle } from './components/CardTitle'
import { useOrderDetail } from './hooks/useOrderDetail'
import { useApiQuery } from '../../../../shared/hooks/useApiQuery'
import { orderDetailPageMessages } from './OrderDetailPage.messages'
import './OrderDetail.css'

type DetailTab =
  'order' | 'monitoring' | 'finance' | 'support' | 'results' | 'history'
type CachedDeliveryState = {
  orderId: string
  delivery: Delivery | null
}

function quoteSeenStorageKey(orderId: string) {
  return `customer-order-quote-seen:${orderId}`
}

function getSeenQuoteId(orderId: string) {
  try {
    return window.localStorage.getItem(quoteSeenStorageKey(orderId))
  } catch {
    return null
  }
}

function markQuoteAsSeen(orderId: string, quoteId: string) {
  try {
    window.localStorage.setItem(quoteSeenStorageKey(orderId), quoteId)
  } catch {
    // The live session still clears the badge when browser storage is unavailable.
  }
}

/** Customer order detail backed by `GET /api/orders/{id}`. */
export function OrderDetailPage({ orderId }: { orderId: string }) {
  const { t, lang } = useI18n(orderDetailPageMessages)
  const { t: checklistT } = useI18n(checklistMessages)
  const { t: deliveryT } = useI18n(deliveryProgressMessages)
  const detail = useOrderDetail(orderId)
  const { order } = detail
  const canLoadMissions = order?.id === orderId && !objectServices(order)
  const missionQuery = useApiQuery(
    async (signal) => ({
      orderId,
      missions: canLoadMissions
        ? await customerMissionReportApi.list(orderId, signal)
        : [],
    }),
    [orderId, canLoadMissions],
  )
  const [finance, setFinance] = useState<CustomerFinanceState>({
    quote: null,
    invoice: null,
    loading: true,
  })
  const [financeRefreshVersion, setFinanceRefreshVersion] = useState(0)
  const [unreadQuoteId, setUnreadQuoteId] = useState<string | null>(null)
  const [selectedTab, setSelectedTab] = useState<{
    orderId: string
    tab: DetailTab
  } | null>(null)
  useEffect(() => {
    const openLinkedTab = () => {
      const tab = new URLSearchParams(window.location.hash.split('?')[1]).get(
        'tab',
      )
      if (tab === 'finance' || tab === 'payment' || tab === 'quote' || tab === 'contract') {
        setSelectedTab({ orderId, tab: 'finance' })
      } else if (
        tab === 'order' ||
        tab === 'monitoring' ||
        tab === 'support' ||
        tab === 'history' ||
        tab === 'results'
      ) {
        setSelectedTab({ orderId, tab })
      }
    }
    openLinkedTab()
    window.addEventListener('hashchange', openLinkedTab)
    return () => window.removeEventListener('hashchange', openLinkedTab)
  }, [orderId])
  const [deliveryState, setDeliveryState] =
    useState<CachedDeliveryState | null>(null)
  const currentMissionData =
    order && missionQuery.data?.orderId === order.id
      ? missionQuery.data
      : undefined
  const missions = currentMissionData?.missions ?? []
  const updateFinance = useCallback((state: CustomerFinanceState) => {
    setFinance(state)
  }, [])

  const { refresh: reloadFromSocket, onChangeCapture } = useOrderRefresh(orderId, detail.loading, detail.reload)
  useEffect(() => subscribeNotificationRefresh((event, replay) => {
    if (replay) return
    if (event?.quoteId && getSeenQuoteId(orderId) !== event.quoteId) {
      setUnreadQuoteId(event.quoteId)
    }
    // CustomerFinancePanel owns the finance refresh for this same batch.
    reloadFromSocket()
  }, { orderId, quotesOnly: true, orders: true }), [reloadFromSocket, orderId])

  useEffect(() => {
    const quote = finance.quote
    if (!quote || quote.status !== 'APPROVED') return
    if (getSeenQuoteId(orderId) === quote.id) setUnreadQuoteId(null)
    else setUnreadQuoteId(quote.id)
  }, [finance.quote?.id, finance.quote?.status, orderId])

  const acknowledgeQuote = useCallback(() => {
    const quoteId = finance.quote?.id ?? unreadQuoteId
    if (quoteId) markQuoteAsSeen(orderId, quoteId)
    setUnreadQuoteId(null)
  }, [finance.quote?.id, orderId, unreadQuoteId])

  const handleTabChange = useCallback(
    (key: string) => {
      setSelectedTab({ orderId, tab: key as DetailTab })
      if (key === 'finance') acknowledgeQuote()
    },
    [acknowledgeQuote, orderId],
  )
  const openMissionPayment = useCallback(() => {
    handleTabChange('finance')
  }, [handleTabChange])
  const updateDelivery = useCallback(
    (delivery: Delivery | null) => {
      setDeliveryState({ orderId, delivery })
    },
    [orderId],
  )
  const handleRefreshAll = useCallback(() => {
    detail.reload()
    missionQuery.reload()
    setFinanceRefreshVersion((version) => version + 1)
  }, [detail.reload, missionQuery.reload])
  const cachedDelivery =
    deliveryState?.orderId === order?.id ? deliveryState : null

  const hasResults = Boolean(
    order && ['IN_PROGRESS', 'COMPLETED'].includes(order.status),
  )
  const defaultTab: DetailTab =
    order?.status === 'COMPLETED' ? 'results' : 'order'
  const requestedTab =
    order && selectedTab?.orderId === order.id ? selectedTab.tab : undefined
  const objectOrder = !!order && objectServices(order)
  const activeTab: DetailTab = objectOrder
    ? requestedTab &&
      (requestedTab !== 'results' || hasResults) &&
      (requestedTab !== 'monitoring' || !!order?.scopeRevisionId)
      ? requestedTab
      : defaultTab
    : requestedTab && requestedTab !== 'history' && (requestedTab !== 'results' || hasResults)
      ? requestedTab
      : defaultTab


  if (detail.loading && !order) return <LoadingState />
  if (!order || detail.error) {
    return (
      <ErrorState
        title={detail.error instanceof ApiError && detail.error.status === 403
          ? workflowMessages.ACCESS_DENIED[lang === 'vi' ? 0 : 1]
          : t.errorTitle}
        error={undefined}
        onRetry={detail.reload}
      />
    )
  }

  const financeContent = (
    <div className="od-finance-panel">
      <CustomerFinancePanel
        orderId={order.id}
        legalStatus={order.legalReviewStatus}
        active={activeTab === 'finance'}
        onQuoteAccepted={() => setSelectedTab({ orderId, tab: 'finance' })}
        onStateChange={updateFinance}
        refreshKey={`${order.status}:${order.checklistRevision}:${financeRefreshVersion}`}
      />
    </div>
  )
  const supportContent = (
    <div className="od-support-panel">
      <ContextAwareHelpWidget
        type="ORDER"
        id={order.code}
        status={order.status}
        statusLabel={
          cachedDelivery?.delivery
            ? (deliveryT.status[cachedDelivery.delivery.deliveryStatus] ??
              deliveryT.unknownStatus)
            : getOrderStatusMeta(order.status, lang).label
        }
        deliveryStatus={cachedDelivery?.delivery?.deliveryStatus}
        orderId={order.id}
      />
    </div>
  )

  const sharedTabs = [
    {
      key: 'finance',
      label: (
        <span className="od-finance-tab-label">
          {t.tabFinance}
          {unreadQuoteId ? (
            <Badge dot title={t.newQuoteApproval} />
          ) : null}
        </span>
      ),
      forceRender: true,
      children: null,
    },
    {
      key: 'support',
      label: t.tabSupport,
      children: activeTab === 'support' ? supportContent : null,
    },
  ]
  const financePanel = (
    <div hidden={activeTab !== 'finance'}>
      {financeContent}
    </div>
  )
  const tr = (vi: string, en: string) => (lang === 'vi' ? vi : en)
  function renderOrderDetailPage(parts?: CustomerOrderParts) {
    const orderContent = (
      <div className="od-order-panel">
        {!objectOrder && order!.scopeRevisionId && (
          <ScopeHistory
            key={order!.scopeRevisionId}
            order={order!.id}
            current={order!.scopeRevisionId}
          />
        )}
        {parts?.survey}
        {objectOrder && order!.workflow && parts?.tools}
        <OrderInfoCard
          order={order!}
          canEdit={
            objectOrder
              ? false
              : (['PENDING', 'NEEDS_INFO'].includes(order!.status) &&
                  !(
                    order!.status === 'NEEDS_INFO' &&
                    order!.requestedUpdateScope
                  )) ||
                (order!.status === 'APPROVED' &&
                  finance.quote?.status !== 'ACCEPTED_BY_CUSTOMER' &&
                  !finance.invoice)
          }
          onUpdated={detail.reload}
        />
      </div>
    )
    const monitoringContent = (
      <div className="od-monitoring-panel cus-stack">
        {objectOrder ? (
          order!.scopeRevisionId && (
            <SubmittedObjects
              key={
                order!.id +
                '/' +
                order!.scopeRevisionId +
                '/' +
                order!.checklistRevision
              }
              order={order!.id}
              scope={order!.scopeRevisionId}
              revision={order!.checklistRevision}
            />
          )
        ) : (
          <>
            <ChecklistHistory order={order!.id} legacy />
            <ChecklistSnapshotCard
              title={<CardTitle icon="drone">{checklistT.title}</CardTitle>}
              items={order!.checklistItems}
              snapshotAt={order!.checklistSnapshotAt}
              order={order!}
              canEdit={
                order!.canEditChecklist &&
                ((['PENDING', 'NEEDS_INFO'].includes(order!.status) &&
                  !(
                    order!.status === 'NEEDS_INFO' &&
                    order!.requestedUpdateScope &&
                    order!.requestedUpdateScope !== 'CHECKLIST'
                  )) ||
                  (order!.status === 'APPROVED' &&
                    finance.quote?.status !== 'ACCEPTED_BY_CUSTOMER' &&
                    !finance.invoice)) &&
                missions.filter((m) => m.status !== 'CANCELLED').length === 0
              }
              blockedReason={
                order!.checklistEditBlockedReason ??
                (finance.quote?.status === 'ACCEPTED_BY_CUSTOMER' ||
                finance.invoice
                  ? 'QUOTE_ACCEPTED'
                  : order!.status === 'NEEDS_INFO' &&
                      order!.requestedUpdateScope &&
                      order!.requestedUpdateScope !== 'CHECKLIST'
                    ? 'NEEDS_INFO_SCOPE_RESTRICTED'
                    : missions.some((m) => m.status !== 'CANCELLED')
                      ? 'EXECUTION_STARTED'
                      : null)
              }
              onUpdated={detail.reload}
            />
          </>
        )}
        <OrderOverviewVisualCard order={order!} />
      </div>
    )
    const historyContent = (
      <div className="od-order-panel">
        <Card
          icon={<HistoryOutlined />}
          title={tr('Lịch sử xử lý đơn', 'Order history')}
        >
          {order!.workflow ? (
            <OrderWorkflowTimeline
              key={order!.id + '/' + order!.workflow.workflowVersion}
              order={order!.id}
              renderScope={(event) => (
                <SubmittedObjects
                  key={event.scopeRevisionId}
                  order={order!.id}
                  scope={event.scopeRevisionId}
                  revision={event.checklistRevision}
                />
              )}
            />
          ) : (
            <p>
              {tr(
                'Chưa có cập nhật cho đơn hàng này.',
                'No updates for this order yet.',
              )}
            </p>
          )}
        </Card>
      </div>
    )
    return (
      <div className="cus-page od-page" onChangeCapture={onChangeCapture}>
        <OrderHeader
          order={order!}
          onUpdated={detail.reload}
          onRefresh={handleRefreshAll}
          refreshing={detail.loading || missionQuery.loading || finance.loading}
          orderAction={
            objectOrder ? (
              <>
                {parts?.edit}
                {parts?.closure}
              </>
            ) : undefined
          }
        />
        {order!.status === 'CANCELLED' && (
          <OrderCancellationNotice
            orderId={order!.id}
            note={order!.cancellationNote}
          />
        )}
        {!objectOrder && (
          <ReviewNotice
            order={order!}
            onInformationSubmitted={detail.reload}
            onReviewChecklist={() => handleTabChange('monitoring')}
          />
        )}

        <div className="od-detail-layout">
          <div className="od-detail-main">
            <Tabs
              id="customer-order-tabs"
              className="od-tabs"
              activeKey={activeTab}
              aria-label={t.pageTabs}
              onChange={handleTabChange}
              onTabClick={(key) => {
                if (key === 'finance') acknowledgeQuote()
              }}
              items={[
                ...(hasResults
                  ? [
                      {
                        key: 'results',
                        label: t.tabResults,
                        forceRender: true,
                        children: (
                          <div className="od-results-panel">
                            <OrderFeedbackCard
                              orderId={order!.id}
                              refreshKey={
                                cachedDelivery?.delivery?.deliveryStatus
                              }
                            />
                            <CustomerDeliveryPanel
                              key={order!.id}
                              orderId={order!.id}
                              initialDelivery={cachedDelivery?.delivery ?? null}
                              onStateChange={updateDelivery}
                              onOpenPayment={openMissionPayment}
                              onOpenFinance={openMissionPayment}
                              onPaymentCompleted={() => {
                                setFinanceRefreshVersion((version) => version + 1)
                                detail.reload()
                              }}
                            />
                          </div>
                        ),
                      },
                    ]
                  : []),
                {
                  key: 'order',
                  label: t.tabOverview,
                  children: activeTab === 'order' ? orderContent : null,
                },
                ...(!objectOrder || order!.scopeRevisionId
                  ? [
                      {
                        key: 'monitoring',
                        label: objectOrder
                          ? tr('Đối tượng và dịch vụ', 'Objects and services')
                          : t.tabMonitoring,
                        children:
                          activeTab === 'monitoring' ? monitoringContent : null,
                      },
                    ]
                  : []),
                ...sharedTabs,
                ...(objectOrder
                  ? [
                      {
                        key: 'history',
                        label: tr('Lịch sử', 'History'),
                        children:
                          activeTab === 'history' ? historyContent : null,
                      },
                    ]
                  : []),
              ]}
            />
            {financePanel}
          </div>
        </div>
      </div>
    )
  }

  if (objectOrder)
    return (
      <ObjectServiceOrder
        key={order.id}
        order={order}
        refresh={detail.reload}
        customerLayout={(parts) => renderOrderDetailPage(parts)}
      />
    )
  return renderOrderDetailPage()
}
