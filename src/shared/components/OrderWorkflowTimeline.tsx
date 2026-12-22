import {
  CheckOutlined,
  CalendarOutlined,
  EditOutlined,
  MessageOutlined,
  CloseOutlined,
  RightOutlined,
} from '@ant-design/icons'
import './CustomerTimeline.css'
import { useEffect, useState } from 'react'
import { Alert, Button, Drawer, Spin, Timeline } from 'antd'
import { apiRequest } from '../api/httpClient'
import { useLanguage } from '../i18n'
import {
  workflowStages,
  type WorkflowStage,
  type WorkflowAction,
} from '../lib/orderWorkflow'
import { ScopeHistory } from './ScopeHistory'

export type WorkflowEvent = {
  sequence: number
  eventType:
    | WorkflowAction
    | 'SUBMITTED'
    | 'CUSTOMER_REVISED'
    | 'VERIFY_CONFIRMATION'
    | 'AUTO_CLOSURE'
    | 'FEASIBILITY_BLOCKED'
    | 'SURVEY_CORRECTED'
    | 'APPOINTMENT_PROPOSE'
    | 'APPOINTMENT_COUNTER'
    | 'APPOINTMENT_OFFLINE'
    | 'APPOINTMENT_CONFIRM'
    | `APPOINTMENT_${'RESCHEDULE' | 'DEPART' | 'START' | 'WITHDRAW' | 'DECLINE' | 'CANCEL' | 'NO_SHOW' | 'INACCESSIBLE' | 'PARTIAL'}`
    | `INTAKE_${'OFFER' | 'ACCEPT' | 'DECLINE' | 'WITHDRAW' | 'OVERRIDE' | 'CLARIFY' | 'DUPLICATE'}`
  occurredAt: string
  stage: WorkflowStage
  status: string
  scopeRevisionId: string
  checklistRevision: number
}

const titles: Record<WorkflowEvent['eventType'], [string, string]> = {
  SUBMITTED: ['Đã gửi đơn', 'Order submitted'],
  AUTO_CLOSURE: [
    'Đã đóng do quá hạn phản hồi đề xuất',
    'Closed after proposal response timeout',
  ],
  SURVEY_CORRECTED: [
    'Đã hiệu chỉnh biên bản khảo sát',
    'Survey report corrected',
  ],
  APPOINTMENT_RESCHEDULE: [
    'Đã đề nghị đổi lịch khảo sát',
    'Visit change requested',
  ],
  APPOINTMENT_DEPART: ['Quản lý đã khởi hành', 'Manager departed'],
  APPOINTMENT_START: ['Bắt đầu khảo sát', 'Survey started'],
  APPOINTMENT_WITHDRAW: ['Đã rút đề xuất lịch', 'Offer withdrawn'],
  APPOINTMENT_DECLINE: ['Đã từ chối đề xuất lịch', 'Offer declined'],
  APPOINTMENT_CANCEL: ['Đã hủy lịch khảo sát', 'Visit cancelled'],
  APPOINTMENT_NO_SHOW: ['Đã ghi nhận vắng mặt', 'No-show reported'],
  APPOINTMENT_INACCESSIBLE: [
    'Không thể tiếp cận hiện trường',
    'Site inaccessible',
  ],
  APPOINTMENT_PARTIAL: ['Đã khảo sát một phần', 'Partial visit recorded'],
  APPOINTMENT_PROPOSE: ['Đã đề xuất lịch khảo sát', 'Survey slots proposed'],
  APPOINTMENT_COUNTER: ['Đã đề xuất giờ khác', 'Alternative slots proposed'],
  APPOINTMENT_OFFLINE: [
    'Đã ghi nhận lịch hẹn ngoài hệ thống',
    'Offline visit agreement recorded',
  ],
  APPOINTMENT_CONFIRM: ['Đã xác nhận lịch khảo sát', 'Visit confirmed'],
  FEASIBILITY_BLOCKED: [
    'Còn điều kiện cần xử lý',
    'Feasibility follow-up needed',
  ],
  INTAKE_OFFER: ['Đã đề nghị bàn giao', 'Transfer offered'],
  INTAKE_ACCEPT: ['Đã nhận bàn giao', 'Transfer accepted'],
  INTAKE_DECLINE: ['Đã từ chối bàn giao', 'Transfer declined'],
  INTAKE_WITHDRAW: ['Đã rút đề nghị bàn giao', 'Transfer withdrawn'],
  INTAKE_OVERRIDE: ['Đã điều chuyển quản lý', 'Manager reassigned'],
  INTAKE_CLARIFY: ['Đã ghi nhận điểm cần làm rõ', 'Clarification noted'],
  INTAKE_DUPLICATE: ['Ghi nhận đơn nghi trùng', 'Possible duplicate noted'],
  CUSTOMER_REVISED: [
    'Khách hàng đã chỉnh sửa đơn',
    'Customer revised the order',
  ],
  CLAIM: ['Quản lý đã tiếp nhận đơn', 'Order claimed'],
  ASSIGN: ['Đã phân công quản lý', 'Manager assigned'],
  COMPLETE_INITIAL: ['Đã kiểm tra sơ bộ', 'Initial review completed'],
  REQUIRE_SURVEY: ['Cần khảo sát hiện trường', 'Site survey required'],
  WAIVE_SURVEY: ['Đã miễn khảo sát', 'Survey waived'],
  REUSE_SURVEY: ['Đã dùng lại kết quả khảo sát', 'Survey reused'],
  COMPLETE_SURVEY: ['Đã hoàn tất khảo sát', 'Survey completed'],
  SEND_PROPOSAL: ['Đã gửi đề xuất', 'Proposal sent'],
  WITHDRAW_PROPOSAL: ['Đã rút đề xuất', 'Proposal withdrawn'],
  INHERIT_CONFIRMATION: [
    'Đã giữ phạm vi xác nhận trước đó',
    'Previous scope retained',
  ],
  REQUEST_INFO: ['Đã yêu cầu bổ sung thông tin', 'Information requested'],
  RESPOND: ['Khách hàng đã bổ sung thông tin', 'Information submitted'],
  WITHDRAW_INFO: ['Đã thu hồi yêu cầu bổ sung', 'Request withdrawn'],
  ACCEPT_PROPOSAL: ['Khách hàng đã đồng ý đề xuất', 'Proposal accepted'],
  VERIFY_CONFIRMATION: [
    'Quản trị viên đã xác minh bản ký trực tiếp',
    'Signed scope verified by administrator',
  ],
  REQUEST_CHANGES: ['Khách hàng đã yêu cầu chỉnh sửa', 'Changes requested'],
  COMPLETE_REVIEW: ['Đã hoàn tất xem xét', 'Review completed'],
  REASSESS: ['Đã chuyển đánh giá lại', 'Reassessment requested'],
  REJECT: ['Đã từ chối đơn', 'Order rejected'],
  CANCEL: ['Đã hủy đơn', 'Order cancelled'],
}

