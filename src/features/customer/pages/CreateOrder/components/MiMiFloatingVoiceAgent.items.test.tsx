import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MiMiFloatingVoiceAgent } from './MiMiFloatingVoiceAgent'
import { createDefaultForm } from '../../../lib/createOrder/draftStorage'
import { formatVnd } from '../../../lib/createOrder/itemPricing'
import type { MimiQuoteSnapshot } from '../../../lib/createOrder/mimiItemTools'
import type { FormState, MonitoringItemDraft, Step } from '../../../lib/createOrder/types'
import type { ItemPricingBreakdown, ItemPricingCatalog } from '../../../api/itemPricingApi'
import * as httpClient from '../../../../../shared/api/httpClient'

vi.mock('./AIAnimatedMascot', () => ({
  AIAnimatedMascot: () => <div data-testid="mimi-mascot-mock" />,
}))

const SERVICES = [{ id: 'svc-build', name: 'Giám sát công trình', isActive: true }]

// Fixture numbers only; the real catalog is configured by the admins.
const CATALOG: ItemPricingCatalog = {
  configVersion: 1,
  currency: 'VND',
  parameters: {
    deployFee: 11,
    areaFreeHa: 1,
    areaStepHa: 1,
    areaStepPrice: 2,
    heightFreeM: 5,
    heightPricePerM: 3,
    heightMaxM: 40,
    photoPrice: 4,
    photoMin: 3,
    clipPrice: 5,
    clipBlockSeconds: 30,
    clipBlockPrice: 6,
  },
  observationTypes: [{ code: 'ROOF', nameVi: 'Mái nhà', nameEn: 'Roof', basePrice: 7 }],
  difficultyLevels: [],
}

const BREAKDOWN: ItemPricingBreakdown = {
  configVersion: 1,
  currency: 'VND',
  lines: [{ code: 'DEPLOY', labelVi: 'Phí triển khai', labelEn: 'Deployment fee', quantity: 1, unitPrice: 11, amount: 11, level: 'ORDER' }],
  orderLevelSubtotal: 11,
  itemSubtotals: [],
  subtotalBeforeVat: 55,
  vatConfirmed: false,
}

const EXISTING: MonitoringItemDraft = {
  id: 'i1',
  name: 'Mái kho A',
  observationTypeCode: 'ROOF',
  heightM: 10,
  pin: null,
  footprint: null,
  monitoringDescription: '',
  referenceImageUrl: '',
  photoCount: 3,
  clipSeconds: [],
}

function Harness({ quote, initialItems = [] }: { quote: MimiQuoteSnapshot; initialItems?: MonitoringItemDraft[] }) {
  const [form, setForm] = useState<FormState>(() => ({ ...createDefaultForm(), serviceId: 'svc-build', monitoringItems: initialItems }))
  const [step, setStep] = useState<Step>(4)
  return (
    <div>
      <div data-testid="item-count">{(form.monitoringItems ?? []).length}</div>
      <div data-testid="item-height">{(form.monitoringItems ?? [])[0]?.heightM ?? 'NONE'}</div>
      <div data-testid="item-photos">{(form.monitoringItems ?? [])[0]?.photoCount ?? 'NONE'}</div>
      <div data-testid="real-step">{step}</div>
      <MiMiFloatingVoiceAgent
        form={form}
        setForm={setForm}
        step={step}
        onOpenStep={setStep}
        services={SERVICES}
        preferredTimes={[]}
        stepValidity={{ 1: true, 2: false, 3: false, 4: false, 5: false, 6: false }}
        checklistValid={false}
        itemCatalog={CATALOG}
        itemQuote={quote}
        onRequestFinalConfirm={vi.fn()}
      />
    </div>
  )
}

async function say(text: string) {
  const input = screen.getByTestId('mimi-text-input')
  fireEvent.change(input, { target: { value: text } })
  fireEvent.submit(input.closest('form')!)
}

