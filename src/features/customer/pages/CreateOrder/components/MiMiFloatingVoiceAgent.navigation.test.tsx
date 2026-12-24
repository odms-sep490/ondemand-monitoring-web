import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MiMiFloatingVoiceAgent } from './MiMiFloatingVoiceAgent'
import { createDefaultForm } from '../../../lib/createOrder/draftStorage'
import { circleCoverageArea } from '../../../lib/createOrder/coverageGeometry'
import type { FormState, MonitoringItemDraft, Step } from '../../../lib/createOrder/types'
import type { ItemPricingCatalog } from '../../../api/itemPricingApi'
import * as httpClient from '../../../../../shared/api/httpClient'

vi.mock('./AIAnimatedMascot', () => ({
  AIAnimatedMascot: () => <div data-testid="mimi-mascot-mock" />,
}))

const SERVICES = [{ id: 'svc-build', name: 'Giám sát công trình', isActive: true }]
const center: [number, number] = [106.6912, 10.6402]

const CATALOG: ItemPricingCatalog = {
  configVersion: 1,
  currency: 'VND',
  parameters: {
    deployFee: 11, areaFreeHa: 1, areaStepHa: 1, areaStepPrice: 2, heightFreeM: 5, heightPricePerM: 3,
    heightMaxM: 40, photoPrice: 4, photoMin: 3, clipPrice: 5, clipBlockSeconds: 30, clipBlockPrice: 6,
  },
  observationTypes: [{ code: 'ROOF', nameVi: 'Mái nhà', nameEn: 'Roof', basePrice: 7 }],
  difficultyLevels: [],
}

/** Pinned inside the area but without a description: one spoken sentence makes it valid. */
const ALMOST_VALID: MonitoringItemDraft = {
  id: 'i1', name: 'Mái kho A', observationTypeCode: 'ROOF', heightM: 10, pin: center, footprint: null,
  monitoringDescription: '', referenceImageUrl: '', photoCount: 3, photoDescriptions: ['ảnh 1', 'ảnh 2', 'ảnh 3'], clips: [],
}

function Harness() {
  const [form, setForm] = useState<FormState>(() => ({
    ...createDefaultForm(),
    serviceId: 'svc-build',
    coverageArea: circleCoverageArea(center, 100),
    monitoringItems: [ALMOST_VALID],
  }))
  const [step, setStep] = useState<Step>(2)
  return (
    <div>
      <div data-testid="real-step">{step}</div>
      <div data-testid="item-desc">{(form.monitoringItems ?? [])[0]?.monitoringDescription ?? ''}</div>
      <MiMiFloatingVoiceAgent
        form={form}
        setForm={setForm}
        step={step}
        onOpenStep={setStep}
        services={SERVICES}
        preferredTimes={[]}
        // The render that starts the turn still sees the item as incomplete.
        stepValidity={{ 1: true, 2: false, 3: false, 4: false, 5: false, 6: false }}
        checklistValid={false}
        itemCatalog={CATALOG}
        itemQuote={{ status: 'idle', breakdown: null, itemIds: [] }}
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

describe('MiMi navigation judged on the post-action form', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(httpClient, 'apiRequest').mockImplementation(async (url: string) => {
      if (url === '/api/customer/order-conversations') return { id: 'sess-mimi-nav' } as never
      if (url.endsWith('/speech') || url.endsWith('/speech/stream')) throw new Error('speech disabled in tests')
      return {} as never
    })
  })

  it('fixes the item and moves on in one turn ("…rồi tiếp tục")', async () => {
    render(<Harness />)
    fireEvent.click(screen.getByTestId('mimi-launcher-btn'))
    fireEvent.click(screen.getByTestId('mimi-history-btn'))
    await say('Đặt mô tả hạng mục 1 là kiểm tra mái rồi tiếp tục')
    await waitFor(() => expect(screen.getByTestId('item-desc').textContent).toBe('kiểm tra mái'))
    await waitFor(() => expect(screen.getByTestId('real-step').textContent).toBe('4'))
  })

  it('stays on step 2 and says why when the item is still incomplete after the change', async () => {
    render(<Harness />)
    fireEvent.click(screen.getByTestId('mimi-launcher-btn'))
    fireEvent.click(screen.getByTestId('mimi-history-btn'))
    await say('Đổi chiều cao hạng mục 1 thành 12 mét rồi tiếp tục')
    await waitFor(() => expect(screen.getByTestId('mimi-voice-overlay').textContent).toMatch(/Mình vẫn đang ở bước 2/))
    expect(screen.getByTestId('real-step').textContent).toBe('2')
  })
})
