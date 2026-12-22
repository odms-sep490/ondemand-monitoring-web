import type { ItemIssue, ItemsBlocker } from '../../../lib/createOrder/itemPricing'
import type { MonitoringItemDraft } from '../../../lib/createOrder/types'

type Texts = {
  blockedItems: string
  blockedCatalogLoading: string
  blockedCatalogError: string
  blockedNotConfigured: string
  blockedTooMany: string
  blockedItemInvalid: (name: string, reason: string) => string
  blockedQuotePending: string
  blockedQuoteError: string
}

/** Customer-facing sentence for an items blocker; names the offending item and why. */
export function itemsBlockerMessage(
  blocker: ItemsBlocker | null,
  items: MonitoringItemDraft[],
  texts: Texts,
  issues: Record<ItemIssue, string>,
  itemFallback: (index: number) => string,
): string | null {
  if (!blocker) return null
  switch (blocker.kind) {
    case 'catalogLoading':
      return texts.blockedCatalogLoading
    case 'catalogError':
      return texts.blockedCatalogError
    case 'notConfigured':
      return texts.blockedNotConfigured
    case 'empty':
      return texts.blockedItems
    case 'tooMany':
      return texts.blockedTooMany
    case 'invalid': {
      const name =
        items.find((item) => item.id === blocker.itemId)?.name.trim() || itemFallback(blocker.itemIndex)
      return texts.blockedItemInvalid(`${blocker.itemIndex}. ${name}`, issues[blocker.issue])
    }
    case 'quoteError':
      return texts.blockedQuoteError
    case 'quotePending':
      return texts.blockedQuotePending
  }
}
