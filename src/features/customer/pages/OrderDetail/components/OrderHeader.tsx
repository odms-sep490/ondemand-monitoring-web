import { ReloadOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import { PageHeader } from '../../../components/common/ui'
import { localizeServiceName } from '../../../lib/i18n/serviceNames'
import { useI18n } from '../../../../../shared/i18n'
import { OrderStatusBadge } from '../../../components/common/OrderStatusBadge'
import type { OrderDetailView } from '../../../lib/orders/types'
import { customerHref } from '../../../routes'
import { CopyButton } from './CopyButton'
import { OrderActions } from './OrderActions'
import { orderHeaderMessages } from './OrderHeader.messages'

export function OrderHeader({
  order,
  onUpdated,
  onRefresh,
  refreshing = false,
  objectBased: _objectBased = false,
  orderAction,
}: {
  order: OrderDetailView
  onUpdated?: () => void
  onRefresh?: () => void
  refreshing?: boolean
  objectBased?: boolean
  orderAction?: import("react").ReactNode
}) {
  const { t, lang } = useI18n(orderHeaderMessages)
  const title = getDisplayTitle(order, t.orderTitleFallback, lang)
  return (
    <div className="od-order-banner">
    <PageHeader
      back={
        <a className="cus-back" href={customerHref({ screen: 'orders' })}>
          {t.backToOrders}
        </a>
      }
      title={title}
      actions={
        <>
          {onRefresh && (
            <Button
              icon={<ReloadOutlined />}
              loading={refreshing}
              onClick={onRefresh}
            >
              {t.refresh}
            </Button>
          )}
          {orderAction ?? <OrderActions order={order} onUpdated={onUpdated} />}
        </>
      }
      subtitle={
        <span className="od-meta">
          <OrderStatusBadge
            status={order.status}
            label={
              order.status === 'COMPLETED' ? t.missionCompleted : undefined
            }
          />
          <span className="od-code">
            <span>{`${t.codeLabel}:`}</span>
            <span className="od-mono">{order.code}</span>
            <CopyButton value={order.code} label={t.copyId} />
          </span>
        </span>
      }
    />
    </div>
  )
}

export function getDisplayTitle(order: OrderDetailView, fallbackLabel: string, lang: Parameters<typeof localizeServiceName>[1] = 'vi') {
  const serviceText =
    order.serviceName ||
    order.serviceSummary?.serviceNames?.filter(Boolean).join(', ') ||
    ''
  const context = [localizeServiceName(serviceText, lang), order.address]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value))

  return context.length ? context.join(' · ') : fallbackLabel
}
