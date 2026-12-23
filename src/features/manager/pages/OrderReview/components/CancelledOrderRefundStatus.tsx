import { useEffect } from 'react'
import { useRealtimeReload } from '../../../../notifications/useRealtimeReload'
import { subscribeNotificationRefresh } from '../../../../notifications/notificationRealtime'
import { Alert, Button } from 'antd'

import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../../shared/i18n'
import { formatVnd } from '../../../../../shared/lib/formatVnd'
import { refundApi } from '../../../../finance/refundApi'
import { refundStatusSectionMessages } from '../../../../finance/CustomerFinance/components/RefundStatusSection.messages'
import { orderReviewPageMessages } from '../OrderReviewPage.messages'

export function CancelledOrderRefundStatus({ orderId }: { orderId: string }) {
  const { t } = useI18n(orderReviewPageMessages)
  const { t: refundText } = useI18n(refundStatusSectionMessages)
  const { data: refund, error, loading, reload } = useApiQuery(
    (signal) => refundApi.getManagerOrderRefund(orderId, signal),
    [orderId],
  )
  const refresh = useRealtimeReload(orderId, loading, reload)
  useEffect(() => subscribeNotificationRefresh(refresh, { orderId, refunds: true }), [orderId, refresh])
  const completed = refund?.status === 'COMPLETED'

  return (
    <Alert
      type={error ? 'warning' : completed ? 'success' : 'info'}
      showIcon
      message={refundText.title}
      description={
        <div role="status">
          {loading ? (
            refundText.loading
          ) : error ? (
            t.cancelRefundLoadFailed
          ) : refund ? (
            <>
              <strong>{refundText.status[refund.status]}</strong>
              {' · '}
              {formatVnd(completed ? refund.refundedAmount : refund.refundableAmount)}
              {refund.status === 'REQUESTED' ? (
                <div>{t.cancelRefundAdminPending}</div>
              ) : null}
            </>
          ) : (
            t.cancelRefundMissing
          )}
        </div>
      }
      action={
        <Button size="small" loading={loading} onClick={reload}>
          {t.cancelRefundRefresh}
        </Button>
      }
    />
  )
}
