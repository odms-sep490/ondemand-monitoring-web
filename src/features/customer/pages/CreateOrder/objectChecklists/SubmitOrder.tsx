import type { OrderPolicyReference } from '../../../api/orderPolicyApi'
import { forgetOrder } from '../objects/orderSession'
import { useEffect, useRef, useState } from 'react'
import { Alert, Button } from 'antd'
import { apiRequest, ApiError } from '../../../../../shared/api/httpClient'
import { orderCapabilities } from '../../../../../shared/api/orderWorkflowApi'
import { customerHref } from '../../../routes'
import type { Tr } from '../objects/draft'

type Receipt = { orderId: string; code: string }
type Command = {
  policyConsent: OrderPolicyReference
  version: number
  revision: number
  orderVersion: number | null
  confirmChanges: boolean
  operationId: string
}
const base = (id: string) => '/api/order-drafts/' + encodeURIComponent(id)
const slot = (id: string) => 'odms.pending-submit.' + id
const lastDraft = 'odms.pending-submit-draft'
function clearOperation(id: string) {
  sessionStorage.removeItem(slot(id))
  if (sessionStorage.getItem(lastDraft) === id)
    sessionStorage.removeItem(lastDraft)
}
export function RecoverLastSubmission({ tr }: { tr: Tr }) {
  const [draft] = useState(() => sessionStorage.getItem(lastDraft))
  return draft ? <RecoverSubmission id={draft} tr={tr} /> : null
}
function show(id: string, r: Receipt) {
  if (!r?.orderId) throw new Error('Missing receipt')
  clearOperation(id)
  forgetOrder(id)
  const url = customerHref({ screen: 'orderDetail', orderId: r.orderId })
  if (window.location.hash === url) window.location.reload()
  else window.location.hash = url
}
async function lookup(id: string, op: string, signal: AbortSignal) {
  return apiRequest<Receipt>(base(id) + '/receipt/' + encodeURIComponent(op), {
    signal,
    timeoutMs: 12000,
  })
}

export function RecoverSubmission({ id, tr }: { id: string; tr: Tr }) {
  const [message, set] = useState('')
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const op = sessionStorage.getItem(slot(id))
    if (!op) return
    const ctrl = new AbortController()
    void lookup(id, op, ctrl.signal)
      .then((r) => {
        if (!ctrl.signal.aborted) show(id, r)
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          set(
            tr(
              'Chưa tìm thấy biên nhận. Hãy kiểm tra lại trước khi gửi.',
              'Receipt unavailable. Check again before submitting.',
            ),
          )
      })
    return () => ctrl.abort()
  }, [id, attempt, tr])
  return message ? (
    <Alert
      message={message}
      type="warning"
      action={
        <Button onClick={() => retry((x) => x + 1)}>
          {tr('Kiểm tra lại', 'Check again')}
        </Button>
      }
    />
  ) : null
}

export function SubmitOrder({
  id,
  version,
  prepare,
  disabled,
  orderVersion,
  onPolicyChanged,
  tr,
  lock,
}: {
  id: string
  version: number
  prepare: () => Promise<
    Pick<Command, 'revision' | 'policyConsent'> | undefined
  >
  disabled?: boolean
  orderVersion?: number | null
  onPolicyChanged: () => void
  tr: Tr
  lock: (v: boolean) => void
}) {
  const [enabled, enable] = useState<boolean>()
  const [confirmed, confirm] = useState(false)
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const sending = useRef(false)
  const editing = orderVersion != null
  useEffect(() => {
    const ctrl = new AbortController()
    void orderCapabilities(ctrl.signal)
      .then((c) => enable(c.submit))
      .catch(() => enable(false))
    return () => ctrl.abort()
  }, [])
  async function send() {
    if (sending.current) return
    sending.current = true
    wait(true)
    lock(true)
    fail('')
    const ctrl = new AbortController()
    try {
      const previous = sessionStorage.getItem(slot(id))
      if (previous) {
        try {
          show(id, await lookup(id, previous, ctrl.signal))
          return
        } catch (e) {
          if (!(e instanceof ApiError && e.status === 404)) throw e
        }
      }
      // Only advance the review revision after checking for a previous receipt.
      const checked = await prepare()
      if (!checked) return
      const body: Command = {
        version,
        ...checked,
        orderVersion: orderVersion ?? null,
        confirmChanges: editing && confirmed,
        operationId: crypto.randomUUID(),
      }
      sessionStorage.setItem(slot(id), body.operationId)
      sessionStorage.setItem(lastDraft, id)
      try {
        show(
          id,
          await apiRequest<Receipt>(base(id) + '/submit-v3', {
            method: 'POST',
            body,
            timeoutMs: 30000,
          }),
        )
      } catch (e) {
        if (
          e instanceof ApiError &&
          e.status &&
          e.status >= 400 &&
          e.status < 500 &&
          e.status !== 408
        ) {
          clearOperation(id)
          if (e.code === 'ORDER_POLICY_CHANGED') {
            onPolicyChanged()
            return
          }
          fail(
            tr(
              'Không thể gửi. Tải lại và rà soát phiên bản hoặc quyền chỉnh sửa.',
              'Reload and review the latest version and edit permissions.',
            ),
          )
          return
        }
        show(id, await lookup(id, body.operationId, ctrl.signal))
      }
    } catch {
      fail(
        tr(
          'Chưa xác định kết quả. Thử lại để kiểm tra biên nhận trước khi gửi lại.',
          'Outcome unknown. Retry to check the receipt first.',
        ),
      )
    } finally {
      lock(false)
      wait(false)
      sending.current = false
    }
  }
  if (enabled === false)
    return (
      <Alert
        type="warning"
        message={tr(
          'Hiện chưa thể gửi yêu cầu. Vui lòng tải lại trang.',
          'Submission unavailable. Please reload the page.',
        )}
      />
    )
  return (
    <div className="od-submit-actions">
      {editing && (
        <label className="od-submit-confirm">
          <input
            type="checkbox"
            checked={confirmed}
            disabled={busy}
            onChange={(e) => confirm(e.target.checked)}
          />{' '}
          {tr(
            'Tôi xác nhận thay đổi phạm vi và thông tin đơn đang chờ.',
            'I confirm the revised scope and order details.',
          )}
        </label>
      )}
      {error && (
        <Alert
          className="od-submit-alert"
          type="warning"
          showIcon
          message={error}
        />
      )}
      <Button
        type="primary"
        loading={busy}
        disabled={!enabled || disabled || (editing && !confirmed)}
        onClick={() => void send()}
      >
        {editing
          ? tr('Gửi bản chỉnh sửa', 'Submit revision')
          : tr('Gửi yêu cầu', 'Submit request')}
      </Button>
    </div>
  )
}
