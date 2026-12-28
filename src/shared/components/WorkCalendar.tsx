import { useState } from 'react'
import { Alert, Button, Checkbox, Modal, Space, Tag } from 'antd'
import { apiRequest } from '../api/httpClient'
import { useLanguage } from '../i18n'

export type CalendarPolicy = {
  stageMinutes?: Record<string, number>
  revision: number
  enabled: boolean
  weekdays: number[]
  opens: number
  closes: number
  holidays: string[]
}
const stageLabels: Record<string, string[]> = {
  SUBMITTED: ['Tiếp nhận đơn', 'Order intake'],
  INITIAL_REVIEW: ['Kiểm tra sơ bộ', 'Initial review'],
  FEASIBILITY_REVIEW: ['Đánh giá khả thi', 'Feasibility review'],
  SURVEY: ['Khảo sát hiện trường', 'Site survey'],
  SCOPE_PREPARATION: ['Chuẩn bị phương án', 'Scope preparation'],
  SCOPE_CONFIRMATION: ['Kiểm tra trước báo giá', 'Pre-quote review'],
}
export function StageAllowance({
  stage,
  minutes,
}: {
  stage: string
  minutes: number
}) {
  const { lang } = useLanguage()
  const vi = lang === 'vi'
  return (
    <p>
      {stageLabels[stage]?.[vi ? 0 : 1] ?? stage} ·{' '}
      {vi ? 'Hạn ban đầu' : 'Initial allowance'} {minutes}{' '}
      {vi ? 'phút làm việc' : 'working minutes'}
    </p>
  )
}
const url = '/api/order-deadlines/settings/calendar'
const time = (n: number) =>
  [Math.floor(n / 60), n % 60].map((x) => String(x).padStart(2, '0')).join(':')
const minutes = (value: string) => {
  const [h, m] = value.split(':').map(Number)
  return h * 60 + m
}
const days = [
  ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
  ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
]

export function CalendarSummary({ policy }: { policy: CalendarPolicy }) {
  const { lang } = useLanguage()
  const i = lang === 'vi' ? 0 : 1
  return (
    <div style={{ overflowWrap: 'anywhere' }}>
      <strong>
        V{policy.revision} · {time(policy.opens)}–{time(policy.closes)} (GMT+7)
      </strong>
      <div>{policy.weekdays.map((d) => days[i][d - 1]).join(', ')}</div>
      {policy.holidays.length > 0 && (
        <details>
          <summary>
            {i ? 'Days off' : 'Ngày nghỉ'} ({policy.holidays.length})
          </summary>
          {policy.holidays.join(', ')}
        </details>
      )}
    </div>
  )
}

