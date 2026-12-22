import { Button } from 'antd'

import { ApiError } from '../../shared/api/httpClient'
import { useI18n } from '../../shared/i18n'
import { formatVnd } from '../../shared/lib/formatVnd'
import { formatQuantity } from '../customer/lib/createOrder/itemPricing'
import { isPricingNotConfigured, pricingConfigMessages } from '../customer/lib/createOrder/pricingConfig'
import { supplementaryMessages } from './supplementary.messages'
import type { SupplementaryItemRequest, SupplementaryPreviewRequest } from './types'
import type { PreviewState } from './useSupplementaryPreview'
import './supplementary.css'

/** Estimated price of what is in the form. Amounts always come from the server. */
export function PreviewPanel({
  preview,
  request,
  itemNames,
  viewer,
}: {
  preview: PreviewState
  request: SupplementaryPreviewRequest | null
  /** Existing order item names by id, for increments. */
  itemNames: Record<string, string>
  viewer: 'customer' | 'manager'
}) {
  const { t, lang } = useI18n(supplementaryMessages)
  const { t: pricing } = useI18n(pricingConfigMessages)
  const { data, status } = preview
  const stale = status !== 'ready'
  const itemName = (item: SupplementaryItemRequest | undefined, position: number) =>
    item?.kind === 'ITEM_INCREMENT'
      ? t.increment(itemNames[item.targetItemId ?? ''] || t.itemFallback(position))
      : t.newItem(item?.newItem?.name || t.itemFallback(position))
  const money = (amount: number) => (stale ? '—' : formatVnd(amount))
  const fields = preview.error instanceof ApiError ? Object.entries(preview.error.errors ?? {}) : []
  const fieldLabel = (field: string) => {
    const index = /^items\[(\d+)\]/.exec(field)?.[1]
    if (index !== undefined) return t.itemFallback(Number(index) + 1)
    return field === 'areaExpansion.polygon' ? t.areaExpansionTitle : t.categoryLabel
  }

  return (
    <section className="sup-preview sup-stack" aria-label={t.previewTitle} aria-busy={status === 'loading'}>
      <strong>{t.previewTitle}</strong>
      {status === 'idle' && <p className="sup-muted">{t.previewEmpty}</p>}
      {status === 'loading' && <p className="sup-muted" role="status">{t.previewLoading}</p>}
      {status === 'error' && (
        <div role="alert">
          <p>{isPricingNotConfigured(preview.error) ? pricing.notConfigured : t.previewError}</p>
          {/* Server messages are Vietnamese; English users only get the place of the problem. */}
          {fields.map(([field, message]) => (
            <p key={field}>{lang === 'vi' ? message : `${fieldLabel(field)}: ${t.previewFieldInvalid}`}</p>
          ))}
          <Button size="small" onClick={preview.retry}>{t.retry}</Button>
        </div>
      )}
      {data && status !== 'idle' && status !== 'error' && (
        <>
          <ul className="sup-preview__lines">
            {data.items.map(({ position, amount }) => (
              <li key={position}>
                <span>{itemName(request?.items[position - 1], position)}</span>
                <span>{money(amount)}</span>
              </li>
            ))}
            {data.areaExpansion && (
              <li>
                <span>
                  {t.areaExpansionTitle} ({formatQuantity(data.areaExpansion.previousAreaHa)} ha →{' '}
                  {formatQuantity(data.areaExpansion.areaHa)} ha)
                </span>
                <span>{money(data.areaExpansion.amount)}</span>
              </li>
            )}
          </ul>
          <p className="sup-total">
            <span>{t.total}</span> <strong data-testid="preview-total">{money(data.total)}</strong>
          </p>
          {!data.billable && <p className="sup-muted">{t.free}</p>}
        </>
      )}
      <p className="sup-muted">{viewer === 'customer' ? t.previewNoteCustomer : t.previewNoteManager}</p>
    </section>
  )
}
