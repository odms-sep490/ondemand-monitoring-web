import type { ServiceOption } from '../../../api/customerApi'
import type { FormErrors, FormState, UpdateField } from '../../../lib/createOrder/types'
import { RequestInfoPanel } from './RequestInfoPanel'
import { ServicePicker } from './ServicePicker'

type Props = {
  form: FormState
  errors: FormErrors
  update: UpdateField
  services: ServiceOption[]
  servicesLoading: boolean
}

/**
 * Step 1: choose the monitoring service, then state the purpose and description of the request.
 * No price is shown here: the price comes from the items added on the next step.
 */
export function ServiceStep(p: Props) {
  return (
    <div className="co-grid is-service">
      <div id="co-service" className="co-stack" tabIndex={-1}>
        <ServicePicker
          hidePrice
          services={p.services}
          loading={p.servicesLoading}
          selectedId={p.form.serviceId}
          error={p.errors.serviceId}
          onSelect={(id) => p.update('serviceId', id === p.form.serviceId ? '' : id)}
        />
      </div>
      <aside className="co-stack co-summary is-tall">
        <RequestInfoPanel form={p.form} errors={p.errors} update={p.update} />
      </aside>
    </div>
  )
}
