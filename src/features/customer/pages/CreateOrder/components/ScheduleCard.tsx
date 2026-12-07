import { CalendarOutlined } from '@ant-design/icons'
import { Card, FormField } from '../../../components/common/ui'
import { useI18n } from '../../../../../shared/i18n'
import type { PreferredTimeOption } from '../../../api/customerApi'
import { localizeTimeslot } from '../../../lib/i18n/timeslots'
import type { FormErrors, FormState, UpdateField } from '../../../lib/createOrder/types'
import { DateEcho } from './DateEcho'
import { scheduleCardMessages } from './ScheduleCard.messages'
import { createOrderPageMessages } from '../CreateOrderPage.messages'
import { todayPlus } from '../../../lib/createOrder/format'

type Props = {
  form: FormState
  errors: FormErrors
  update: UpdateField
  preferredTimes: PreferredTimeOption[]
}

export function ScheduleCard({ form, errors, update, preferredTimes }: Props) {
  const { t, lang } = useI18n(scheduleCardMessages)
  const { t: pageT } = useI18n(createOrderPageMessages)
  const earliestFlightDate = todayPlus(form.minimumNoticeDays || 7)
  const dateTooSoon =
    Boolean(form.preferredDateFrom) &&
    form.preferredDateFrom < earliestFlightDate
  const startDateError =
    errors.preferredDateFrom ??
    (dateTooSoon ? pageT.validation.preferredDateTooSoon : undefined)
  return (
    <Card icon={<CalendarOutlined />} title={t.cardTitle}>
      <div className="co-notice is-info co-mt" role="note">
        <strong>{t.advanceNoticeTitle}</strong>
        <span>{t.advanceNoticeBody(form.minimumNoticeDays || 7)}</span>
      </div>
      <div className="co-two co-mt">
        <FormField id="co-from" label={t.startDate} required error={startDateError}>
          <input
            id="co-from"
            type="date"
            className="co-input"
            aria-invalid={Boolean(startDateError)}
            aria-describedby={startDateError ? 'co-from-error' : undefined}
            min={earliestFlightDate}
            value={form.preferredDateFrom}
            onChange={(e) => update('preferredDateFrom', e.target.value)}
          />
          <DateEcho value={form.preferredDateFrom} />
        </FormField>
        <FormField id="co-to" label={t.endDate} required error={errors.preferredDateTo}>
          <input
            id="co-to"
            type="date"
            className="co-input"
            aria-invalid={Boolean(errors.preferredDateTo)}
            aria-describedby={errors.preferredDateTo ? 'co-to-error' : undefined}
            min={form.preferredDateFrom || earliestFlightDate}
            value={form.preferredDateTo}
            onChange={(e) => update('preferredDateTo', e.target.value)}
          />
          <DateEcho value={form.preferredDateTo} />
        </FormField>
      </div>
      <FormField id="co-time" label={t.timeWindow} required error={errors.preferredTimeId}>
        <select
          id="co-time"
          className={`co-input${errors.preferredTimeId ? ' is-error' : ''}`}
          aria-invalid={Boolean(errors.preferredTimeId)}
          value={form.preferredTimeId}
          onChange={(e) => update('preferredTimeId', e.target.value)}
        >
          <option value="">{preferredTimes.length ? t.selectTimeWindow : t.noTimes}</option>
          {preferredTimes.length > 0 && (
            <optgroup label={lang === 'vi' ? 'Khung giờ có sẵn' : 'Preset time windows'}>
              {preferredTimes.map((time) => (
                <option key={time.id} value={time.id}>
                  {localizeTimeslot(time, lang)}
                </option>
              ))}
            </optgroup>
          )}
          <option value="CUSTOM">{lang === 'vi' ? 'Tùy chọn' : 'Custom'}</option>
        </select>
      </FormField>
      {form.preferredTimeId === 'CUSTOM' && (
        <div className="co-two co-mt">
          <FormField id="co-time-start" label={lang === 'vi' ? 'Giờ bắt đầu' : 'Start time'} required>
            <input id="co-time-start" type="time" className="co-input"
              value={form.customTimeStart ?? ''} onChange={(e) => update('customTimeStart', e.target.value)} />
          </FormField>
          <FormField id="co-time-end" label={lang === 'vi' ? 'Giờ kết thúc' : 'End time'} required>
            <input id="co-time-end" type="time" className="co-input"
              value={form.customTimeEnd ?? ''} onChange={(e) => update('customTimeEnd', e.target.value)} />
          </FormField>
        </div>
      )}
    </Card>
  )
}
