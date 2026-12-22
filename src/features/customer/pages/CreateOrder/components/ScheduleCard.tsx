import { CalendarOutlined } from '@ant-design/icons'
import { Card, FormField } from '../../../components/common/ui'
import { useI18n } from '../../../../../shared/i18n'
import type { PreferredTimeOption } from '../../../api/customerApi'
import { localizeTimeslot } from '../../../lib/i18n/timeslots'
import type { FormErrors, FormState } from '../../../lib/createOrder/types'
import { DateEcho } from './DateEcho'
import { scheduleCardMessages } from './ScheduleCard.messages'
import { createOrderPageMessages } from '../CreateOrderPage.messages'
import { todayPlus } from '../../../lib/createOrder/format'
import { customPreferredTimeParts, isCustomPreferredTime } from '../../../lib/createOrder/customPreferredTime'

type ScheduleKey = 'preferredDateFrom' | 'preferredDateTo' | 'preferredTimeId'
export type ScheduleFields = {
  form: FormState | Pick<FormState, ScheduleKey | 'minimumNoticeDays'>
  compact?: boolean
  errors: FormErrors
  update: (key: ScheduleKey, value: string) => void
  preferredTimes: PreferredTimeOption[]
}

export function ScheduleCard({ form, errors, update, preferredTimes, compact }: ScheduleFields) {
  const { t, lang } = useI18n(scheduleCardMessages)
  const { t: pageT } = useI18n(createOrderPageMessages)
  const earliestFlightDate = todayPlus(form.minimumNoticeDays || 7)
  const dateTooSoon =
    Boolean(form.preferredDateFrom) &&
    form.preferredDateFrom < earliestFlightDate
  const startDateError =
    errors.preferredDateFrom ??
    (dateTooSoon ? pageT.validation.preferredDateTooSoon : undefined)
  const customTime = isCustomPreferredTime(form.preferredTimeId)
  const preset = preferredTimes.some((slot) => slot.id === form.preferredTimeId)
  const customParts = customPreferredTimeParts(form.preferredTimeId)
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
      <FormField id="co-time" label={t.timeWindow} required error={customTime && errors.preferredTimeId ? t.customTimeError : errors.preferredTimeId}>
        <select
          id="co-time"
          className={`co-input${errors.preferredTimeId ? ' is-error' : ''}`}
          aria-invalid={Boolean(errors.preferredTimeId)}
          value={preset ? form.preferredTimeId : customTime ? 'CUSTOM' : ''}
          onChange={(e) => update('preferredTimeId', e.target.value === 'CUSTOM' ? 'CUSTOM:-' : e.target.value)}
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
          <option value="CUSTOM">{t.customTimeWindow}</option>
        </select>
        {(!compact || (customTime && !preset)) && (
          <div className="co-two co-mt">
            <label data-field="startTime">
              <span>{t.customStart}</span>
              <input type="time" className="co-input" value={customParts.start}
                onChange={(e) => update('preferredTimeId', `CUSTOM:${e.target.value}-${customParts.end}`)} />
            </label>
            <label data-field="endTime">
              <span>{t.customEnd}</span>
              <input type="time" className="co-input" value={customParts.end} min={customParts.start || undefined}
                onChange={(e) => update('preferredTimeId', `CUSTOM:${customParts.start}-${e.target.value}`)} />
            </label>
          </div>
        )}
      </FormField>
    </Card>
  )
}
