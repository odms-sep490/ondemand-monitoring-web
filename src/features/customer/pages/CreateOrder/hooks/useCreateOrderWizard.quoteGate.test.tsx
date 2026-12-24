import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { customerApi } from '../../../api/customerApi'
import { itemPricingApi, type ItemPricingCatalog } from '../../../api/itemPricingApi'
import { circleCoverageArea } from '../../../lib/createOrder/coverageGeometry'
import { CREATE_ORDER_DRAFT_STORAGE_KEY } from '../../../lib/createOrder/draftStorage'
import type { MonitoringItemDraft } from '../../../lib/createOrder/types'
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
  monitoringDescription: 'Kiểm tra', referenceImageUrl: '', photoCount: 2, photoDescriptions: ['ảnh 1', 'ảnh 2'], clips: [], ...patch,
})
const breakdown = (subtotal: number) => ({
  configVersion: 1, currency: 'VND', lines: [], orderLevelSubtotal: 0, itemSubtotals: [],
  subtotalBeforeVat: subtotal, vatConfirmed: false,
})

beforeEach(() => {
  localStorage.removeItem(CREATE_ORDER_DRAFT_STORAGE_KEY)
  vi.spyOn(customerApi, 'listServices').mockResolvedValue([{ id: 's', name: 'S', defaultPrice: 0 }])
  vi.spyOn(customerApi, 'listPreferredTimes').mockResolvedValue([])
  vi.spyOn(customerApi, 'listServiceDeliverables').mockResolvedValue([])
  vi.spyOn(itemPricingApi, 'catalog').mockResolvedValue(catalog)
})
afterEach(() => {
  vi.restoreAllMocks()
  localStorage.removeItem(CREATE_ORDER_DRAFT_STORAGE_KEY)
})

describe('quotation gate on leaving step 2 and on submit', () => {
  it('blocks while recalculating or failed, releases when the fresh quotation is ready', async () => {
    vi.spyOn(itemPricingApi, 'preview').mockResolvedValueOnce({ configVersion: 1, breakdown: breakdown(100) })
    const { result } = renderHook(useCreateOrderWizard)
    await waitFor(() => expect(result.current.items.catalog).not.toBeNull())
    act(() => {
      result.current.f.setStep(2)
      result.current.f.setForm((c) => ({
        ...c,
        coverageArea: circleCoverageArea(center, 100),
        coverageAreaShape: 'CIRCLE',
        coverageAreaCenter: center,
        radiusM: 100,
        serviceId: 's',
        flightPurpose: 'CONSTRUCTION_MONITORING',
        description: 'Theo dõi mái',
        latitude: '10.6402',
        longitude: '106.6912',
        locationStatus: 'confirmed',
        locationConfirmedAt: 'confirmed',
        address: 'Test site',
        normalizedAddress: 'Test site',
        monitoringItems: [item()],
      }))
    })
    await waitFor(() => expect(result.current.items.quoteReady).toBe(true))
    expect(result.current.items.quoteBlocker).toBeNull()

    // An edit invalidates the shown total at once; it is blocked while the new quotation is calculating.
    vi.mocked(itemPricingApi.preview).mockRejectedValueOnce(new Error('network'))
    act(() => result.current.items.setItems([item({ heightM: 20 })]))
    expect(result.current.items.quoteReady).toBe(false)
    expect(result.current.items.quoteBlocker).toEqual({ kind: 'quotePending' })
    await waitFor(() => expect(result.current.items.quote.status).toBe('error'))
    expect(result.current.items.quoteBlocker).toEqual({ kind: 'quoteError' })

    // Leaving step 2 through the wizard is refused while blocked.
    act(() => result.current.wizard.next())
    expect(result.current.f.step).toBe(2)

    vi.mocked(itemPricingApi.preview).mockResolvedValueOnce({ configVersion: 1, breakdown: breakdown(250) })
    act(() => result.current.items.quote.retry())
    await waitFor(() => expect(result.current.items.quoteReady).toBe(true))
    expect(result.current.items.quoteBlocker).toBeNull()
  })

  it('refuses to submit and says why while the quotation is not ready', async () => {
    vi.spyOn(itemPricingApi, 'preview').mockRejectedValue(new Error('network'))
    const create = vi.spyOn(customerApi, 'createOrder')
    const { result } = renderHook(useCreateOrderWizard)
    await waitFor(() => expect(result.current.items.catalog).not.toBeNull())
    act(() => {
      result.current.f.setForm((c) => ({
        ...c,
        coverageArea: circleCoverageArea(center, 100),
        coverageAreaShape: 'CIRCLE',
        monitoringItems: [item()],
      }))
    })
    await waitFor(() => expect(result.current.items.quote.status).toBe('error'))
    await act(async () => {
      await result.current.submit.submit()
    })
    expect(create).not.toHaveBeenCalled()
    expect(result.current.f.submitError).toBe('Chưa tính được báo giá nên chưa thể tiếp tục.')
  })
})
