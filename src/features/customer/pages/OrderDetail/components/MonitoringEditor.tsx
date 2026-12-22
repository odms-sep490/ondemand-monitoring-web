import { Button } from 'antd'
import { useMemo, useState } from 'react'

import { ApiError } from '../../../../../shared/api/httpClient'
import { useI18n } from '../../../../../shared/i18n'
import { customerApi } from '../../../api/customerApi'
import type { OrderCreateResponse } from '../../../api/orderApi'
import { createDefaultForm } from '../../../lib/createOrder/draftStorage'
import { isPricingNotConfigured, pricingConfigMessages } from '../../../lib/createOrder/pricingConfig'
import type { FormState, UpdateField } from '../../../lib/createOrder/types'
import {
  canSaveMonitoring,
  catalogForOrder,
  orderMonitoringArea,
  toItemDrafts,
  toMonitoringUpdate,
} from '../../../lib/orders/monitoringEdit'
import type { OrderDetailView } from '../../../lib/orders/types'
import { MonitoringSetupStep } from '../../CreateOrder/components/MonitoringSetupStep'
import { useItemPricingCatalog, useItemQuote } from '../../CreateOrder/hooks/useItemQuote'
import '../../CreateOrder/CreateOrder.css'
import '../../CreateOrder/CreateOrder.refinement.css'
import { monitoringPricingMessages } from './MonitoringPricing.messages'

function initialForm(order: OrderDetailView): FormState {
  const hasLocation = order.latitude != null && order.longitude != null
  const area = orderMonitoringArea(order)
  return {
    ...createDefaultForm(),
    serviceId: order.serviceId ?? '',
    address: order.address ?? '',
    normalizedAddress: order.address ?? '',
    latitude: String(order.latitude ?? ''),
    longitude: String(order.longitude ?? ''),
    locationStatus: hasLocation ? 'confirmed' : 'unconfirmed',
    locationSource: 'restored',
    locationConfirmedAt: hasLocation ? new Date().toISOString() : '',
    coverageArea: area,
    // Stored boundaries are edited as polygons so their original vertices are preserved.
    coverageAreaShape: area ? 'POLYGON' : '',
  }
}

/** The create-order area + items step, prefilled from an existing order and saved with one PUT. */
export function MonitoringEditor({
  order,
  onSaved,
  onCancel,
  onLocked,
  onContactSupport,
}: {
  order: OrderDetailView
  onSaved: (updated: OrderCreateResponse) => void
  onCancel: () => void
  /** The server refused because the order is locked. */
  onLocked: () => void
  onContactSupport?: () => void
}) {
  const { t, lang } = useI18n(monitoringPricingMessages)
  // Snapshot at open, so a background refresh of the order does not discard what the customer is editing.
  const [original] = useState(() => ({ order, items: toItemDrafts(order) }))
  const [form, setForm] = useState(() => initialForm(order))
  const [items, setItems] = useState(original.items)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ message: string; locked: boolean } | null>(null)
  const catalogQuery = useItemPricingCatalog()
  const catalog = useMemo(
    () => catalogForOrder(catalogQuery.data ?? null, original.order),
    [catalogQuery.data, original],
  )
  const quote = useItemQuote(form.coverageArea, items)
  const valid = canSaveMonitoring(items, form.coverageArea, catalog, original.items)
  const locked = Boolean(error?.locked)

  const update: UpdateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function save() {
    if (!valid || busy || !form.coverageArea) return
    setBusy(true)
    setError(null)
    try {
      const updated = await customerApi.updateOrderMonitoring(
        original.order.id,
        toMonitoringUpdate(
          original.order.monitoringArea?.name,
          form.coverageArea,
          items,
          new Set(original.items.map((item) => item.id)),
        ),
      )
      onSaved(updated)
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : undefined
      const fallback =
        code === 'ORDER_ITEM_PRICING_LOCKED'
          ? t.locked
          : code === 'ORDER_ITEM_PRICING_SNAPSHOT_MISMATCH'
            ? t.mismatch
            : t.saveFailed
      // Server messages are Vietnamese.
      setError({
        message: isPricingNotConfigured(cause)
          ? pricingConfigMessages[lang].notConfigured
          : lang === 'vi' && cause instanceof ApiError ? cause.message : fallback,
        locked: code === 'ORDER_ITEM_PRICING_LOCKED' || code === 'ORDER_ITEM_PRICING_SNAPSHOT_MISMATCH',
      })
      if (code === 'ORDER_ITEM_PRICING_LOCKED') onLocked()
      setBusy(false)
    }
  }

  return (
    <div className="cus-stack">
      <p className="od-hint">
        <strong>{t.estimate}.</strong> {t.estimateNote} {t.editScope}
      </p>
      <MonitoringSetupStep
        form={form}
        errors={{}}
        update={update}
        items={items}
        onItemsChange={setItems}
        catalog={catalog}
        catalogLoading={catalogQuery.loading}
        catalogError={Boolean(catalogQuery.error)}
        onReloadCatalog={catalogQuery.reload}
        catalogNotConfigured={catalogQuery.notConfigured}
        quote={quote}
        showIssues={Boolean(catalog) && !valid}
        disabled={busy}
      />
      {error && (
        <div role="alert" className="od-notice is-warning">
          <span>{error.message}</span>
          {error.locked && (
            <>
              <p>{t.lockedHint}</p>
              {onContactSupport && <Button onClick={onContactSupport}>{t.contact}</Button>}
            </>
          )}
        </div>
      )}
      {!valid && !catalogQuery.notConfigured && <p className="od-hint" role="status">{t.incomplete}</p>}
      <div>
        <Button type="primary" loading={busy} disabled={busy || !valid || locked} onClick={() => void save()}>
          {t.save}
        </Button>{' '}
        <Button disabled={busy} onClick={onCancel}>{t.cancel}</Button>
      </div>
    </div>
  )
}