export function WorkCalendar() {
  const { lang } = useLanguage()
  const i = lang === 'vi' ? 0 : 1
  const t = (vi: string, en: string) => (i ? en : vi)
  const [open, toggle] = useState(false)
  const [busy, wait] = useState(false)
  const [failed, fail] = useState(false)
  const [policy, set] = useState<CalendarPolicy>()
  const [day, select] = useState('')
  const [saved, mark] = useState(false)
  async function load(input?: CalendarPolicy) {
    wait(true)
    fail(false)
    mark(false)
    try {
      set(
        await apiRequest<CalendarPolicy>(
          url,
          input ? { method: 'POST', body: input } : undefined,
        ),
      )
      select('')
      mark(!!input)
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  const title = t('Lịch làm việc', 'Working calendar')
  const invalid =
    !policy || !policy.weekdays.length || !(policy.closes - policy.opens >= 60)
  const invalidStage = Object.values(policy?.stageMinutes ?? {}).some(
    (n) => !Number.isInteger(n) || n < 1 || n > 14400,
  )
  function update(value: Partial<CalendarPolicy>) {
    if (policy) set({ ...policy, ...value })
    mark(false)
  }
  return (
    <>
      <Button
        onClick={() => {
          toggle(true)
          set(undefined)
          void load()
        }}
      >
        {title}
      </Button>
      <Modal
        open={open}
        title={title}
        footer={null}
        onCancel={() => toggle(false)}
        closable={!busy}
        keyboard={!busy}
        maskClosable={false}
      >
        <div style={{ display: 'grid', gap: 14 }}>
          {failed && (
            <Alert
              type="error"
              message={t(
                'Kiểm tra quyền hoặc tải lại phiên bản lịch mới nhất.',
                'Check access or reload the latest calendar.',
              )}
              action={
                <Button onClick={() => void load()}>
                  {t('Tải lại', 'Reload')}
                </Button>
              }
            />
          )}
          {policy && (
            <>
              <Alert
                type="info"
                message={t(
                  'Lịch mới áp dụng khi bắt đầu giai đoạn có cấu hình hoặc khi chọn gia hạn theo phút làm việc. Các hạn đã chốt vẫn giữ lịch cũ.',
                  'Newly scheduled stages and working-minute extensions use this calendar. Existing deadlines keep their calendar.',
                )}
              />
              <Checkbox
                disabled={busy}
                checked={policy.enabled}
                onChange={(e) => update({ enabled: e.target.checked })}
              >
                {t(
                  'Cho phép gia hạn theo lịch và đặt hạn tự động',
                  'Allow calendar extensions and automatic deadlines',
                )}{' '}
                · V{policy.revision}
              </Checkbox>
              <Checkbox.Group
                disabled={busy}
                options={days[i].map((label, n) => ({ label, value: n + 1 }))}
                value={policy.weekdays}
                onChange={(v) => update({ weekdays: v.map(Number).sort() })}
              />
              <Space wrap>
                {(['opens', 'closes'] as const).map((key) => (
                  <label key={key}>
                    {key === 'opens'
                      ? t('Bắt đầu', 'Start')
                      : t('Kết thúc', 'End')}{' '}
                    (GMT+7)
                    <input
                      type="time"
                      disabled={busy}
                      className="ant-input"
                      value={
                        Number.isFinite(policy[key]) ? time(policy[key]) : ''
                      }
                      onChange={(e) =>
                        update({ [key]: minutes(e.target.value) })
                      }
                    />
                  </label>
                ))}
              </Space>
              <details>
                <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
                  {t('Hạn tự động theo giai đoạn', 'Automatic stage deadlines')}{' '}
                  ({Object.keys(policy.stageMinutes ?? {}).length}/6)
                </summary>
                <p>
                  {t(
                    'Nhập từ 1 đến 14.400 phút làm việc. Để trống nếu không tự đặt hạn. Hạn phản hồi của khách và lịch hẹn không thay đổi.',
                    'Enter 1 to 14,400 working minutes. Leave blank for no automatic deadline. Customer deadlines and appointments stay unchanged.',
                  )}
                </p>
                {Object.entries(stageLabels).map(([key, names]) => (
                  <label
                    key={key}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 100px',
                      alignItems: 'center',
                      gap: 8,
                      marginBlock: 6,
                    }}
                  >
                    {names[i]}
                    <input
                      type="number"
                      min={1}
                      max={14400}
                      step={1}
                      className="ant-input"
                      placeholder={t('Phút', 'Min')}
                      disabled={busy || !policy.enabled}
                      value={policy.stageMinutes?.[key] ?? ''}
                      onChange={(e) => {
                        const stageMinutes = { ...policy.stageMinutes }
                        if (e.target.value === '') delete stageMinutes[key]
                        else stageMinutes[key] = Number(e.target.value)
                        update({ stageMinutes })
                      }}
                    />
                  </label>
                ))}
              </details>
              {invalidStage && (
                <Alert
                  type="warning"
                  message={t(
                    'Thời hạn phải là số nguyên từ 1 đến 14.400 phút.',
                    'Use whole minutes between 1 and 14,400.',
                  )}
                />
              )}
              {invalid && (
                <Alert
                  type="warning"
                  message={t(
                    'Chọn ít nhất một ngày và ca làm việc từ 60 phút.',
                    'Choose at least one day and a shift of at least 60 minutes.',
                  )}
                />
              )}
              <Space wrap>
                <label>
                  {t('Ngày nghỉ', 'Day off')}{' '}
                  <input
                    className="ant-input"
                    type="date"
                    disabled={busy}
                    value={day}
                    onChange={(e) => select(e.target.value)}
                  />
                </label>
                <Button
                  disabled={
                    busy ||
                    !day ||
                    policy.holidays.includes(day) ||
                    policy.holidays.length >= 366
                  }
                  onClick={() => {
                    update({ holidays: [...policy.holidays, day].sort() })
                    select('')
                  }}
                >
                  {t('Thêm ngày nghỉ', 'Add day off')}
                </Button>
              </Space>
              <div style={{ maxHeight: 140, overflow: 'auto' }}>
                {policy.holidays.map((h) => (
                  <Tag
                    key={h}
                    closable={!busy}
                    onClose={(e) => {
                      e.preventDefault()
                      update({
                        holidays: policy.holidays.filter((x) => x !== h),
                      })
                    }}
                  >
                    {h}
                  </Tag>
                ))}
              </div>
              {saved && (
                <Alert
                  type="success"
                  message={t('Đã lưu lịch', 'Calendar saved')}
                />
              )}
              <Button
                type="primary"
                disabled={
                  busy || failed || invalid || invalidStage || !!day || saved
                }
                onClick={() => void load(policy)}
              >
                {t('Lưu lịch', 'Save calendar')}
              </Button>
            </>
          )}
        </div>
      </Modal>
    </>
  )
}
