import { apiRequest } from '../../../shared/api/httpClient'

export type CustomerAddedMediaTier = {
  fromQuantity: number
  throughQuantity: number | null
  blockSize: number
  pricePerBlock: number
}

export type CustomerAddedChecklistPricingSettings = {
  policyVersion: number
  effectiveFrom: string | null
  basePrice: number
  includedAreaHa: number
  extraAreaPricePerHa: number
  includedImages: number
  includedVideos: number
  extraImageTiers: CustomerAddedMediaTier[]
  extraVideoTiers: CustomerAddedMediaTier[]
}

export type CustomerAddedChecklistPricingUpdate = Omit<
  CustomerAddedChecklistPricingSettings,
  'policyVersion' | 'effectiveFrom'
> & { expectedPolicyVersion: number }

const endpoint = '/api/admin/pricing/customer-added-checklists'

export const customerAddedChecklistPricingApi = {
  get(signal?: AbortSignal) {
    return apiRequest<CustomerAddedChecklistPricingSettings>(endpoint, { signal })
  },
  update(settings: CustomerAddedChecklistPricingUpdate) {
    return apiRequest<CustomerAddedChecklistPricingSettings>(endpoint, {
      method: 'PUT',
      body: settings,
    })
  },
}
