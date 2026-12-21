import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { customerApi } from '../../../api/customerApi'
import {
  itemPricingApi,
  type ItemPricingCatalog,
} from '../../../api/itemPricingApi'
import {
  CREATE_ORDER_DRAFT_STORAGE_KEY,
  createDefaultForm,
} from '../../../lib/createOrder/draftStorage'
import { pricingAreaHa } from '../../../lib/createOrder/payload'
import { circleCoverageArea } from '../../../lib/createOrder/coverageGeometry'
import { useCreateOrderWizard } from './useCreateOrderWizard'
import { buildOrderPayload } from '../../../lib/createOrder/payload'
import type { OrderAgentSession } from '../../../lib/createOrder/orderAgent'
import type { MonitoringItemDraft } from '../../../lib/createOrder/types'

// Fixture numbers only; production code never embeds prices.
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

function item(patch: Partial<MonitoringItemDraft> = {}): MonitoringItemDraft {
  return {
    id: 'item-1',
    name: 'Cột 1',
    observationTypeCode: 'TOWER',
    heightM: 10,
    pin: [106.6912, 10.6402],
    footprint: null,
    monitoringDescription: 'Kiểm tra',
    referenceImageUrl: '',
    photoCount: 2,
    clipSeconds: [],
    ...patch,
  }
}

function circleArea(areaHa: number) {
  const radiusM = Math.sqrt((areaHa * 10_000) / Math.PI)
  const center: [number, number] = [106.6912, 10.6402]
  return {
    radiusM,
    coverageAreaShape: 'CIRCLE' as const,
    coverageAreaCenter: center,
    coverageArea: circleCoverageArea(center, radiusM),
  }
}

beforeEach(() => {
  localStorage.removeItem(CREATE_ORDER_DRAFT_STORAGE_KEY)
  vi.spyOn(customerApi, 'listServices').mockResolvedValue([
    { id: 'construction', name: 'Giám sát công trình', defaultPrice: 0 },
    { id: 'other-service', name: 'Other service', defaultPrice: 0 },
  ])
  vi.spyOn(customerApi, 'listPreferredTimes').mockResolvedValue([])
  vi.spyOn(customerApi, 'listServiceDeliverables').mockResolvedValue([])
  vi.spyOn(itemPricingApi, 'catalog').mockResolvedValue(catalog)
  vi.spyOn(itemPricingApi, 'preview').mockImplementation(async (request) => ({
    configVersion: 1,
    breakdown: {
      configVersion: 1,
      currency: 'VND',
      lines: [],
      orderLevelSubtotal: 0,
      itemSubtotals: request.items.map((_, i) => ({ itemIndex: i + 1, subtotal: 0 })),
      subtotalBeforeVat: request.items.length,
      vatConfirmed: false,
    },
  }))
})
afterEach(() => {
  vi.restoreAllMocks()
  localStorage.removeItem(CREATE_ORDER_DRAFT_STORAGE_KEY)
})

it('applies all validated data once and opens the existing Review without calling createOrder when the items are valid',async()=>{
  vi.mocked(customerApi.listPreferredTimes).mockResolvedValue([{id:'CUSTOM:07:00-11:00',code:'MORNING',name:'Morning',startTime:'07:00',endTime:'11:00'}])
  vi.mocked(customerApi.listServiceDeliverables).mockResolvedValue([{id:'link',serviceId:'construction',deliverableTypeId:'photo',deliverableTypeName:'Photo'}])
  const create=vi.spyOn(customerApi,'createOrder')
  const {result}=renderHook(useCreateOrderWizard)
  await waitFor(()=>expect(result.current.meta.services).toHaveLength(2))
  act(()=>result.current.f.update('serviceId','construction'))
  await waitFor(()=>expect(result.current.meta.deliverables).toHaveLength(1))
  act(()=>result.current.f.setForm(current=>({...current,
    ...circleArea(1),latitude:'10.6402',longitude:'106.6912',locationStatus:'confirmed',locationConfirmedAt:'confirmed',
    address:'Test site',normalizedAddress:'Test site',flightPurpose:'CONSTRUCTION_MONITORING',description:'Theo dõi mái',
    siteContactName:'Customer',siteContactPhone:'0901234567',accessNotes:'Gate',monitoringRelationship:'OWNER',
    monitoringAuthorizationConfirmed:true,termsAccepted:true,preferredTimeId:'CUSTOM:07:00-11:00',deliverableTypeId:'photo',
    monitoringItems:[item()],
  })))
  await waitFor(()=>expect(result.current.f.form.preferredTimeId).toBe('CUSTOM:07:00-11:00'))
  const before=result.current.f.form
  const canonicalDraft={...buildOrderPayload({form:before,score:result.current.score,mediaTotals:result.current.items.mediaTotals,
    deliverableOptions:result.current.meta.deliverables}),
    // The assistant's server draft still carries legacy checklist rows; they are ignored by item pricing.
    checklistItems:[{contentOverride:'Legacy',requestedImageCount:1,requestedVideoCount:0}]}
  const session:OrderAgentSession={id:'session',revision:9,expiresAt:'2099-01-01',state:{messages:[],confirmedFields:{},pendingChanges:{},readyForReview:true,canonicalDraft}}
  act(()=>result.current.applyValidatedAgentDraft(session,before))
  expect(result.current.f.step).toBe(6)
  expect(result.current.f.form.coverageArea).toEqual(before.coverageArea)
  expect(JSON.parse(localStorage.getItem(CREATE_ORDER_DRAFT_STORAGE_KEY)!).step).toBe(6)
  expect(create).not.toHaveBeenCalled()
  const applied=result.current.f.form
  const storage=vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new DOMException('Full','QuotaExceededError')})
  expect(()=>result.current.applyValidatedAgentDraft(session,applied)).toThrow('Chưa lưu được bản nháp')
  expect(result.current.f.form).toBe(applied)
  expect(result.current.f.step).toBe(6)
  storage.mockRestore()
  act(()=>result.current.wizard.goTo(4))
  expect(result.current.f.step).toBe(4)
  expect(create).not.toHaveBeenCalled()
})

