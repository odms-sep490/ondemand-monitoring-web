import { orderV2Flag } from '../../config/env'
import { apiRequest } from '../api/httpClient'
import { useApiQuery } from '../hooks/useApiQuery'
import { lazy, Suspense, type ReactNode } from 'react'
import { Alert, Button, Card, Descriptions, Space, Tag } from 'antd'
import { useLanguage } from '../i18n'
import { type OrderServices, serviceNames } from '../lib/orderServices'
import { ScopeHistory } from './ScopeHistory'
import { ChecklistHistory } from './ChecklistHistory'
import { ManagerChecklistReview } from './ManagerChecklistReview'
import { OrderWorkflowAccess } from './OrderWorkflowAccess'
import { SurveyCalendar } from './SurveyCalendar'
import { SurveyReport } from './SurveyReport'
import { OrderSupplements } from './OrderSupplements'
import { ScopeOffers } from './ScopeOffers'
import { OrderClosure } from './OrderClosure'
import { WorkflowDeadlines } from './WorkflowDeadlines'

const PendingRevision = lazy(
  () =>
    import('../../features/customer/pages/CreateOrder/objectChecklists/PendingRevision'),
)

type Props = OrderServices & {
  id: string
  code: string
  scopeRevisionId?: string
  serviceName?: string | null
  address?: string | null
  addressText?: string | null
}

