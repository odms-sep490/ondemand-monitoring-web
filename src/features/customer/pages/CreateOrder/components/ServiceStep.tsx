import type { FormErrors, FormState, UpdateField } from '../../../lib/createOrder/types'
import { RequestInfoPanel } from './RequestInfoPanel'

type Props = {
  form: FormState
  errors: FormErrors
  update: UpdateField
}

/**
 * Step 1: purpose and description of the request. The monitoring service is no longer chosen here:
 * each item picks its own observation type on step 3, which drives the price.
 */
export function ServiceStep(p: Props) {
  return (
    <div className="co-grid is-service">
      <div className="co-stack">
        <RequestInfoPanel form={p.form} errors={p.errors} update={p.update} />
      </div>
    </div>
  )
}