it('sends the customer to step 2 to add items when the server draft has none (checklist rows are ignored)',async()=>{
  vi.mocked(customerApi.listPreferredTimes).mockResolvedValue([{id:'CUSTOM:07:00-11:00',code:'MORNING',name:'Morning',startTime:'07:00',endTime:'11:00'}])
  vi.mocked(customerApi.listServiceDeliverables).mockResolvedValue([{id:'link',serviceId:'construction',deliverableTypeId:'photo',deliverableTypeName:'Photo'}])
  const {result}=renderHook(useCreateOrderWizard)
  await waitFor(()=>expect(result.current.meta.services).toHaveLength(2))
  act(()=>result.current.f.update('serviceId','construction'))
  await waitFor(()=>expect(result.current.meta.deliverables).toHaveLength(1))
  act(()=>result.current.f.setForm(current=>({...current,
    ...circleArea(1),latitude:'10.6402',longitude:'106.6912',locationStatus:'confirmed',locationConfirmedAt:'confirmed',
    address:'Test site',normalizedAddress:'Test site',flightPurpose:'CONSTRUCTION_MONITORING',description:'Theo dõi mái',
    siteContactName:'Customer',siteContactPhone:'0901234567',accessNotes:'Gate',monitoringRelationship:'OWNER',
    monitoringAuthorizationConfirmed:true,termsAccepted:true,preferredTimeId:'CUSTOM:07:00-11:00',deliverableTypeId:'photo',
  })))
  await waitFor(()=>expect(result.current.f.form.preferredTimeId).toBe('CUSTOM:07:00-11:00'))
  await waitFor(()=>expect(result.current.items.catalog).not.toBeNull())
  const before=result.current.f.form
  const canonicalDraft={...buildOrderPayload({form:before,score:result.current.score,mediaTotals:result.current.items.mediaTotals,
    deliverableOptions:result.current.meta.deliverables}),
    checklistItems:[{contentOverride:'Legacy',requestedImageCount:1,requestedVideoCount:0}]}
  const session:OrderAgentSession={id:'session',revision:9,expiresAt:'2099-01-01',state:{messages:[],confirmedFields:{},pendingChanges:{},readyForReview:true,canonicalDraft}}
  let outcome:{nextStep:number;needsItems:boolean}|undefined
  act(()=>{outcome=result.current.applyValidatedAgentDraft(session,before)})
  expect(outcome).toEqual({nextStep:2,needsItems:true})
  expect(result.current.f.step).toBe(2)
  expect(result.current.f.form.monitoringItems??[]).toHaveLength(0)
  expect(result.current.f.form.coverageArea).toEqual(before.coverageArea)
  expect(JSON.parse(localStorage.getItem(CREATE_ORDER_DRAFT_STORAGE_KEY)!).step).toBe(2)
})

