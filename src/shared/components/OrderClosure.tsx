import './OrderClosure.css'
import { useId, useState } from 'react'
import { Button, Checkbox, Modal, Input, Skeleton, Alert } from 'antd'
import { useLanguage } from '../i18n'
import { apiRequest } from '../api/httpClient'
import { customerHref } from '../../features/customer/routes'
type Page = {
  scope: string
  version: number
  finished: boolean
  allowed: boolean
  visit: boolean
  departed: boolean
  stop?: string
  coordinated: boolean
  reason?: string
  objects: { id: string; label: string }[]
}
export function OrderClosure({
  id,
  orderCode,
  cancelTrigger,
  customer = false,
  label,
  refresh,
}: {
  id: string
  orderCode?: string
  cancelTrigger?: boolean
  customer?: boolean
  label?: string
  refresh?: () => void
}) {
  const reasonId = useId()
  const { lang } = useLanguage()
  const t = (vi: string, en: string) => (lang === 'vi' ? vi : en)
  const [open, toggle] = useState(false)
  const [page, set] = useState<Page>()
  const [busy, wait] = useState(false)
  const [reason, explain] = useState('')
  const [internal, note] = useState('')
  const [confirmed, agree] = useState(false)
  const [error, fail] = useState(false)
  const [objects, pick] = useState<string[]>([])
  const [draft, created] = useState('')
  const [changed, mark] = useState(false)
  const path = '/api/order-closure/' + encodeURIComponent(id)
  async function load(send = false, copy = false) {
    wait(true)
    fail(false)
    try {
      if (copy)
        created(
          await apiRequest<string>(path + '/copy', {
            method: 'POST',
            body: { scope: page?.scope, objects },
          }),
        )
      else
        set(
          await apiRequest<Page>(
            path,
            send
              ? {
                  method: 'POST',
                  body: {
                    version: page?.version,
                    scope: page?.scope,
                    operation: crypto.randomUUID(),
                    reason,
                    internal,
                    confirmed,
                  },
                }
              : undefined,
          ),
        )
      if (send) mark(true)
      agree(false)
      explain('')
      note('')
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  const coordinate = !customer && page?.stop && !page.coordinated
  const action = coordinate
    ? t('Xác nhận đã dừng khảo sát', 'Confirm survey stopped')
    : customer
      ? page?.departed
        ? t('Yêu cầu dừng', 'Request stop')
        : t('Hủy đơn', 'Cancel order')
      : t('Từ chối toàn bộ đơn', 'Reject entire order')
  const ready =
    page &&
    !page.finished &&
    (coordinate ||
      (page.allowed && (!page.stop || (customer && page.coordinated))))
  const stopFirst = page?.departed && !page.coordinated
  function close() {
    if (customer && busy) return
    toggle(false)
    if (changed) refresh?.()
    mark(false)
    if (customer) {
      agree(false)
      explain('')
    }
  }
  return (
    <>
      <Button
        danger={cancelTrigger}
        onClick={() => {
          toggle(true)
          set(undefined)
          void load()
        }}
      >
        {label ?? t('Hủy, từ chối và đặt lại', 'Closure and reorder')}
      </Button>
      <Modal
        centered={customer}
        width={customer ? 450 : undefined}
        title={
          customer && ready ? (
            <div className="occ-title">
              <div>
                {stopFirst
                  ? t(
                      'Dừng khảo sát trước khi hủy đơn',
                      'Stop the survey before cancelling',
                    )
                  : t('Hủy đơn hàng?', 'Cancel this order?')}
                {orderCode && <small>{orderCode}</small>}
              </div>
            </div>
          ) : customer && page?.finished ? (
            t('Đơn đã đóng', 'Order closed')
          ) : (
            (label ?? t('Xử lý đơn trước báo giá', 'Pre-quote decision'))
          )
        }
        open={open}
        closable={!customer || !busy}
        onCancel={close}
        footer={null}
        maskClosable={false}
      >
        <div style={{ display: 'grid', gap: 12 }}>
          {customer && busy && !page && (
            <Skeleton active paragraph={{ rows: 3 }} />
          )}
          {error && (
            <Alert
              type="error"
              message={t(
                'Kiểm tra lại trạng thái và quyền xử lý.',
                'Check current status and permissions.',
              )}
              action={
                <Button onClick={() => void load()}>
                  {t('Tải lại', 'Reload')}
                </Button>
              }
            />
          )}
          {page?.stop && (
            <Alert
              type="info"
              message={page.stop}
              description={
                page.coordinated
                  ? t(
                      'Đã dừng khảo sát. Khách hàng cần xác nhận hủy đơn.',
                      'Survey stopped. Customer cancellation pending.',
                    )
                  : t(
                      'Đang chờ xác nhận dừng khảo sát.',
                      'Waiting for stop confirmation.',
                    )
              }
            />
          )}
          {page?.finished ? (
            <>
              <Alert
                type="info"
                message={t('Đơn đã đóng', 'Closed')}
                description={page.reason}
              />
              {customer && page.reason && (
                <>
                  <p>
                    {t(
                      'Tạo nháp mới từ khu vực và các đối tượng được chọn. Cần chọn lại dịch vụ. Tệp, lịch, giá và xác nhận cũ được loại khỏi bản sao.',
                      'Copy the area and selected objects into a new draft. Choose services again. Files, schedules, prices and prior confirmations are excluded.',
                    )}
                  </p>
                  <Checkbox.Group
                    options={page.objects.map((o) => ({
                      label: o.label,
                      value: o.id,
                    }))}
                    value={objects}
                    onChange={(v) => pick(v.map(String))}
                  />
                  {draft ? (
                    <Alert
                      type="success"
                      message={t(
                        'Đã tạo nháp mới trong danh sách đơn nháp.',
                        'New draft created.',
                      )}
                      action={
                        <Button
                          href={
                            customerHref({ screen: 'createOrder' }) +
                            '?copy=' +
                            encodeURIComponent(draft)
                          }
                        >
                          {t('Xem bản nháp', 'View draft')}
                        </Button>
                      }
                    />
                  ) : (
                    <Button
                      loading={busy}
                      onClick={() => void load(true, true)}
                    >
                      {t('Tạo nháp mới', 'Create draft')}
                    </Button>
                  )}
                </>
              )}
            </>
          ) : ready && customer ? (
            <div className="occ-body">
              <p>
                {stopFirst
                  ? t(
                      'Đội khảo sát đã khởi hành. Sau khi quản lý xác nhận đã dừng khảo sát, bạn cần quay lại để xác nhận hủy đơn.',
                      'The team has departed. Once the manager confirms the survey has stopped, return to confirm cancellation.',
                    )
                  : t(
                      'Sau khi hủy, bộ phận vận hành sẽ ngừng xử lý đơn này.',
                      'The operations team will stop processing this order.',
                    )}
                {!stopFirst &&
                  page.visit &&
                  t(
                    ' Lịch khảo sát của đơn cũng sẽ bị hủy.',
                    ' The survey appointment will also be cancelled.',
                  )}
              </p>
              <div>
                <label htmlFor={reasonId}>
                  {stopFirst
                    ? t('Lý do dừng khảo sát', 'Reason for stopping')
                    : t('Lý do hủy đơn', 'Reason for cancellation')}{' '}
                  <span aria-hidden="true">*</span>
                </label>
                <Input.TextArea
                  id={reasonId}
                  required
                  disabled={busy}
                  rows={2}
                  showCount
                  maxLength={500}
                  value={reason}
                  onChange={(e) => explain(e.target.value)}
                  placeholder={t(
                    'Ví dụ, kế hoạch của tôi đã thay đổi.',
                    'For example, my plans have changed.',
                  )}
                />
                <small>
                  {t(
                    'Quản lý sẽ thấy lý do này.',
                    'The manager can see this reason.',
                  )}
                </small>
              </div>
              <Checkbox
                checked={confirmed}
                disabled={busy}
                onChange={(e) => agree(e.target.checked)}
              >
                {stopFirst
                  ? t(
                      'Tôi muốn yêu cầu dừng khảo sát.',
                      'I want to request a survey stop.',
                    )
                  : t(
                      'Tôi hiểu rằng không thể hoàn tác việc hủy đơn.',
                      'I understand cancellation is permanent.',
                    )}
              </Checkbox>
              <div className="occ-buttons">
                <Button disabled={busy} onClick={close}>
                  {t('Giữ đơn', 'Keep order')}
                </Button>
                <Button
                  danger
                  type="primary"
                  disabled={!confirmed || !reason.trim() || error}
                  loading={busy}
                  onClick={() => void load(true)}
                >
                  {stopFirst
                    ? t('Yêu cầu dừng', 'Request stop')
                    : t('Hủy đơn hàng', 'Cancel order')}
                </Button>
              </div>
            </div>
          ) : ready ? (
            <>
              <Alert
                type="warning"
                message={action}
                description={
                  page.departed
                    ? t(
                        'Phải phối hợp dừng khảo sát trước khi đóng đơn.',
                        'Coordinate the survey stop before closure.',
                      )
                    : t(
                        'Đơn đã đóng không thể mở lại. Lịch khảo sát còn hiệu lực sẽ được hủy. Nếu chỉ cần sửa một phần, hãy yêu cầu bổ sung.',
                        'Closure is final and cancels survey bookings. Request corrections for partial changes.',
                      )
                }
              />
              <textarea
                className="ant-input"
                placeholder={t('Lý do công khai', 'Public reason')}
                maxLength={500}
                value={reason}
                onChange={(e) => explain(e.target.value)}
              />
              {!customer && !coordinate && (
                <textarea
                  className="ant-input"
                  value={internal}
                  placeholder={t('Ghi chú nội bộ', 'Internal note')}
                  maxLength={500}
                  onChange={(e) => note(e.target.value)}
                />
              )}
              <Checkbox
                checked={confirmed}
                onChange={(e) => agree(e.target.checked)}
              >
                {t(
                  'Tôi đã kiểm tra tác động của thao tác này',
                  'I have reviewed the consequences',
                )}
              </Checkbox>
              <Button
                danger
                disabled={!confirmed || !reason.trim()}
                loading={busy}
                onClick={() => void load(true)}
              >
                {action}
              </Button>
            </>
          ) : page && !page.stop ? (
            <p>{t('Chưa có thao tác phù hợp', 'No action available')}</p>
          ) : null}
        </div>
      </Modal>
    </>
  )
}
