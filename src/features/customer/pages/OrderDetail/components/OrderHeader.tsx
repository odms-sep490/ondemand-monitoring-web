import { ReloadOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import { PageHeader } from '../../../components/common/ui'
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
}: {
  order: OrderDetailView
  onUpdated?: () => void
  onRefresh?: () => void
  refreshing?: boolean
}) {
  const { t } = useI18n(orderHeaderMessages)
  const title = getDisplayTitle(order, t.orderTitleFallback)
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
          <OrderActions order={order} onUpdated={onUpdated} />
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

export function getDisplayTitle(order: OrderDetailView, fallbackLabel: string) {
  const context = [order.serviceName, order.address]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value))

  return context.length ? context.join(' · ') : fallbackLabel
}
