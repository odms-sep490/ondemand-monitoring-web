import type {
  PreferredTimeOption,
  ServiceOption,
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
  service?: ServiceOption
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
  return (
    <div className="co-confirm-layout">
      <section className="co-confirm-details">
        <RequestSummaryCard
          variant="review"
          mediaTotals={p.mediaTotals}
          form={p.form}
          time={p.time}
          service={p.service}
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
      </section>
      <aside className="co-confirm-sidebar">
        <QuotationPanel
          variant="compact"
          quote={p.quote}
          items={p.items}
          catalog={p.catalog}
          hasArea={Boolean(p.form.coverageArea)}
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
