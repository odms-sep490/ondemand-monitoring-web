import { useEffect, useState } from 'react'
import { Alert } from 'antd'
import { defineMessages, useI18n } from '../../shared/i18n'
import { contractApi } from './contractApi'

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
  orderId,
  note,
}: {
  orderId?: string
  note?: string | null
}) {
  const { t } = useI18n(messages)
  const [fallbackNote, setFallbackNote] = useState<string | null>(null)
  const trimmedNote = note?.trim() || ''

  useEffect(() => {
    if (trimmedNote || !orderId) {
      setFallbackNote(null)
      return
    }
    const controller = new AbortController()
    let active = true
    void contractApi
      .cancellation(orderId, controller.signal)
      .then((row) => {
        if (!active) return
        setFallbackNote(row?.reason?.trim() || null)
      })
      .catch(() => {
        if (!active) return
        setFallbackNote(null)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [orderId, trimmedNote])

  return (
    <Alert
      type="warning"
      showIcon
      message={t.title}
      description={
        <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {trimmedNote || fallbackNote || t.missing}
        </div>
      }
    />
  )
}
