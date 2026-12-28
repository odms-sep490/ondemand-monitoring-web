import { orderV2Flag } from '../../config/env'
import { useEffect, useState } from 'react'
import { Alert, Button, Space, Steps } from 'antd'
import { apiRequest } from '../api/httpClient'
import { useLanguage } from '../i18n'
import { LifecyclePolicy } from './LifecyclePolicy'

type Summary = {
  version: number
  step: number
  survey: string
  unread: string[]
}
const steps = [
  ['Gửi đơn', 'Submitted'],
  ['Tiếp nhận', 'Review'],
  ['Khảo sát', 'Survey'],
  ['Thống nhất phạm vi', 'Scope'],
  ['Báo giá', 'Quotation'],
  ['Hợp đồng và thanh toán', 'Contract and payment'],
  ['Thực hiện và bàn giao', 'Delivery'],
  ['Hoàn thành', 'Completed'],
]
export function WorkflowProgress({
  id,
  version,
}: {
  id: string
  version: number
}) {
  const { lang } = useLanguage()
  const i = lang === 'vi' ? 0 : 1
  const path = '/api/order-progress/' + encodeURIComponent(id)
  const [data, set] = useState<Summary>()
  const [busy, wait] = useState(false)
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    apiRequest<Summary>(path, { signal: ctrl.signal })
      .then((value) => {
        if (ctrl.signal.aborted) return
        if (value.version !== version) {
          fail(true)
          return
        }
        set(value)
        fail(false)
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true)
      })
    return () => ctrl.abort()
  }, [path, version, attempt])
  async function mark() {
    if (!data || busy) return
    wait(true)
    try {
      await apiRequest(path + '/read', { method: 'POST', body: data.unread })
      set({ ...data, unread: [] })
      retry((n) => n + 1)
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  if (failed)
    return (
      <Alert
        type="warning"
        message={
          [
            'Hãy tải lại đơn để cập nhật tiến độ.',
            'Reload this order to refresh progress.',
          ][i]
        }
      />
    )
  if (!data) return null
  return (
    <Space direction="vertical">
      {data.step < 0 ? (
        <Alert
          type="info"
          message={
            [
              'Đơn đã kết thúc trước báo giá.',
              'Order closed before quotation.',
            ][i]
          }
        />
      ) : (
        <Steps
          size="small"
          labelPlacement="vertical"
          current={data.step}
          items={steps.map((pair, index) => ({
            title:
              index === 2 && data.survey === 'WAIVED'
                ? ['Miễn khảo sát', 'Survey waived'][i]
                : index === 2 && data.survey === 'REUSED'
                  ? ['Dùng lại khảo sát', 'Survey reused'][i]
                  : pair[i],
          }))}
        />
      )}
      {data.unread.length > 0 && (
        <Button loading={busy} onClick={() => void mark()}>
          {
            [
              'Đánh dấu đã đọc thông báo của đơn',
              'Mark order notifications as read',
            ][i]
          }{' '}
          ({data.unread.length})
        </Button>
      )}
    </Space>
  )
}
export function ExpiryPreview() {
  const { lang } = useLanguage()
  const vi = lang === 'vi'
  const [total, set] = useState<number>()
  const [busy, wait] = useState(false)
  async function check() {
    wait(true)
    try {
      const rows = await apiRequest<{ files: number }[]>(
        '/api/order-progress/files/expiry-preview',
      )
      set(rows.reduce((sum, row) => sum + Number(row.files), 0))
    } catch {
      set(-1)
    } finally {
      wait(false)
    }
  }
  return (
    <Space>
      {orderV2Flag(import.meta.env.VITE_ORDER_V2_LIFECYCLE_ENABLED) && (
        <LifecyclePolicy />
      )}
      <Button loading={busy} onClick={() => void check()}>
        {vi ? 'Xem lượt tải lên hết hạn' : 'Preview expired uploads'}
      </Button>
      {total !== undefined &&
        (total < 0
          ? vi
            ? 'Không tải được dữ liệu'
            : 'Preview unavailable'
          : vi
            ? `${total} tệp chưa hoàn tất · Chỉ xem`
            : `${total} incomplete files · Preview only`)}
    </Space>
  )
}
