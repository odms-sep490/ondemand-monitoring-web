import { ApiError } from '../../../../shared/api/httpClient'
import { defineMessages } from '../../../../shared/i18n'

/** No usable price list: the catalog says `configured: false`, preview and order creation answer 409. */
export const PRICING_NOT_CONFIGURED_CODE = 'ITEM_PRICING_NOT_CONFIGURED'

export function isPricingNotConfigured(error: unknown): boolean {
  return error instanceof ApiError && error.code === PRICING_NOT_CONFIGURED_CODE
}

export const pricingConfigMessages = defineMessages({
  vi: { notConfigured: 'Chưa có bảng giá. Vui lòng liên hệ quản trị viên.' },
  en: { notConfigured: 'No price list is available yet. Please contact the administrator.' },
})
