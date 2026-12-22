import { useEffect, useState } from 'react'
import { Alert, Button, Card, Space } from 'antd'
import { useLanguage } from '../i18n'
import { apiRequest } from '../api/httpClient'

type Time = { starts_at: string; ends_at: string }
export const visitActions: Record<string, [string, string]> = {
  RESCHEDULE: ['Đề nghị đổi lịch', 'Request a new time'],
  WITHDRAW: ['Rút đề xuất', 'Withdraw offer'],
  DECLINE: ['Từ chối đề xuất', 'Decline offer'],
  CANCEL: ['Hủy lịch khảo sát', 'Cancel visit'],
  DEPART: ['Đã khởi hành', 'On the way'],
  START: ['Bắt đầu khảo sát', 'Start visit'],
  NO_SHOW: ['Ghi nhận vắng mặt', 'Report no-show'],
  INACCESSIBLE: ['Không thể tiếp cận', 'Site inaccessible'],
  PARTIAL: ['Khảo sát một phần', 'Partial survey'],
  REPLACED: ['Đã thay thế', 'Replaced'],
  EXPIRED: ['Đã hết hạn', 'Expired'],
}
type Visit = {
  id: string
  start: string
  end: string
  departed?: string
  started?: string
  contact: string
  location: string
  instructions: string
}
type Calendar = {
  reviewExpired?: boolean
  booking?: Visit
  history?: ({
    id: string
    outcome: string
    closed_at: string
    close_reason?: string
    location: string
    started_at?: string
    departed_at?: string
  } & Partial<Time>)[]
  targets?: {
    application_id: string
    completed_on?: string
    label: string
    name_vi?: string
    name_en?: string
  }[]
  caseId: string
  workflowVersion: number
  manager: boolean
  travelMinutes: number
  appointment?: {
    id: string
    status: 'OPEN' | 'CONFIRMED'
    change_reason?: string
    mine: boolean
    expired: boolean
    contact: string
    location: string
    instructions: string
    expires_at: string
  }
  slots: (Time & { position: number; chosen: boolean })[]
  busy: (Time & { kind: 'HARD' | 'SOFT' })[]
}
type Policy = {
  version: number
  ageDays: number
  coverage: number
  travelMinutes: number
  waiver: boolean
}
const base = '/api/order-surveys/'
const format = (iso: string, i: number) =>
  new Date(iso).toLocaleString(i ? 'en-GB' : 'vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
    timeStyle: 'short',
  })
const local = (v: FormDataEntryValue | null) =>
  v ? String(v) + ':00+07:00' : undefined