describe('MiMiFloatingVoiceAgent item tools', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(httpClient, 'apiRequest').mockImplementation(async (url: string) => {
      if (url === '/api/customer/order-conversations') return { id: 'sess-mimi-items' } as never
      if (url.endsWith('/speech') || url.endsWith('/speech/stream')) throw new Error('speech disabled in tests')
      return {} as never
    })
  })

  it('adds an item by natural-language type, clamps photos to the catalog minimum and opens step 2', async () => {
    render(<Harness quote={{ status: 'idle', breakdown: null, itemIds: [] }} />)
    fireEvent.click(screen.getByTestId('mimi-launcher-btn'))
    fireEvent.click(screen.getByTestId('mimi-history-btn'))
    await say('Thêm hạng mục mái nhà cao 12 mét 1 ảnh')
    await waitFor(() => expect(screen.getByTestId('item-count').textContent).toBe('1'))
    expect(screen.getByTestId('item-height').textContent).toBe('12')
    expect(screen.getByTestId('item-photos').textContent).toBe(String(CATALOG.parameters.photoMin))
    await waitFor(() => expect(screen.getByTestId('real-step').textContent).toBe('2'))
    expect(screen.getByTestId('mimi-voice-overlay').textContent).toMatch(/Ghim điểm|Khoanh item/)
  })

  it('reads the live quotation from the wizard preview state without computing anything itself', async () => {
    render(<Harness quote={{ status: 'ready', breakdown: BREAKDOWN, itemIds: ['i1'] }} initialItems={[EXISTING]} />)
    fireEvent.click(screen.getByTestId('mimi-launcher-btn'))
    fireEvent.click(screen.getByTestId('mimi-history-btn'))
    await say('Báo giá hiện tại là bao nhiêu?')
    await waitFor(() => expect((screen.getByTestId('mimi-voice-overlay').textContent ?? '').replace(/[.,\s\u00a0]/g, '')).toContain(formatVnd(BREAKDOWN.subtotalBeforeVat).replace(/\D/g, '')))
    expect(screen.getByTestId('item-count').textContent).toBe('1')
  })

  function routeWith(itemAction: Record<string, unknown>) {
    vi.spyOn(httpClient, 'apiRequest').mockImplementation(async (url: string) => {
      if (url === '/api/customer/order-conversations') return { id: 'sess-mimi-items' } as never
      if (url.endsWith('/mimi-route'))
        return {
          handled: true,
          intent: 'ITEM_ACTION',
          reply: 'Dạ, xong rồi nha.',
          draftPatch: {},
          navigation: 'NONE',
          targetStep: null,
          mapAction: { type: 'NONE' },
          itemAction,
          openSubmitConfirm: false,
        } as never
      if (url.endsWith('/speech') || url.endsWith('/speech/stream')) throw new Error('speech disabled in tests')
      return {} as never
    })
  }

  it('applies the router item action through the item tools and opens step 2', async () => {
    routeWith({ type: 'update', itemIndex: 1, name: null, observationTypeCode: null, heightM: 15, photoCount: 1 })
    render(<Harness quote={{ status: 'idle', breakdown: null, itemIds: [] }} initialItems={[EXISTING]} />)
    fireEvent.click(screen.getByTestId('mimi-launcher-btn'))
    fireEvent.click(screen.getByTestId('mimi-history-btn'))
    await say('Cái đầu tiên nâng lên giúp mình nha')
    await waitFor(() => expect(screen.getByTestId('item-height').textContent).toBe('15'))
    expect(screen.getByTestId('item-photos').textContent).toBe(String(CATALOG.parameters.photoMin))
    await waitFor(() => expect(screen.getByTestId('real-step').textContent).toBe('2'))
  })

  it('keeps the draft and says why when the item tools refuse the router value', async () => {
    routeWith({ type: 'update', itemIndex: 1, heightM: 999 })
    render(<Harness quote={{ status: 'idle', breakdown: null, itemIds: [] }} initialItems={[EXISTING]} />)
    fireEvent.click(screen.getByTestId('mimi-launcher-btn'))
    fireEvent.click(screen.getByTestId('mimi-history-btn'))
    await say('Cái đầu tiên nâng lên giúp mình nha')
    await waitFor(() => expect(screen.getByTestId('mimi-voice-overlay').textContent).toMatch(/Chiều cao tối đa/))
    expect(screen.getByTestId('item-height').textContent).toBe('10')
    expect(screen.getByTestId('real-step').textContent).toBe('4')
  })
})