describe('item pricing in the customer wizard', () => {
  it('does not pick a service for the customer: the dropdown starts empty and the service is required', async () => {
    const { result } = renderHook(useCreateOrderWizard)
    await waitFor(() => expect(result.current.meta.services).toHaveLength(2))
    expect(result.current.f.form.serviceId).toBe('')
    let valid = true
    act(() => {
      valid = result.current.wizard.validate(2)
    })
    expect(valid).toBe(false)
    expect(result.current.f.errors.serviceId).toBeTruthy()
  })

  it('walks five steps: next and back skip the retired items id 3', () => {
    const { result } = renderHook(useCreateOrderWizard)
    expect(result.current.f.step).toBe(1)
    act(() => result.current.f.setStep(2))
    act(() => result.current.wizard.back())
    expect(result.current.f.step).toBe(1)
    act(() => result.current.f.setStep(3))
    expect(result.current.f.step).toBe(2)
    act(() => result.current.f.setStep(4))
    act(() => result.current.wizard.back())
    expect(result.current.f.step).toBe(2)
  })

  it('opens a saved step-3 draft on the merged step 2', async () => {
    localStorage.setItem(
      CREATE_ORDER_DRAFT_STORAGE_KEY,
      JSON.stringify({ step: 3, form: { ...createDefaultForm(), serviceId: 'other-service' } }),
    )
    const { result } = renderHook(useCreateOrderWizard)
    expect(result.current.f.step).toBe(2)
  })

  it('restores drafts saved before footprints existed with a null footprint', () => {
    const legacyItem = { ...item(), footprint: undefined }
    localStorage.setItem(
      CREATE_ORDER_DRAFT_STORAGE_KEY,
      JSON.stringify({ step: 2, form: { ...createDefaultForm(), monitoringItems: [legacyItem] } }),
    )
    const { result } = renderHook(useCreateOrderWizard)
    expect(result.current.items.list[0].footprint).toBeNull()
  })

  it('keeps a saved service that is still active', async () => {
    localStorage.setItem(
      CREATE_ORDER_DRAFT_STORAGE_KEY,
      JSON.stringify({ step: 1, form: { ...createDefaultForm(), serviceId: 'other-service' } }),
    )
    const { result } = renderHook(useCreateOrderWizard)
    await waitFor(() => expect(customerApi.listServices).toHaveBeenCalled())
    await waitFor(() => expect(result.current.meta.services).toHaveLength(2))
    expect(result.current.f.form.serviceId).toBe('other-service')
  })

  it('previews the confirmed area and priceable items, and clears when they are removed', async () => {
    const { result } = renderHook(useCreateOrderWizard)
    await waitFor(() => expect(result.current.items.catalog).not.toBeNull())
    expect(result.current.items.quote.status).toBe('idle')
    expect(itemPricingApi.preview).not.toHaveBeenCalled()

    act(() => result.current.f.setForm((current) => ({ ...current, ...circleArea(30) })))
    expect(result.current.items.quote.status).toBe('idle') // area alone is not enough

    act(() => result.current.items.setItems([item()]))
    await waitFor(() => expect(result.current.items.quote.status).toBe('ready'))
    const request = vi.mocked(itemPricingApi.preview).mock.lastCall![0]
    // Same polygon the create payload sends as monitoringArea.polygon; the server measures it.
    expect(request.areaPolygon).toEqual(result.current.f.form.coverageArea)
    expect(request.areaHa).toBeUndefined()
    expect(request.items).toEqual([{ observationTypeCode: 'TOWER', heightM: 10, photoCount: 2, clipSeconds: [] }])
  })

  it('debounces rapid edits into a single preview request', async () => {
    const { result } = renderHook(useCreateOrderWizard)
    act(() => result.current.f.setForm((current) => ({ ...current, ...circleArea(30) })))
    act(() => result.current.items.setItems([item({ heightM: 5 })]))
    act(() => result.current.items.setItems([item({ heightM: 6 })]))
    act(() => result.current.items.setItems([item({ heightM: 7 })]))
    await waitFor(() => expect(result.current.items.quote.status).toBe('ready'))
    expect(itemPricingApi.preview).toHaveBeenCalledTimes(1)
    expect(vi.mocked(itemPricingApi.preview).mock.lastCall![0].items[0].heightM).toBe(7)
    act(() => result.current.items.setItems([]))
    await waitFor(() => expect(result.current.items.quote.status).toBe('idle'))
    expect(result.current.items.quote.breakdown).toBeNull()
  })

  it('is valid only when every item has a pin inside the area and complete fields', async () => {
    const { result } = renderHook(useCreateOrderWizard)
    await waitFor(() => expect(result.current.items.catalog).not.toBeNull())
    act(() => result.current.f.setForm((current) => ({ ...current, ...circleArea(30) })))
    act(() => result.current.items.setItems([item()]))
    expect(result.current.items.valid).toBe(true)
    act(() => result.current.items.setItems([item({ pin: [107, 11] })]))
    expect(result.current.items.valid).toBe(false)
    act(() => result.current.items.setItems([]))
    expect(result.current.items.valid).toBe(false)
  })

  it.each(['unconfirmed', 'resolving', 'stale', 'error'] as const)(
    'treats a %s area as unavailable even when a radius exists',
    (locationStatus) => {
      expect(
        pricingAreaHa({
          ...createDefaultForm(),
          locationStatus,
          normalizedAddress: 'Old site',
          locationConfirmedAt: '2026-10-24T00:00:00Z',
        }),
      ).toBeUndefined()
    },
  )
})