export function SurveyPolicy() {
  const { lang } = useLanguage()
  const i = lang === 'vi' ? 0 : 1
  const [policy, set] = useState<Policy>()
  const [error, fail] = useState(false)
  const [busy, wait] = useState(false)
  const url = base + 'policy'
  async function load() {
    wait(true)
    try {
      set(await apiRequest<Policy>(url))
      fail(false)
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  async function save(f: FormData) {
    if (!policy) return
    wait(true)
    try {
      set(
        await apiRequest<Policy>(url, {
          method: 'POST',
          body: {
            version: policy.version,
            coverage: Number(f.get('coverage')),
            ageDays: Number(f.get('age')),
            travelMinutes: Number(f.get('travel')),
            waiver: f.has('waiver'),
          },
        }),
      )
      fail(false)
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  return (
    <Card
      title={['Quy tắc khảo sát', 'Survey policy'][i]}
      extra={
        <Button loading={busy} onClick={() => void load()}>
          {['Tải cấu hình', 'Load policy'][i]}
        </Button>
      }
    >
      {error && (
        <Alert
          type="warning"
          message={
            [
              'Kiểm tra quyền và tải lại cấu hình.',
              'Check access and reload policy.',
            ][i]
          }
        />
      )}
      {policy && (
        <form
          key={policy.version}
          onSubmit={(e) => {
            e.preventDefault()
            void save(new FormData(e.currentTarget))
          }}
        >
          <Space wrap>
            <label>
              {['Độ phủ tối thiểu (%)', 'Minimum coverage (%)'][i]}{' '}
              <input
                name="coverage"
                type="number"
                required
                min={80}
                max={100}
                defaultValue={policy.coverage}
              />
            </label>
            <label>
              {['Tuổi biên bản (ngày)', 'Report age (days)'][i]}{' '}
              <input
                name="age"
                type="number"
                required
                min={1}
                max={365}
                defaultValue={policy.ageDays}
              />
            </label>
            <label>
              {['Di chuyển (phút)', 'Travel (minutes)'][i]}{' '}
              <input
                name="travel"
                type="number"
                required
                min={0}
                max={180}
                defaultValue={policy.travelMinutes}
              />
            </label>
            <label>
              <input
                type="checkbox"
                name="waiver"
                defaultChecked={policy.waiver}
              />{' '}
              {['Cho phép miễn khi trùng khớp', 'Allow exact-match waivers'][i]}
            </label>
            <Button loading={busy} htmlType="submit" type="primary">
              {['Lưu', 'Save'][i]}
            </Button>{' '}
            v{policy.version}
          </Space>
        </form>
      )}
    </Card>
  )
}

export function SurveyCalendar({ id }: { id: string }) {
  const { lang } = useLanguage()
  const i = lang === 'vi' ? 0 : 1
  const t = (vi: string, en: string) => [vi, en][i]
  const [data, set] = useState<Calendar>()
  const [count, resize] = useState(1)
  const [offline, record] = useState(false)
  const [error, fail] = useState(false)
  const [busy, wait] = useState(false)
  const [refresh, reload] = useState(0)
  const url = base + encodeURIComponent(id) + '/calendar'
  useEffect(() => {
    const c = new AbortController()
    void apiRequest<Calendar>(url, { signal: c.signal })
      .then((v) => {
        if (!c.signal.aborted) set(v)
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true)
      })
    return () => c.abort()
  }, [url, refresh])
  const [mode, select] = useState('')
  const [reason, note] = useState('')
  const [done, mark] = useState<string[]>([])
  function reset() {
    select('')
    note('')
    mark([])
    record(false)
    resize(1)
  }
  const a = data?.appointment
  const b = data?.booking
  const [now, tick] = useState(() => Date.now())
  useEffect(() => {
    if (!b) return
    const timer = window.setInterval(() => tick(Date.now()), 15000)
    return () => window.clearInterval(timer)
  }, [b])
  const valid = !data?.reviewExpired
  const open = a?.status === 'OPEN' && !a.expired
  const rescheduling = mode === 'RESCHEDULE'
  const remaining = data?.targets?.filter((v) => !v.completed_on) ?? []
  const pending = b && open
  const last = data?.history?.[0]
  const options: string[] = []
  if (open) options.push(a.mine ? 'WITHDRAW' : 'DECLINE')
  if (b) {
    const before = now < Date.parse(b.start)
    const active = now < Date.parse(b.end)
    if (valid && !open && before && !b.departed && !b.started)
      options.push('RESCHEDULE')
    if (!b.started && (before || (b.departed && active))) options.push('CANCEL')
    if (!before && !b.started) options.push('NO_SHOW')
    if (data.manager) {
      if (valid && active && !b.departed && !b.started) options.push('DEPART')
      if (valid && !before && active && !b.started) options.push('START')
      if (b.departed || !before) options.push('INACCESSIBLE')
      if (b.started && remaining.length > 1) options.push('PARTIAL')
    }
  }
  const confirmed = a?.status === 'CONFIRMED'
  const answer = valid && a && !a.mine && !a.expired && !confirmed
  async function send(form?: FormData, position?: number, operation?: string) {
    if (!data || busy) return
    wait(true)
    try {
      const details = form
        ? {
            contact: form.get('contact'),
            instructions: form.get('instructions'),
            location: form.get('location'),
            expiresAt: offline ? undefined : local(form.get('deadline')),
            evidence: offline ? form.get('evidence') : undefined,
            slots: Array.from({ length: offline ? 1 : count }, (_, n) => ({
              start: local(form.get('start' + n)),
              end: local(form.get('end' + n)),
            })),
          }
        : {}
      await apiRequest(url, {
        method: 'POST',
        body: {
          caseId: data.caseId,
          workflowVersion: data.workflowVersion,
          appointment:
            operation && !['WITHDRAW', 'DECLINE'].includes(operation)
              ? b?.id
              : a?.id,
          reason:
            operation || (rescheduling && form)
              ? reason.trim() || undefined
              : undefined,
          completed: operation === 'PARTIAL' ? done : undefined,
          operation: crypto.randomUUID(),
          action:
            operation ??
            (position
              ? 'CONFIRM'
              : offline
                ? 'OFFLINE'
                : answer
                  ? 'COUNTER'
                  : rescheduling
                    ? 'RESCHEDULE'
                    : 'PROPOSE'),
          position,
          ...details,
        },
      })
      set(undefined)
      reset()
      fail(false)
      reload((k) => k + 1)
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  const range = (s: Time) =>
    format(s.starts_at, i) + ' – ' + format(s.ends_at, i)
  return (
    <Card
      size="small"
      title={t('Lịch khảo sát · GMT+7', 'Site survey · GMT+7')}
      extra={
        <Button
          disabled={busy}
          onClick={() => {
            reset()
            fail(false)
            set(undefined)
            reload((x) => x + 1)
          }}
        >
          {t('Tải lại', 'Reload')}
        </Button>
      }
    >
      {error && (
        <Alert
          type="warning"
          message={t(
            'Kiểm tra thời hạn, thứ tự khung giờ và lịch bận. Tải lại nếu đơn đã thay đổi.',
            'Check expiry, slot order and availability. Reload if the order changed.',
          )}
        />
      )}
      {data && (
        <>
          {!valid && (
            <Alert
              type="warning"
              showIcon
              message={t(
                'Đánh giá khu vực đã hết hạn. Cần kiểm tra lại trước khi đặt lịch hoặc bắt đầu khảo sát.',
                'Area review expired. Recheck before booking or starting the visit.',
              )}
            />
          )}
          {data.manager && (
            <details>
              <summary>
                {t('Lịch của tôi · di chuyển', 'My calendar · travel')}{' '}
                {data.travelMinutes} {t('phút', 'min')}
              </summary>
              {data.busy.map((s, n) => (
                <p key={n}>
                  {s.kind === 'HARD'
                    ? t('Đã chốt', 'Booked')
                    : t('Giữ tạm', 'Tentative')}{' '}
                  · {range(s)}
                  {s.kind === 'HARD' && data.travelMinutes > 0 && (
                    <>
                      {' '}
                      · {t('Kết thúc di chuyển lúc', 'Travel ends at')}{' '}
                      {format(
                        new Date(
                          Date.parse(s.ends_at) + data.travelMinutes * 60000,
                        ).toISOString(),
                        i,
                      )}
                    </>
                  )}
                </p>
              ))}
            </details>
          )}
          {pending && (
            <Alert
              type="warning"
              showIcon
              message={t(
                'Lịch cũ vẫn có hiệu lực đến khi hai bên xác nhận giờ mới.',
                'Original booking remains until the new time is confirmed.',
              )}
              description={
                <>
                  <strong>{t('Lịch hiện tại', 'Current visit')}</strong> ·{' '}
                  {format(b.start, i)} – {format(b.end, i)} · {b.location}
                  <p>{a.change_reason}</p>
                  <strong>{t('Giờ đề xuất', 'Proposed time')}</strong>
                </>
              }
            />
          )}
          {b?.departed && (
            <Alert
              showIcon
              type="info"
              message={
                t('Quản lý đã khởi hành', 'Manager on the way') +
                ' · ' +
                format(b.departed, i)
              }
            />
          )}
          {b?.started && (
            <Alert
              type="info"
              message={
                t('Đang khảo sát', 'Visit in progress') +
                ' · ' +
                format(b.started, i)
              }
            />
          )}
          {!b && last && (
            <Alert
              showIcon
              type="warning"
              message={visitActions[last.outcome]?.[i]}
              description={last.close_reason}
            />
          )}
          {a ? (
            <section>
              <p>
                <strong>
                  {confirmed
                    ? t('Đã xác nhận lịch', 'Visit confirmed')
                    : a.expired
                      ? t('Đề xuất hết hiệu lực', 'Offer expired')
                      : a.mine
                        ? t('Chờ phản hồi', 'Awaiting response')
                        : t(
                            'Chọn lịch hoặc đề xuất giờ khác',
                            'Choose a slot or counter',
                          )}
                </strong>
              </p>
              <p>
                {a.contact} · {a.location}
                <br />
                {a.instructions}
              </p>
              {!confirmed && (
                <p>
                  {t('Hạn phản hồi', 'Respond by')} {format(a.expires_at, i)}
                </p>
              )}
              {data.slots
                .filter((s) => !confirmed || s.chosen)
                .map((s) => (
                  <p key={s.position}>
                    {range(s)}{' '}
                    {answer && (
                      <Button
                        disabled={busy}
                        onClick={() => void send(undefined, s.position)}
                      >
                        {t('Chọn giờ', 'Select')} {s.position}
                      </Button>
                    )}
                  </p>
                ))}
              {confirmed && (
                <small>
                  {t(
                    'Phạm vi đơn vẫn cần xác nhận riêng.',
                    'Order scope still requires separate confirmation.',
                  )}
                </small>
              )}
            </section>
          ) : (
            <p>{t('Chưa có lịch đề xuất.', 'No proposed slots yet.')}</p>
          )}
          {b && a?.expired && (
            <p>
              {t('Giữ lịch cũ', 'Original visit retained')} ·{' '}
              {format(b.start, i)} – {format(b.end, i)} · {b.location}
            </p>
          )}
          {data.targets?.some((x) => x.completed_on) && (
            <section>
              <strong>{t('Tiến độ khảo sát', 'Survey progress')}</strong>
              {data.targets.map((x) => (
                <p key={x.application_id}>
                  {x.completed_on
                    ? t('Đã thực hiện', 'Visited')
                    : t('Cần khảo sát', 'Pending')}{' '}
                  · {x.label} ·{' '}
                  {(i ? x.name_en : x.name_vi) || x.application_id.slice(0, 8)}
                </p>
              ))}
            </section>
          )}
          {!!data.history?.length && (
            <details>
              <summary>{t('Lịch sử hẹn', 'Visit history')}</summary>
              {data.history.map((h) => (
                <p key={h.id}>
                  <strong>{visitActions[h.outcome]?.[i]}</strong> ·{' '}
                  {format(h.closed_at, i)}
                  <br />
                  {h.starts_at && h.ends_at && (
                    <>
                      {format(h.starts_at, i)} – {format(h.ends_at, i)} ·{' '}
                    </>
                  )}
                  {h.location}
                  <br />
                  {h.departed_at && (
                    <>
                      {t('Khởi hành', 'Departed')} {format(h.departed_at, i)}
                      <br />
                    </>
                  )}
                  {h.started_at && (
                    <>
                      {t('Bắt đầu', 'Started')} {format(h.started_at, i)}
                      <br />
                    </>
                  )}
                  {h.close_reason}
                </p>
              ))}
            </details>
          )}
          {options.length > 0 && (
            <section style={{ marginBlock: 14 }}>
              <Space wrap>
                {options.map((k) => (
                  <Button
                    key={k}
                    disabled={busy}
                    type={mode === k ? 'primary' : 'default'}
                    danger={k === 'CANCEL'}
                    onClick={() => {
                      reset()
                      select(mode === k ? '' : k)
                    }}
                  >
                    {visitActions[k][i]}
                  </Button>
                ))}
              </Space>
              {mode && (
                <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
                  {mode === 'CANCEL' && (
                    <Alert
                      type="warning"
                      message={t(
                        'Chỉ hủy lịch hẹn. Đơn vẫn ở bước khảo sát.',
                        'The order remains in survey after cancellation.',
                      )}
                    />
                  )}
                  {!['DEPART', 'START'].includes(mode) && (
                    <label>
                      {t(
                        'Lý do chia sẻ với bên còn lại',
                        'Reason shared with the other party',
                      )}
                      <textarea
                        className="ant-input"
                        maxLength={500}
                        value={reason}
                        onChange={(e) => note(e.target.value)}
                      />
                    </label>
                  )}
                  {mode === 'PARTIAL' && (
                    <>
                      <strong>
                        {t(
                          'Chọn phần đã thực hiện, để lại ít nhất một mục',
                          'Select completed services and leave at least one pending',
                        )}
                      </strong>
                      {remaining.map((x) => (
                        <label key={x.application_id}>
                          <input
                            type="checkbox"
                            checked={done.includes(x.application_id)}
                            onChange={(e) =>
                              mark(
                                e.target.checked
                                  ? [...done, x.application_id]
                                  : done.filter((y) => y !== x.application_id),
                              )
                            }
                          />{' '}
                          {x.label} ·{' '}
                          {(i ? x.name_en : x.name_vi) ||
                            x.application_id.slice(0, 8)}
                        </label>
                      ))}
                    </>
                  )}
                  {!rescheduling && (
                    <Button
                      disabled={
                        busy ||
                        (!reason.trim() &&
                          !['DEPART', 'START'].includes(mode)) ||
                        (mode === 'PARTIAL' &&
                          (!done.length || done.length === remaining.length))
                      }
                      type="primary"
                      danger={mode === 'CANCEL'}
                      onClick={() => void send(undefined, undefined, mode)}
                    >
                      {t('Xác nhận thao tác', 'Confirm action')}
                    </Button>
                  )}
                </div>
              )}
            </section>
          )}
          {valid && !b && !confirmed && data.manager && !mode && (
            <label>
              <input
                type="checkbox"
                checked={offline}
                onChange={(e) => record(e.target.checked)}
              />{' '}
              {t(
                'Ghi nhận thỏa thuận ngoài hệ thống',
                'Record offline agreement',
              )}
            </label>
          )}
          {valid &&
            (rescheduling ||
              (!mode &&
                !confirmed &&
                (answer ||
                  (!b && data.manager && (!a || a.expired || offline))))) && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void send(new FormData(e.currentTarget))
                }}
              >
                <fieldset
                  disabled={busy}
                  style={{
                    display: 'grid',
                    gap: 10,
                    border: 0,
                    padding: '12px 0',
                    minWidth: 0,
                  }}
                >
                  <label>
                    {t('Người gặp', 'Contact')}{' '}
                    <input
                      className="ant-input"
                      name="contact"
                      required
                      maxLength={150}
                      defaultValue={a?.contact}
                    />
                  </label>
                  <label>
                    {t('Điểm hẹn', 'Meeting point')}{' '}
                    <input
                      className="ant-input"
                      name="location"
                      required
                      maxLength={300}
                      defaultValue={a?.location}
                    />
                  </label>
                  <label>
                    {t('Hướng dẫn tiếp cận', 'Access instructions')}{' '}
                    <textarea
                      className="ant-input"
                      name="instructions"
                      maxLength={500}
                      defaultValue={a?.instructions}
                    />
                  </label>
                  {offline ? (
                    <label>
                      {t('Căn cứ thỏa thuận', 'Agreement evidence')}{' '}
                      <input name="evidence" required maxLength={500} />
                    </label>
                  ) : (
                    <>
                      <label>
                        {t('Hạn phản hồi', 'Respond by')}{' '}
                        <input type="datetime-local" name="deadline" required />
                      </label>
                      <label>
                        {t('Số khung giờ', 'Slot count')}{' '}
                        <select
                          value={count}
                          onChange={(e) => resize(Number(e.target.value))}
                        >
                          {[1, 2, 3].map((n) => (
                            <option key={n}>{n}</option>
                          ))}
                        </select>
                      </label>
                    </>
                  )}
                  {Array.from({ length: offline ? 1 : count }, (_, n) => (
                    <Space key={n} wrap>
                      <label>
                        {t('Từ', 'Start')} {n + 1}{' '}
                        <input
                          name={'start' + n}
                          type="datetime-local"
                          required
                        />
                      </label>
                      <label>
                        {t('Đến', 'End')} {n + 1}{' '}
                        <input
                          name={'end' + n}
                          type="datetime-local"
                          required
                        />
                      </label>
                    </Space>
                  ))}
                  <Button
                    type="primary"
                    htmlType="submit"
                    disabled={rescheduling && !reason.trim()}
                    loading={busy}
                  >
                    {rescheduling
                      ? t('Gửi yêu cầu đổi lịch', 'Send change request')
                      : offline
                        ? t('Ghi nhận lịch đã chốt', 'Record booking')
                        : answer
                          ? t('Đề xuất giờ khác', 'Send counteroffer')
                          : last?.outcome === 'PARTIAL'
                            ? t('Hẹn khảo sát bổ sung', 'Schedule follow-up')
                            : t('Gửi đề xuất lịch', 'Propose slots')}
                  </Button>
                </fieldset>
              </form>
            )}
        </>
      )}
    </Card>
  )
}
