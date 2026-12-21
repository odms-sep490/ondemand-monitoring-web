import type { ItemPricingCatalog } from '../../../api/itemPricingApi'
import type {
  CoverageAreaGeometry,
  MonitoringItemDraft,
} from '../../../lib/createOrder/types'
import type { ItemQuoteState } from '../hooks/useItemQuote'
import { ItemEditor } from './ItemEditor'
import { QuotationPanel } from './QuotationPanel'
import './ItemQuoteStep.css'

type Props = {
  area: CoverageAreaGeometry | null
  items: MonitoringItemDraft[]
  onChange: (items: MonitoringItemDraft[]) => void
  catalog: ItemPricingCatalog | null
  catalogLoading: boolean
  catalogError: boolean
  onReloadCatalog: () => void
  quote: ItemQuoteState
  showIssues: boolean
  disabled?: boolean
  onEditArea: () => void
}

/** Step 3: customer inputs on the left, live quotation (sticky) on the right. */
export function ItemQuoteStep(p: Props) {
  return (
    <div className="iq-layout">
      <ItemEditor
        area={p.area}
        items={p.items}
        onChange={p.onChange}
        catalog={p.catalog}
        catalogLoading={p.catalogLoading}
        catalogError={p.catalogError}
        onReloadCatalog={p.onReloadCatalog}
        showIssues={p.showIssues}
        disabled={p.disabled}
        onEditArea={p.onEditArea}
      />
      <aside className="iq-aside">
        <QuotationPanel
          quote={p.quote}
          items={p.items}
          catalog={p.catalog}
          hasArea={Boolean(p.area)}
        />
      </aside>
    </div>
  )
}
