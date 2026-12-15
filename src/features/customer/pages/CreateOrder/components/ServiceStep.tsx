import type { CustomerQuoteSelection } from '../../../../../shared/api/checklistPricingApi'
import type {
  ServiceOption,
  ServicePricingEstimate,
} from '../../../api/customerApi'
import type {
  FormErrors,
  FormState,
  UpdateField,
} from '../../../lib/createOrder/types'
import type { ChecklistRow } from '../../../lib/checklist/types'
import { PricingEstimateCard } from './PricingEstimateCard'
import { RequestInfoPanel } from './RequestInfoPanel'
import { ServicePicker } from './ServicePicker'

type Props = {
  selection?: CustomerQuoteSelection | null
  form: FormState
  errors: FormErrors
  update: UpdateField
  services: ServiceOption[]
  servicesLoading: boolean
  pricingEstimate: ServicePricingEstimate | null
  pricingLoading: boolean
  additionalChecklists: ChecklistRow[]
}

/** Step 1: choose the core monitoring service. */
export function ServiceStep(p: Props) {
  const selected = p.services.find((s) => s.id === p.form.serviceId)

  return (
    <div className="co-grid is-service">
      <div className="co-stack">
        <ServicePicker
          services={p.services}
          loading={p.servicesLoading}
          selectedId={p.form.serviceId}
          error={p.errors.serviceId}
          onSelect={(id) => p.update('serviceId', id === p.form.serviceId ? '' : id)}
        />
      </div>
      <aside className="co-stack co-summary is-tall">
        <RequestInfoPanel form={p.form} errors={p.errors} update={p.update} selection={p.selection} />
        <PricingEstimateCard
          estimate={p.pricingEstimate}
          loading={p.pricingLoading}
          hasService={Boolean(selected)}
          serviceFallbackPrice={selected?.defaultPrice}
          additionalChecklists={p.additionalChecklists}
        />
      </aside>
    </div>
  )
}