function eventMarker(type: WorkflowEvent['eventType']) {
  if (
    [
      'CANCEL',
      'REJECT',
      'AUTO_CLOSURE',
      'APPOINTMENT_CANCEL',
      'APPOINTMENT_DECLINE',
    ].includes(type)
  )
    return (
      <span className="oct-stop">
        <CloseOutlined />
      </span>
    )
  if (
    [
      'REQUEST_INFO',
      'REQUEST_CHANGES',
      'SEND_PROPOSAL',
      'FEASIBILITY_BLOCKED',
    ].includes(type)
  )
    return (
      <span className="oct-message">
        <MessageOutlined />
      </span>
    )
  if (type.startsWith('APPOINTMENT_') || type.includes('SURVEY'))
    return (
      <span className="oct-visit">
        <CalendarOutlined />
      </span>
    )
  if (type === 'CUSTOMER_REVISED')
    return (
      <span className="oct-edit">
        <EditOutlined />
      </span>
    )
  return (
    <span className="oct-done">
      <CheckOutlined />
    </span>
  )
}

function CustomerEvents({
  rows,
  select,
  vi,
}: {
  rows: WorkflowEvent[]
  select: (row: WorkflowEvent) => void
  vi: boolean
}) {
  const i = vi ? 0 : 1
  const format = new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Asia/Ho_Chi_Minh',
  })
  return (
    <ol
      className="oct-events"
      aria-label={vi ? 'Các mốc xử lý' : 'Order updates'}
    >
      {rows.map((row, index) => {
        const label =
          titles[row.eventType]?.[i] ??
          workflowStages[row.stage]?.[i] ??
          (vi ? 'Đã cập nhật đơn' : 'Order updated')
        return (
          <li key={row.sequence}>
            <div aria-hidden="true" className="oct-icon">
              {eventMarker(row.eventType)}
            </div>
            <div className="oct-entry">
              <div>
                <div className="oct-heading">
                  <strong>{label}</strong>
                  {index === 0 && <small>{vi ? 'Mới nhất' : 'Latest'}</small>}
                </div>
                <time dateTime={row.occurredAt}>
                  {format.format(new Date(row.occurredAt))} ·{' '}
                  {vi ? 'Giờ Việt Nam' : 'Vietnam time'}
                </time>
              </div>
              {row.scopeRevisionId && row.checklistRevision > 0 && (
                <Button type="link" onClick={() => select(row)}>
                  {vi ? 'Xem chi tiết' : 'View details'}
                  <RightOutlined />
                </Button>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

export function OrderWorkflowTimeline({
  order,
  renderScope,
}: {
  order: string
  renderScope?: (event: WorkflowEvent) => import('react').ReactNode
}) {
  const { lang } = useLanguage()
  const vi = lang === 'vi'
  const i = vi ? 0 : 1
  const [open, setOpen] = useState(!!renderScope)
  const [rows, setRows] = useState<WorkflowEvent[]>([])
  const [before, setBefore] = useState<number>()
  const [more, setMore] = useState(false)
  const [failed, fail] = useState(false)
  const [busy, setBusy] = useState(!!renderScope)
  const [attempt, retry] = useState(0)
  const [selected, select] = useState<WorkflowEvent>()
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    const path = '/api/orders/' + encodeURIComponent(order) + '/workflow-events'
    apiRequest<WorkflowEvent[]>(path, {
      signal: controller.signal,
      query: { before },
    })
      .then((page) => {
        if (controller.signal.aborted) return
        if (!Array.isArray(page)) throw new Error()
        setRows((previous) => (before ? previous.concat(page) : page))
        setMore(page.length === 30)
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          fail(true)
          setRows([])
          select(undefined)
          setMore(false)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false)
      })
    return () => controller.abort()
  }, [order, open, before, attempt])
  function start() {
    setBefore(undefined)
    setBusy(true)
    fail(false)
    retry((n) => n + 1)
  }
  return (
    <section>
      {!renderScope && (
        <Button
          aria-expanded={open}
          onClick={() => {
            setOpen(!open)
            setRows([])
            select(undefined)
            setMore(false)
            if (!open) start()
          }}
        >
          {vi ? 'Lịch sử xử lý đơn' : 'Order history'}
        </Button>
      )}
      {open && (
        <div style={{ paddingTop: 16 }}>
          {failed ? (
            <Alert
              type="warning"
              message={vi ? 'Không tải được lịch sử.' : 'History unavailable.'}
              action={
                <Button onClick={start}>{vi ? 'Thử lại' : 'Retry'}</Button>
              }
            />
          ) : renderScope ? (
            <CustomerEvents rows={rows} vi={vi} select={select} />
          ) : (
            <Timeline
              items={rows.map((row) => ({
                key: row.sequence,
                children: (
                  <div>
                    <strong>
                      {titles[row.eventType]?.[i] ??
                        workflowStages[row.stage]?.[i]}
                    </strong>
                    <div>
                      <time dateTime={row.occurredAt}>
                        {new Date(row.occurredAt).toLocaleString(
                          vi ? 'vi-VN' : 'en-GB',
                        )}
                      </time>
                    </div>
                    <Button
                      type="link"
                      style={{ padding: 0 }}
                      onClick={() => select(row)}
                    >
                      {vi ? 'Xem phạm vi' : 'View scope'} · Checklist V
                      {row.checklistRevision}
                    </Button>
                  </div>
                ),
              }))}
            />
          )}
          {busy ? (
            <Spin />
          ) : more ? (
            <Button
              onClick={() => {
                setBusy(true)
                setBefore(rows.at(-1)?.sequence)
              }}
            >
              {vi ? 'Xem thêm' : 'Load more'}
            </Button>
          ) : (
            !failed &&
            !rows.length &&
            (vi ? 'Chưa có sự kiện.' : 'No events yet.')
          )}
        </div>
      )}
      {selected && (
        <Drawer
          open
          width={680}
          title={
            renderScope ? (
              <div>
                {titles[selected.eventType]?.[i] ??
                  workflowStages[selected.stage]?.[i]}
                <div className="oct-caption">
                  {vi
                    ? 'Nội dung đơn tại thời điểm này'
                    : 'Order details at this time'}
                </div>
              </div>
            ) : (
              (vi ? 'Phạm vi tại thời điểm xử lý' : 'Scope at event time') +
              ' · Checklist V' +
              selected.checklistRevision
            )
          }
          onClose={() => select(undefined)}
        >
          {renderScope ? (
            renderScope(selected)
          ) : (
            <ScopeHistory
              key={selected.scopeRevisionId}
              order={order}
              current={selected.scopeRevisionId}
              pinned
            />
          )}
        </Drawer>
      )}
    </section>
  )
}
