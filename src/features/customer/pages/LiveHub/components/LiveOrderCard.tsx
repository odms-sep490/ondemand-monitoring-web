import { Button } from 'antd'

import { Card } from '../../../components/common/ui'
import { localizeServiceName } from '../../../lib/i18n/serviceNames'
import { useI18n } from '../../../../../shared/i18n'
import { OrderStatusBadge } from '../../../components/common/OrderStatusBadge'
import type { OrderRow } from '../../../lib/orders/types'
import { customerHref } from '../../../routes'
import { liveOrderCardMessages } from './LiveOrderCard.messages'

export function LiveOrderCard({ order }: { order: OrderRow }) {
  const { t, lang } = useI18n(liveOrderCardMessages)
  return (
    <Card>
      <div className="lh-card">
        <div className="lh-card-main">
          <div className="lh-card-head">
            <span className="lh-live">{t.live}</span>
            <strong className="lh-title">{order.code}</strong>
            <OrderStatusBadge status={order.status} />
          </div>
          <div className="lh-sub">
            {[localizeServiceName(order.serviceName, lang), order.address].filter(Boolean).join(' · ')}
          </div>
        </div>
        <Button type="primary" href={customerHref({ screen: 'live', orderId: order.id })}>
          {t.enter}
        </Button>
      </div>
    </Card>
  )
}
