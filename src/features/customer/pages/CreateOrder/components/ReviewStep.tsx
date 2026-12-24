import type {
  PreferredTimeOption,
  ServiceDeliverableOption,
} from '../../../api/customerApi'
import type { ItemPricingCatalog } from '../../../api/itemPricingApi'
import { footprintAreaM2, formatFootprintArea } from '../../../lib/createOrder/footprint'
import type {
  FormErrors,
  FormState,
  MonitoringItemDraft,
  Step,
  UpdateField,
} from '../../../lib/createOrder/types'
import { useI18n } from '../../../../../shared/i18n'
import { QuoteBill } from '../../../components/bill/QuoteBill'
import { quoteBillMessages } from '../../../components/bill/QuoteBill.messages'
import { formatQuantity } from '../../../lib/createOrder/itemPricing'
import { photoDescriptionsOf } from '../../../lib/createOrder/photos'
import type { ItemQuoteState } from '../hooks/useItemQuote'
import './ReviewStep.css'
import { AgreementSection } from './AgreementSection'
import { QuotationPanel } from './QuotationPanel'
import { RequestSummaryCard } from './RequestSummaryCard'

type Props = {
  form: FormState
  errors: FormErrors
  update: UpdateField
  time?: PreferredTimeOption
  deliverables: ServiceDeliverableOption[]
  deliverablesLoading: boolean
  deliverablesError?: unknown
  reloadDeliverables: () => void
  mediaTotals: { images: number; videos: number }
  items: MonitoringItemDraft[]
  catalog: ItemPricingCatalog | null
  quote: ItemQuoteState
  /** Jump back to an earlier step from the summary. */
  onEdit: (step: Step) => void
}

/** Review the request and submit. */
export function ReviewStep(p: Props) {
  const { t: bill } = useI18n(quoteBillMessages)
  const breakdown = p.quote.breakdown
  const address = p.form.normalizedAddress || p.form.address
  const contact = [p.form.siteContactName, p.form.siteContactPhone].filter(Boolean).join(' · ')
  const meta = [
    ...(address ? [{ label: bill.metaAddress, value: address }] : []),
    ...(p.quote.areaHa !== null && p.quote.areaHa !== undefined
      ? [{ label: bill.metaArea, value: bill.areaValue(formatQuantity(p.quote.areaHa)) }]
      : []),
    ...(contact ? [{ label: bill.metaContact, value: contact }] : []),
    { label: bill.metaItems, value: String(p.items.length) },
  ]
  return (
    <div className="co-confirm-layout">
      <section className="co-confirm-details co-confirm-bill">
        {breakdown ? (
          <QuoteBill
            breakdown={breakdown}
            itemIds={p.quote.itemIds}
            items={p.items.map((item) => ({
              id: item.id,
              name: item.name,
              photoCount: item.photoCount,
              photoDescriptions: photoDescriptionsOf(item),
              clips: item.clips,
            }))}
            meta={meta}
            stale={p.quote.status !== 'ready'}
          />
        ) : (
          <QuotationPanel
            variant="compact"
            quote={p.quote}
            items={p.items}
            catalog={p.catalog}
            hasArea={Boolean(p.form.coverageArea)}
          />
        )}
      </section>
      <aside className="co-confirm-sidebar">
        <RequestSummaryCard
          variant="review"
          mediaTotals={p.mediaTotals}
          form={p.form}
          time={p.time}
          itemSummary={{
            count: p.items.length,
            names: p.items.map((item) => {
              const name = item.name.trim()
              const areaM2 = p.quote.footprintAreaM2ById[item.id] ?? footprintAreaM2(item.footprint)
              return item.footprint && areaM2 !== null
                ? `${name} (${formatFootprintArea(areaM2)})`
                : name
            }),
          }}
          onEdit={p.onEdit}
        />
        <AgreementSection
          variant="review"
          form={p.form}
          errors={p.errors}
          update={p.update}
        />
      </aside>
    </div>
  )
}
