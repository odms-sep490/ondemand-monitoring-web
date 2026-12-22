import './ConfirmSubmitModal.css'
import { Button } from 'antd'
import { Fragment } from 'react'
import { Modal } from '../../../components/common/ui'
import { useI18n } from '../../../../../shared/i18n'
import type {
  PreferredTimeOption,
  ServiceOption,
  ServicePricingEstimate,
} from '../../../api/customerApi'
import { formatIsoDate } from '../../../lib/createOrder/dateFormat'
import { formatMoney } from '../../../lib/createOrder/format'
import { formatVnd } from '../../../lib/createOrder/itemPricing'
import { coverageAreaMetrics, formatAreaM2, formatLengthM } from '../../../lib/createOrder/coverageGeometry'
import { localizeTimeslot } from '../../../lib/i18n/timeslots'
import { localizeServiceName } from '../../../lib/i18n/serviceNames'
import type { FormState, MonitoringItemDraft } from '../../../lib/createOrder/types'
import { ClipDescriptionList } from './ClipDescriptionList'
import { confirmSubmitModalMessages } from './ConfirmSubmitModal.messages'
import { useGuide } from './guidance'
import { guidanceMessages } from './guidance.messages'

type Props = {
  form: FormState
  service?: ServiceOption
  pricingEstimate?: ServicePricingEstimate | null
  /** Item-based pricing: pinned items and the server subtotal before VAT; replaces service/estimate rows. */
  itemSummary?: { count: number; subtotalBeforeVat: number | null }
  /** Number of checklists selected and the photos/videos they ask for. */
  checklistCount?: number
  mediaTotals?: { images: number; videos: number }
  /** Items of the order, to show what each clip will film. */
  items?: MonitoringItemDraft[]
  time?: PreferredTimeOption
  submitting: boolean
  error: string | null
  onConfirm: () => void
  onClose: () => void
}

/** Prominent final confirmation before `POST /api/orders`. */
export function ConfirmSubmitModal(p: Props) {
  const { t, locale, lang } = useI18n(confirmSubmitModalMessages)
  const { t: g } = useI18n(guidanceMessages)
  const { guide, toast } = useGuide()
  const media = p.mediaTotals
  const { form } = p
  const areaMetrics = coverageAreaMetrics(form.coverageArea)
  const radiusM = areaMetrics
    ? form.coverageAreaShape === 'CIRCLE'
      ? form.radiusM
      : Math.sqrt(areaMetrics.areaM2 / Math.PI)
    : null
  const dateFrom = formatIsoDate(form.preferredDateFrom, lang)
  const dateTo = formatIsoDate(form.preferredDateTo, lang)
  const preferredDates =
    dateFrom && dateTo
      ? dateFrom === dateTo
        ? dateFrom
        : `${dateFrom} → ${dateTo}`
      : dateFrom || dateTo || '—'

  const footer = (
    <>
      <Button onClick={() => (p.submitting ? guide(g.submitting) : p.onClose())}>
        {t.back}
      </Button>
      <Button
        type="primary"
        onClick={p.onConfirm}
        loading={p.submitting}
      >
        {p.submitting ? t.submitting : t.confirm}
      </Button>
    </>
  )

  return (
    <Modal
      title={t.title}
      subtitle={t.subtitle}
      icon="check"
      tone="primary"
      width={600}
      onClose={p.onClose}
      footer={footer}
    >
      {toast}
      <div
        className="co-confirm-body"
        role="region"
        aria-label={t.requestDetails}
        tabIndex={0}
      >
        <dl className="co-confirm-primary">
          {p.itemSummary ? (
            <>
              <dt>{t.items}</dt>
              <dd>
                {t.checklistCount(p.itemSummary.count)}
                {media ? ` · ${t.mediaValue(media.images, media.videos)}` : ''}
              </dd>
            </>
          ) : (
            <>
              <dt>{t.service}</dt>
              <dd>{p.service ? localizeServiceName(p.service.id, lang, p.service.name) : '—'}</dd>
            </>
          )}
          {!p.itemSummary && p.checklistCount !== undefined && (
            <>
              <dt>{t.checklists}</dt>
              <dd>
                {t.checklistCount(p.checklistCount)}
                {media ? ` · ${t.mediaValue(media.images, media.videos)}` : ''}
              </dd>
            </>
          )}
          {p.items
            ?.filter((item) => item.clips.some((clip) => clip.description.trim()))
            .map((item) => (
              <Fragment key={item.id}>
                <dt>{item.name}</dt>
                <dd>
                  <ClipDescriptionList clips={item.clips} />
                </dd>
              </Fragment>
            ))}
          <dt>{t.dates}</dt>
          <dd>{preferredDates}</dd>
          {p.time && (
            <>
              <dt>{t.timeWindow}</dt>
              <dd>{localizeTimeslot(p.time, lang)}</dd>
            </>
          )}
          <dt>{t.location}</dt>
          <dd>{form.address || '—'}</dd>
        </dl>
        <details className="co-confirm-more">
          <summary>{lang === 'vi' ? 'Thông tin hiện trường & bàn giao' : 'Site & delivery details'}</summary>
          <dl className="co-confirm-secondary">
          <dt>{t.area}</dt>
          <dd>{areaMetrics ? formatAreaM2(areaMetrics.areaM2) : '—'}</dd>
          <dt>{t.perimeter}</dt>
          <dd>{areaMetrics ? formatLengthM(areaMetrics.perimeterM) : '—'}</dd>
          <dt>{t.radius}</dt>
          <dd>{radiusM != null ? formatLengthM(radiusM) : '—'}</dd>
          <dt>{t.altitude}</dt>
          <dd>{`${form.altitudeM} m`}</dd>
          {(form.siteContactName.trim() || form.siteContactPhone.trim()) && (
            <>
              <dt>{t.contact}</dt>
              <dd>{[form.siteContactName.trim(), form.siteContactPhone.trim()].filter(Boolean).join(' · ')}</dd>
            </>
          )}
          {form.permitStatus !== 'NONE' && (
            <>
              <dt>{t.permit}</dt>
              <dd>
                {form.permitStatus === 'HAVE_PERMIT'
                  ? t.permitHave(form.permitNumber.trim())
                  : t.permitSupport}
              </dd>
            </>
          )}
          <dt>{t.retention}</dt>
          <dd>{t.retentionDays(form.dataRetentionDays)}</dd>
          </dl>
        </details>
        <div className="co-confirm-total co-row-between">
          <span>{p.itemSummary ? t.totalBeforeVat : t.total}</span>
          <span>
            {p.itemSummary
              ? p.itemSummary.subtotalBeforeVat !== null
                ? formatVnd(p.itemSummary.subtotalBeforeVat)
                : t.totalUnknown
              : p.pricingEstimate
                ? formatMoney(p.pricingEstimate.totalPrice, locale)
                : t.totalUnknown}
          </span>
        </div>
        <p className="co-hint co-mt">
          {p.itemSummary
            ? `${t.vatNote} ${t.itemPriceNote}`
            : p.pricingEstimate?.quotePending
              ? t.priceNotePending
              : t.priceNote}
        </p>

        {p.itemSummary && <p className="co-hint">{t.finalAmountNote}</p>}

        {p.error && <div className="co-notice is-danger co-mt" role="alert">{p.error}</div>}
      </div>
    </Modal>
  )
}
