import { formatVnd } from '../../../../shared/lib/formatVnd'
import { useI18n } from '../../../../shared/i18n'
import { pricingMessages } from '../pricing.messages'

export function PriceDifference({
  system,
  proposed,
  range,
}: {
  system: number
  proposed: number
  /** Suggested price bounds; null when the policy limits are unknown. */
  range: { min: number; max: number } | null
}) {
  const { t } = useI18n(pricingMessages)
  const difference = proposed - system
  const sign = difference > 0 ? '+' : ''
  const outside =
    range !== null &&
    difference !== 0 &&
    (proposed < range.min || proposed > range.max)
  return (
    <>
      {difference !== 0 ? (
        <small className="finance-price-difference">
          {t.differenceLabel}
          {sign}
          {formatVnd(difference)}
        </small>
      ) : null}
      {range && (
        <small
          className={outside ? 'finance-range is-out' : 'finance-range'}
          role={outside ? 'alert' : undefined}
        >
          {outside ? t.outsideRange : t.allowedRange}
          {formatVnd(range.min)} – {formatVnd(range.max)}
        </small>
      )}
    </>
  )
}
