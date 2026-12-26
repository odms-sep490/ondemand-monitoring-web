import { Alert } from 'antd'
import { defineMessages, useI18n } from '../../shared/i18n'

const messages = defineMessages({
  vi: {
    title: 'Lý do hủy đơn hàng',
    missing: 'Đơn hàng này không có ghi chú lý do hủy.',
  },
  en: {
    title: 'Order cancellation reason',
    missing: 'No cancellation note was recorded for this order.',
  },
})

export function OrderCancellationNotice({
  note,
}: {
  orderId?: string
  note?: string | null
}) {
  const { t } = useI18n(messages)
  const trimmedNote = note?.trim() || ''

  return (
    <Alert
      type="warning"
      showIcon
      message={t.title}
      description={
        <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {trimmedNote || t.missing}
        </div>
      }
    />
  )
}
