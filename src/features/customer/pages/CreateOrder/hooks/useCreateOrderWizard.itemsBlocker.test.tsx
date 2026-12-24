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

describe('why the items step will not advance', () => {
  it('names the invalid item and flags the step on next, and on a tab jump to a reached step', async () => {
    vi.spyOn(itemPricingApi, 'catalog').mockResolvedValue(catalog)
    const { result } = renderHook(useCreateOrderWizard)
    await waitFor(() => expect(result.current.items.catalog).not.toBeNull())
    act(() => {
      result.current.f.setStep(4) // reaches step 4, then back to 2: tab 4 is a reached tab
      result.current.f.setForm(validStep2([item(), item({ id: 'b', name: 'Mái B', monitoringDescription: '' })]))
    })
    act(() => result.current.f.setStep(2))
    expect(result.current.items.blockedMessage).toBe('2. Mái B: Mô tả cần giám sát như thế nào.')
    expect(result.current.items.blockedAction).toBeNull()

    act(() => result.current.wizard.next())
    expect(result.current.f.step).toBe(2)
    expect(result.current.f.errors.monitoringItems).toBeTruthy()

    act(() => result.current.f.setErrors({}))
    act(() => result.current.wizard.goTo(4))
    expect(result.current.f.step).toBe(2)
    expect(result.current.f.errors.monitoringItems).toBeTruthy()
  })

  it('says the price list failed and offers a retry that reloads it', async () => {
    vi.spyOn(itemPricingApi, 'catalog').mockRejectedValue(new Error('down'))
    const { result } = renderHook(useCreateOrderWizard)
    await waitFor(() => expect(result.current.items.catalogError).toBe(true))
    expect(result.current.items.blockedMessage).toBe('Không tải được bảng giá hạng mục nên chưa thể kiểm tra các item.')
    expect(result.current.items.blockedAction?.label).toBe('Thử lại')
    vi.mocked(itemPricingApi.catalog).mockResolvedValue(catalog)
    act(() => result.current.items.blockedAction?.onClick())
    await waitFor(() => expect(result.current.items.catalog).not.toBeNull())
    expect(result.current.items.blocker).toEqual({ kind: 'empty' })
  })

  it('says the price list is still loading', () => {
    vi.spyOn(itemPricingApi, 'catalog').mockReturnValue(new Promise(() => undefined))
    const { result } = renderHook(useCreateOrderWizard)
    expect(result.current.items.blockedMessage).toBe('Đang tải bảng giá hạng mục, chưa thể kiểm tra các item…')
  })
})
