import { useEffect, useState, type FormEvent } from 'react'

import { ErrorState, LoadingState } from '../../../../../shared/components/odm/StateView'
import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { defineMessages, useI18n } from '../../../../../shared/i18n'
import { adminApi } from '../../../api/adminApi'
import './FlightScheduleTab.css'

const messages = defineMessages({
  vi: {
    title: 'Thời gian đặt lịch trước',
    description: 'Số ngày tối thiểu từ lúc khách tạo yêu cầu đến ngày bay sớm nhất. Áp dụng cho các yêu cầu được gửi sau khi lưu.',
    label: 'Số ngày đặt trước tối thiểu',
    range: 'Nhập số nguyên từ 1 đến 365 ngày.',
    save: 'Lưu cấu hình',
    saving: 'Đang lưu...',
    saved: 'Đã lưu cấu hình ngày bay.',
    error: 'Không lưu được cấu hình. Vui lòng thử lại.',
  },
  en: {
    title: 'Flight booking notice',
    description: 'Minimum number of days between creating a request and the earliest flight date. Changes apply to requests submitted after saving.',
    label: 'Minimum advance notice (days)',
    range: 'Enter a whole number from 1 to 365.',
    save: 'Save settings',
    saving: 'Saving...',
    saved: 'Flight scheduling settings saved.',
    error: 'Could not save settings. Please try again.',
  },
})

export function FlightScheduleTab() {
  const { t } = useI18n(messages)
  const query = useApiQuery((signal) => adminApi.getFlightScheduleSettings(signal), [])
  const [days, setDays] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (query.data) setDays(String(query.data.minimumNoticeDays))
  }, [query.data])

  if (query.loading && !query.data) return <LoadingState />
  if (!query.data) return <ErrorState error={query.error} onRetry={query.reload} />

  const valid = /^\d+$/.test(days) && Number(days) >= 1 && Number(days) <= 365

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid || busy) return
    setBusy(true)
    setError('')
    setSaved(false)
    try {
      const next = await adminApi.updateFlightScheduleSettings(Number(days))
      setDays(String(next.minimumNoticeDays))
      setSaved(true)
      query.reload()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="oc-flight-schedule">
      <h2>{t.title}</h2>
      <p>{t.description}</p>
      <form onSubmit={save}>
        <label htmlFor="oc-minimum-notice-days">{t.label}</label>
        <div className="oc-flight-schedule__actions">
          <input
            id="oc-minimum-notice-days"
            type="number"
            min={1}
            max={365}
            step={1}
            required
            value={days}
            aria-describedby="oc-minimum-notice-hint"
            onChange={(event) => { setDays(event.target.value); setSaved(false) }}
          />
          <button type="submit" disabled={!valid || busy}>
            {busy ? t.saving : t.save}
          </button>
        </div>
        <small id="oc-minimum-notice-hint">{t.range}</small>
      </form>
      {saved && <p className="oc-flight-schedule__success" role="status">{t.saved}</p>}
      {error && <p className="oc-flight-schedule__error" role="alert">{error}</p>}
    </section>
  )
}
