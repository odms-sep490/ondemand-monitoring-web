import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { customerApi } from '../../../api/customerApi'
import { itemPricingApi, type ItemPricingCatalog } from '../../../api/itemPricingApi'
import { circleCoverageArea } from '../../../lib/createOrder/coverageGeometry'
import { CREATE_ORDER_DRAFT_STORAGE_KEY } from '../../../lib/createOrder/draftStorage'
import type { MonitoringItemDraft } from '../../../lib/createOrder/types'
import { ApiError } from '../../../../../shared/api/httpClient'
import { useCreateOrderWizard } from './useCreateOrderWizard'

const catalog: ItemPricingCatalog = {
  configVersion: 1,
  currency: 'VND',
  parameters: {
    deployFee: 10, areaFreeHa: 1, areaStepHa: 1, areaStepPrice: 1, heightFreeM: 1, heightPricePerM: 1,
    heightMaxM: 50, photoPrice: 1, photoMin: 2, clipPrice: 1, clipBlockSeconds: 30, clipBlockPrice: 1,
  },
  observationTypes: [{ code: 'TOWER', nameVi: 'Cột', nameEn: 'Tower', description: '', basePrice: 1 }],
  difficultyLevels: [],
}
const center: [number, number] = [106.6912, 10.6402]
const item = (patch: Partial<MonitoringItemDraft> = {}): MonitoringItemDraft => ({
  id: 'item-1', name: 'Cột 1', observationTypeCode: 'TOWER', heightM: 10, pin: center, footprint: null,
  monitoringDescription: 'Kiểm tra', referenceImageUrl: '', photoCount: 2, clipSeconds: [], ...patch,
})
const validStep2 = (monitoringItems: MonitoringItemDraft[]) => (c: ReturnType<typeof useCreateOrderWizard>['f']['form']) => ({
  ...c,
  coverageArea: circleCoverageArea(center, 100),
  coverageAreaShape: 'CIRCLE' as const,
  coverageAreaCenter: center,
  radiusM: 100,
  serviceId: 's',
  flightPurpose: 'CONSTRUCTION_MONITORING' as const,
  description: 'Theo dõi mái',
  latitude: '10.6402',
  longitude: '106.6912',
  locationStatus: 'confirmed' as const,
  locationConfirmedAt: 'confirmed',
  address: 'Test site',
  normalizedAddress: 'Test site',
  monitoringItems,
})

beforeEach(() => {
  localStorage.removeItem(CREATE_ORDER_DRAFT_STORAGE_KEY)
  vi.spyOn(customerApi, 'listServices').mockResolvedValue([{ id: 's', name: 'S', defaultPrice: 0 }])
  vi.spyOn(customerApi, 'listPreferredTimes').mockResolvedValue([])
  vi.spyOn(customerApi, 'listServiceDeliverables').mockResolvedValue([])
  vi.spyOn(itemPricingApi, 'preview').mockResolvedValue({
    configVersion: 1,
    breakdown: { configVersion: 1, currency: 'VND', lines: [], orderLevelSubtotal: 0, itemSubtotals: [], subtotalBeforeVat: 1, vatConfirmed: false },
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  localStorage.removeItem(CREATE_ORDER_DRAFT_STORAGE_KEY)
})

const MESSAGE = 'Chưa có bảng giá. Vui lòng liên hệ quản trị viên.'
const unconfigured = {
  ...catalog, configured: false, parameters: null, observationTypes: [], difficultyLevels: [],
} as unknown as ItemPricingCatalog

describe('no price list yet', () => {
  it('blocks continue and submit with the reason', async () => {
    vi.spyOn(itemPricingApi, 'catalog').mockResolvedValue(unconfigured)
    const create = vi.spyOn(customerApi, 'createOrder')
    const { result } = renderHook(useCreateOrderWizard)
    await waitFor(() => expect(result.current.items.notConfigured).toBe(true))
    act(() => {
      result.current.f.setForm(validStep2([item()]))
      result.current.f.setStep(2)
    })
    expect(result.current.items.catalog).toBeNull()
    expect(result.current.items.catalogError).toBe(false)
    expect(result.current.items.blockedMessage).toBe(MESSAGE)
    act(() => result.current.wizard.next())
    expect(result.current.f.step).toBe(2)
    await act(async () => void (await result.current.submit.submit()))
    expect(create).not.toHaveBeenCalled()
  })

  it('treats a 409 from the preview the same way', async () => {
    vi.spyOn(itemPricingApi, 'catalog').mockResolvedValue(catalog)
    vi.mocked(itemPricingApi.preview).mockRejectedValue(
      new ApiError(MESSAGE, { status: 409, code: 'ITEM_PRICING_NOT_CONFIGURED', method: 'POST', path: '/api/item-pricing/preview' }),
    )
    const { result } = renderHook(useCreateOrderWizard)
    await waitFor(() => expect(result.current.items.catalog).not.toBeNull())
    act(() => result.current.f.setForm(validStep2([item()])))
    await waitFor(() => expect(result.current.items.blocker).toEqual({ kind: 'notConfigured' }))
    expect(result.current.items.blockedMessage).toBe(MESSAGE)
  })
})