// A failed availability check must not block access to the original retryable dialog.
function AvailableRecord({
  path,
  children,
}: {
  path: string
  children: ReactNode
}) {
  const query = useApiQuery(
    async (signal) => {
      const result = await apiRequest<
        { fields?: unknown[] } | unknown[] | null
      >(path, { signal })
      return Array.isArray(result)
        ? result.length > 0
        : !!result &&
            (!Array.isArray(result.fields) || result.fields.length > 0)
    },
    [path],
  )
  return query.data || query.error ? <>{children}</> : null
}
export type CustomerOrderParts = {
  closure?: ReactNode
  edit: ReactNode
  survey: ReactNode
  progress: ReactNode
  tools: ReactNode
}
export function ObjectServiceOrder({
  order,
  manager = false,
  customerLayout,
  refresh,
}: {
  order: Props
  manager?: boolean
  refresh?: () => void
  customerLayout?: (parts: CustomerOrderParts) => ReactNode
}) {
  const { lang } = useLanguage()
  const tr = (vi: string, en: string) => (lang === 'vi' ? vi : en)
  const summary = order.serviceSummary
  const survey =
    orderV2Flag(import.meta.env.VITE_ORDER_V2_APPOINTMENT_ENABLED) &&
    order.workflow?.stage === 'SURVEY'
  const editable =
    !manager &&
    orderV2Flag(import.meta.env.VITE_ORDER_V2_SUBMIT_ENABLED) &&
    order.workflow?.stage === 'SUBMITTED' &&
    order.workflow.status === 'PENDING'
  const edit = editable && order.workflow && (
    <Suspense fallback={null}>
      <PendingRevision
        code={order.code}
        key={order.id + '/' + order.workflow.orderVersion}
        order={order.id}
        version={order.workflow.orderVersion}
        tr={tr}
      />
    </Suspense>
  )
  const calendar = survey && <SurveyCalendar key={order.id} id={order.id} />
  const progress = order.workflow && (
    <OrderWorkflowAccess
      id={order.id}
      detail={order.workflow}
      hideTimeline={!!customerLayout && !manager}
    />
  )

  const customerView = !manager && !!customerLayout
  const closed = order.workflow?.stage === 'FINISHED'
  const closure = !manager &&
    order.workflow &&
    orderV2Flag(import.meta.env.VITE_ORDER_V2_CLOSURE_ENABLED) && (
      <OrderClosure
        orderCode={order.code}
        cancelTrigger={customerView && !closed}
        key={'closure/' + order.id}
        id={order.id}
        refresh={refresh}
        customer
        label={
          customerView
            ? closed
              ? tr('Lý do kết thúc và đặt lại', 'Closure and reorder')
              : tr('Hủy đơn hàng', 'Cancel order')
            : undefined
        }
      />
    )
  function record(path: string, child: ReactNode) {
    if (!customerView) return child
    if (order.workflow?.stage === 'SUBMITTED') return null
    return (
      <AvailableRecord key={path + order.workflow?.workflowVersion} path={path}>
        {child}
      </AvailableRecord>
    )
  }
  const tools = (
    <>
      {!manager &&
        order.workflow &&
        (!customerView || !!order.workflow.dueAt) &&
        !['FINISHED', 'READY_FOR_QUOTATION'].includes(order.workflow.stage) &&
        orderV2Flag(import.meta.env.VITE_ORDER_V2_DEADLINE_ENABLED) && (
          <WorkflowDeadlines key={'clock/' + order.id} id={order.id} />
        )}
      {!customerView && closure}
      {!manager &&
        order.workflow &&
        orderV2Flag(import.meta.env.VITE_ORDER_V2_OFFER_ENABLED) &&
        record(
          '/api/order-offers/' + encodeURIComponent(order.id),
          <ScopeOffers
            key={'offer/' + order.id}
            id={order.id}
            refresh={refresh}
            manager={false}
          />,
        )}
      {!manager &&
        order.workflow &&
        orderV2Flag(import.meta.env.VITE_ORDER_V2_FIELD_REQUEST_ENABLED) &&
        record(
          '/api/order-supplements/' + encodeURIComponent(order.id),
          <OrderSupplements
            key={order.id + '/supplements'}
            id={order.id}
            refresh={refresh}
            manager={false}
          />,
        )}
      {order.workflow &&
        orderV2Flag(import.meta.env.VITE_ORDER_V2_REPORT_ENABLED) &&
        record(
          '/api/order-surveys/' +
            encodeURIComponent(order.id) +
            '/report/published',
          <SurveyReport
            key={order.id}
            id={order.id}
            refresh={refresh}
            manager={manager}
          />,
        )}
    </>
  )
  const history = (
    <>
      <div id="scope">
        <ChecklistHistory order={order.id} />
      </div>
      {order.scopeRevisionId && (
        <ScopeHistory
          key={order.scopeRevisionId}
          order={order.id}
          current={order.scopeRevisionId}
          review={manager && !!order.managerReview}
        />
      )}
    </>
  )
  if (!manager && customerLayout)
    return customerLayout({
      closure,
      edit,
      survey: calendar,
      progress,
      tools,
    })
  return (
    <Card
      title={order.code}
      extra={
        <Button onClick={() => window.history.back()}>
          {tr('Quay lại', 'Back')}
        </Button>
      }
    >
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        {editable ? (
          edit
        ) : survey ? (
          calendar
        ) : (
          <Alert
            type="info"
            showIcon
            message={tr(
              'Đơn dịch vụ theo đối tượng đang ở chế độ chỉ xem.',
              'Object-based orders are currently read-only.',
            )}
          />
        )}
        {progress}
        {tools}
        <strong>{order.address ?? order.addressText}</strong>
        <Space wrap>
          {serviceNames(order).map((name) => (
            <Tag key={name} color="blue">
              {name}
            </Tag>
          ))}
        </Space>
        {summary && (
          <Descriptions bordered size="small" column={{ xs: 1, sm: 2, md: 2 }}>
            <Descriptions.Item label={tr('Đối tượng', 'Objects')}>
              {summary.objectCount}
            </Descriptions.Item>
            <Descriptions.Item
              label={tr('Dịch vụ danh mục', 'Catalog services')}
            >
              {summary.distinctCatalogServiceCount}
            </Descriptions.Item>
            <Descriptions.Item label={tr('Lượt áp dụng', 'Selections')}>
              {summary.serviceApplicationCount}
            </Descriptions.Item>
            <Descriptions.Item label={tr('Yêu cầu riêng', 'Custom requests')}>
              {summary.customRequestCount}
            </Descriptions.Item>
          </Descriptions>
        )}
        {manager && order.scopeRevisionId && (
          <ManagerChecklistReview
            key={order.scopeRevisionId}
            order={order.id}
            scope={order.scopeRevisionId}
          />
        )}
        {history}
      </Space>
    </Card>
  )
}
