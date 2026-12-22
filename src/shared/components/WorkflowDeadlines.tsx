import { useState } from 'react'
import { Alert, Button, Modal, Space, Tag } from 'antd'
import { apiRequest } from '../api/httpClient'
import { useLanguage } from '../i18n'
import {
  CalendarSummary,
  StageAllowance,
  type CalendarPolicy,
} from './WorkCalendar'
type Clock = {
  stage?: string
  scheduledMinutes?: number
  calendarRevision?: number
  availableCalendar?: CalendarPolicy
  overdue?: boolean
  workflow: number
  revision: number
  responsible: string
  due?: string
  review?: string
  pending: boolean
  milestone?: string
  reason?: string
  seconds: number
  customer: boolean
}
type Row = {
  internal?: boolean
  order_id: string
  order_code: string
  due_at?: string
  responsible: string
  milestone: string
  review_at?: string
}
const labels: Record<string, string[]> = {
  CUSTOMER: ['Khách hàng', 'Customer'],
  MANAGER: ['Quản lý', 'Manager'],
  ADMIN: ['Quản trị', 'Admin'],
  DUE_SOON: ['Sắp hạn', 'Due soon'],
  OVERDUE: ['Quá hạn', 'Overdue'],
  REVIEW_HOLD: ['Cần rà soát tạm dừng', 'Hold review'],
  UNASSIGNED: ['Chưa phân công', 'Unassigned'],
  EXTENSION: ['Chờ duyệt gia hạn', 'Extension pending'],
  FAILED_DELIVERY: ['Gửi thông báo lỗi', 'Delivery failed'],
  TRANSFER: ['Bàn giao chậm', 'Transfer pending'],
  ESCALATED: ['Quá hạn cần Admin xử lý', 'Escalated to admin'],
  INACTIVE_MANAGER: [
    'Người phụ trách không còn quyền',
    'Assignee no longer authorized',
  ],
  WORKFLOW_MISMATCH: ['Trạng thái lệch lịch sử', 'Workflow history mismatch'],
  MISSING_REQUEST: ['Thiếu yêu cầu phản hồi', 'Missing response request'],
  REQUEST: ['Xin gia hạn', 'Request extension'],
  EXTEND: ['Cập nhật hạn', 'Set deadline'],
  DECLINE: ['Từ chối gia hạn', 'Decline extension'],
  HOLD: ['Tạm dừng tính giờ', 'Pause clock'],
  RESUME: ['Tiếp tục tính giờ', 'Resume clock'],
}
const base = '/api/order-deadlines'
export function WorkflowDeadlines({
  id,
  admin = false,
}: {
  id?: string
  admin?: boolean
}) {
  const { lang } = useLanguage()
  const i = lang === 'vi' ? 0 : 1
  const label = (key: string) => labels[key]?.[i] ?? key
  const t = (vi: string, en: string) => [vi, en][i]
  const format = (date?: string) =>
    date
      ? new Date(date).toLocaleString(lang, { timeZone: 'Asia/Ho_Chi_Minh' }) +
        ' (GMT+7)'
      : '—'
  const [open, toggle] = useState(false)
  const [clock, set] = useState<Clock>()
  const [rows, show] = useState<Row[]>([])
  const [filter, choose] = useState('')
  const [page, go] = useState(0)
  const [busy, wait] = useState(false)
  const [error, fail] = useState(false)
  const [reason, explain] = useState('')
  const [date, pick] = useState('')
  const [working, mode] = useState(false)
  const [minutes, amount] = useState('')
  const byCalendar = working && !!clock?.availableCalendar
  async function load(action?: string, milestone = filter, index = page) {
    wait(true)
    fail(false)
    try {
      if (id) {
        const next = await apiRequest<Clock>(
          base + '/' + encodeURIComponent(id),
          action
            ? {
                method: 'POST',
                body: {
                  workflow: clock?.workflow,
                  revision: clock?.revision,
                  reason,
                  action,
                  ...(byCalendar && action === 'EXTEND'
                    ? {
                        calendarRevision: clock?.availableCalendar?.revision,
                        minutes: Number(minutes),
                      }
                    : {}),
                  date:
                    date &&
                    (action === 'HOLD' || (action === 'EXTEND' && !byCalendar))
                      ? new Date(date + ':00+07:00').toISOString()
                      : null,
                },
              }
            : undefined,
        )
        set(next)
        mode(false)
        amount('')
        explain('')
        pick('')
      } else {
        const query = { ...(milestone ? { milestone } : {}), page: index }
        show(await apiRequest<Row[]>(base, { query }))
        choose(milestone)
        go(index)
      }
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  const actions = clock?.customer
    ? clock.responsible === 'CUSTOMER' &&
      clock.due &&
      !clock.review &&
      !clock.pending
      ? ['REQUEST']
      : []
    : clock?.review
      ? ['RESUME']
      : clock?.pending
        ? ['EXTEND', 'DECLINE']
        : clock?.due
          ? ['HOLD', 'EXTEND']
          : ['EXTEND']
  return (
    <>
      <Button
        onClick={() => {
          toggle(true)
          show([])
          mode(false)
          amount('')
          explain('')
          pick('')
          set(undefined)
          void load(undefined, '', 0)
        }}
      >
        {id
          ? t('Thời hạn', 'Deadline')
          : t('Cảnh báo xử lý', 'Processing alerts')}
      </Button>
      <Modal
        open={open}
        title={t('Theo dõi thời hạn', 'Deadline tracking')}
        onCancel={() => toggle(false)}
        footer={null}
      >
        <div style={{ display: 'grid', gap: 12 }}>
          {error && (
            <Alert
              type="warning"
              message={t(
                'Kiểm tra thời hạn, phiên bản hoặc quyền truy cập.',
                'Check deadline, version and permissions.',
              )}
              action={
                <Button onClick={() => void load()}>
                  {t('Tải lại', 'Reload')}
                </Button>
              }
            />
          )}
          {!id && (
            <>
              <select
                aria-label={t('Loại cảnh báo', 'Alert type')}
                disabled={busy}
                className="ant-input"
                value={filter}
                onChange={(e) => void load(undefined, e.target.value, 0)}
              >
                <option value="">{t('Tất cả', 'All')}</option>
                {[
                  'DUE_SOON',
                  'OVERDUE',
                  'REVIEW_HOLD',
                  'UNASSIGNED',
                  'EXTENSION',
                  'FAILED_DELIVERY',
                  'TRANSFER',
                  ...(admin
                    ? [
                        'INACTIVE_MANAGER',
                        'ESCALATED',
                        'WORKFLOW_MISMATCH',
                        'MISSING_REQUEST',
                      ]
                    : []),
                ].map((m) => (
                  <option key={m} value={m}>
                    {label(m)}
                  </option>
                ))}
              </select>
              {rows
                .filter((r) => !filter || r.milestone === filter)
                .map((r) => (
                  <Space key={r.order_id + '/' + r.milestone} wrap>
                    <strong>{r.order_code || r.order_id}</strong>
                    <Tag>{label(r.milestone)}</Tag>
                    {label(r.responsible)} · {format(r.review_at ?? r.due_at)}{' '}
                    {r.internal && r.milestone !== 'ESCALATED' ? (
                      <Tag color="red">
                        {t('Cần kiểm tra', 'Review needed')}
                      </Tag>
                    ) : (
                      <WorkflowDeadlines id={r.order_id} />
                    )}
                  </Space>
                ))}
              {(page > 0 || rows.length === 100) && (
                <Space>
                  <Button
                    disabled={busy || page === 0}
                    onClick={() => void load(undefined, filter, page - 1)}
                  >
                    {t('Trang trước', 'Previous')}
                  </Button>
                  {page + 1}
                  <Button
                    disabled={busy || rows.length < 100}
                    onClick={() => void load(undefined, filter, page + 1)}
                  >
                    {t('Trang sau', 'Next')}
                  </Button>
                </Space>
              )}
              {!busy && !error && !rows.length && (
                <p>{t('Không có cảnh báo.', 'No alerts.')}</p>
              )}
            </>
          )}
          {clock && (
            <>
              <strong>
                {label(clock.responsible)} · {format(clock.due)}
              </strong>
              {clock.scheduledMinutes && clock.stage && (
                <StageAllowance
                  stage={clock.stage}
                  minutes={clock.scheduledMinutes}
                />
              )}
              {clock.milestone && <Tag>{label(clock.milestone)}</Tag>}
              {clock.review && (
                <p>
                  {t('Tạm dừng, rà soát vào', 'Paused, review on')}{' '}
                  {format(clock.review)}
                </p>
              )}
              {clock.due && (
                <p>
                  {(clock.overdue ?? clock.seconds < 0)
                    ? t('Đã quá hạn', 'Overdue')
                    : t('Còn lại', 'Remaining')}{' '}
                  · {Math.ceil(Math.abs(clock.seconds) / 60)}{' '}
                  {clock.calendarRevision
                    ? t('phút làm việc', 'working minutes') +
                      ' · V' +
                      clock.calendarRevision
                    : t('phút', 'minutes')}
                </p>
              )}
              {clock.reason && <p>{clock.reason}</p>}
              {!!actions.length && (
                <>
                  {!clock.customer &&
                    !clock.review &&
                    clock.availableCalendar && (
                      <>
                        <label>
                          {t('Cách gia hạn', 'Extension mode')}
                          <select
                            disabled={busy}
                            className="ant-input"
                            value={byCalendar ? 'calendar' : 'date'}
                            onChange={(e) =>
                              mode(e.target.value === 'calendar')
                            }
                          >
                            <option value="date">
                              {t(
                                'Chọn hạn cụ thể · tính giờ liên tục',
                                'Fixed deadline · continuous time',
                              )}
                            </option>
                            <option value="calendar">
                              {t('Theo lịch làm việc', 'Working calendar')}
                            </option>
                          </select>
                        </label>
                        {byCalendar && (
                          <>
                            <CalendarSummary policy={clock.availableCalendar} />
                            <label>
                              {t(
                                'Số phút làm việc cộng thêm',
                                'Additional working minutes',
                              )}
                              <input
                                className="ant-input"
                                type="number"
                                min={1}
                                max={14400}
                                value={minutes}
                                onChange={(e) => amount(e.target.value)}
                              />
                            </label>
                            <small>
                              {t(
                                'Cộng từ hạn hiện tại hoặc từ bây giờ nếu chưa có hạn hay đã quá hạn.',
                                'Added from the current deadline, or now if missing or overdue.',
                              )}
                            </small>
                          </>
                        )}
                      </>
                    )}
                  {!clock.customer && !clock.review && !byCalendar && (
                    <label>
                      {t(
                        'Hạn mới hoặc ngày rà soát',
                        'New deadline or review date',
                      )}{' '}
                      (GMT+7){' '}
                      <input
                        type="datetime-local"
                        value={date}
                        onChange={(e) => pick(e.target.value)}
                      />
                    </label>
                  )}
                  <textarea
                    className="ant-input"
                    placeholder={t(
                      'Lý do hiển thị cho hai bên',
                      'Reason visible to both parties',
                    )}
                    value={reason}
                    maxLength={500}
                    onChange={(e) => explain(e.target.value)}
                  />
                  <Space wrap>
                    {actions
                      .filter((action) => !byCalendar || action !== 'HOLD')
                      .map((action) => (
                        <Button
                          key={action}
                          disabled={
                            busy ||
                            !reason.trim() ||
                            (action === 'HOLD' && !date) ||
                            (action === 'EXTEND' &&
                              (byCalendar
                                ? !Number.isInteger(+minutes) ||
                                  +minutes < 1 ||
                                  +minutes > 14400
                                : !date))
                          }
                          onClick={() => void load(action)}
                        >
                          {label(action)}
                        </Button>
                      ))}
                  </Space>
                </>
              )}
            </>
          )}
        </div>
      </Modal>
    </>
  )
}
