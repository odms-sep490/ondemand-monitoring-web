import { useDeadline } from '../useDeadline'

type CountdownUnit = {
  value: string
  label: string
}

function getCountdownUnits(remainingMs: number) {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000))
  const totalHours = Math.floor(totalSeconds / 3600)
  const days = Math.floor(totalHours / 24)
  const hours = days > 0 ? totalHours % 24 : totalHours
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return { days, hours, minutes, seconds }
}

/**
 * Compact horizontal countdown banner without an analog wall clock.
 * Preserves timer accessibility semantics while keeping quote/invoice space open.
 */
export function DeadlineCountdown({
  expired = false,
  label,
  deadline,
  startAt,
  deadlineLabel,
  dayLabel,
  hourLabel,
  minuteLabel,
  secondLabel,
  clockLabel,
  onExpire,
}: {
  expired?: boolean
  label: string
  deadline: string
  startAt?: string | null
  deadlineLabel: string
  dayLabel: string
  hourLabel: string
  minuteLabel: string
  secondLabel: string
  clockLabel?: string
  onExpire?: () => void
}) {
  const deadlineTimestamp = Date.parse(deadline)
  const { expired: reachedDeadline, remainingMs } = useDeadline(
    deadline,
    onExpire,
  )
  const startedAt = startAt ? Date.parse(startAt) : Number.NaN
  const hasProgressWindow =
    Number.isFinite(startedAt) &&
    Number.isFinite(deadlineTimestamp) &&
    deadlineTimestamp > startedAt
  const progress = hasProgressWindow
    ? Math.max(
        0,
        Math.min(1, (Date.now() - startedAt) / (deadlineTimestamp - startedAt)),
      )
    : null
  const isExpired = expired || reachedDeadline
  const units = getCountdownUnits(isExpired ? 0 : (remainingMs ?? 0))
  const visibleUnits: CountdownUnit[] = [
    ...(units.days > 0
      ? [{ value: String(units.days).padStart(2, '0'), label: dayLabel }]
      : []),
    { value: String(units.hours).padStart(2, '0'), label: hourLabel },
    { value: String(units.minutes).padStart(2, '0'), label: minuteLabel },
    { value: String(units.seconds).padStart(2, '0'), label: secondLabel },
  ]

  return (
    <section
      className={`customer-deadline-countdown${isExpired ? ' is-expired' : ''}`}
      role="timer"
      aria-live="off"
      aria-description={clockLabel}
      aria-label={`${label}: ${visibleUnits.map((unit) => `${unit.value} ${unit.label}`).join(' ')}`}
    >
      <div className="customer-deadline-meta">
        <div className="customer-deadline-title-row">
          <span className="customer-deadline-dot" aria-hidden="true" />
          <h3 className="customer-deadline-countdown-label">{label}</h3>
        </div>
        <small className="customer-deadline-date">
          <time dateTime={deadline}>{deadlineLabel}</time>
        </small>
      </div>
      <div
        className={`customer-deadline-units${units.days > 0 ? ' has-days' : ''}`}
        aria-hidden="true"
      >
        {visibleUnits.map((unit) => (
          <div className="customer-deadline-unit" key={unit.label}>
            <strong>{unit.value}</strong>
            <span>{unit.label}</span>
          </div>
        ))}
      </div>
      {progress == null ? null : (
        <div className="customer-deadline-progress" aria-hidden="true">
          <span
            className="customer-deadline-progress-bar"
            style={{ width: `${Math.round((1 - (isExpired ? 1 : progress)) * 100)}%` }}
          />
        </div>
      )}
    </section>
  )
}
