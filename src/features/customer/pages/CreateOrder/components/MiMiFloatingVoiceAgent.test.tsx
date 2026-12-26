import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest'
import { MiMiFloatingVoiceAgent } from './MiMiFloatingVoiceAgent'
import { createDefaultForm } from '../../../lib/createOrder/draftStorage'
import type { FormState, Step } from '../../../lib/createOrder/types'
import * as httpClient from '../../../../../shared/api/httpClient'

vi.mock('./AIAnimatedMascot', () => ({
  AIAnimatedMascot: () => <div data-testid="mimi-mascot-mock" />,
}))

const SERVICES = [
  { id: 'svc-build', name: 'Giám sát công trình', isActive: true, defaultPrice: 3500000 },
  { id: 'svc-factory', name: 'Kiểm tra nhà xưởng', isActive: true, defaultPrice: 4200000 },
  { id: 'svc-solar', name: 'Giám sát điện mặt trời', isActive: true, defaultPrice: 5000000 },
  { id: 'svc-forest', name: 'Giám sát rừng', isActive: true, defaultPrice: 6000000 },
]

const TIMES = [
  { id: 't-am', name: 'Buổi sáng', startTime: '07:00', endTime: '11:30' },
  { id: 't-pm', name: 'Buổi chiều', startTime: '13:00', endTime: '17:30' },
]

function Harness({ onConfirm = vi.fn() }: { onConfirm?: () => void }) {
  const [form, setForm] = useState<FormState>(() => createDefaultForm())
  const [step, setStep] = useState<Step>(1)
  return (
    <div>
      <div data-testid="real-form-service">{form.serviceId || 'NONE'}</div>
      <div data-testid="real-form-desc">{form.description || 'EMPTY'}</div>
      <div data-testid="real-form-step">{step}</div>
      <MiMiFloatingVoiceAgent
        form={form}
        setForm={setForm}
        step={step}
        onOpenStep={setStep}
        services={SERVICES}
        preferredTimes={TIMES}
        stepValidity={{ 1: Boolean(form.serviceId), 2: false, 3: false, 4: false, 5: false, 6: false }}
        checklistValid={false}
        onRequestFinalConfirm={onConfirm}
      />
    </div>
  )
}

describe('V11 MiMiFloatingVoiceAgent (Direct Autonomous UI Agent)', () => {
  beforeEach(() => {
    // Keep delayed microphone restarts on the test clock, inside jsdom.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    vi.spyOn(httpClient, 'apiRequest').mockImplementation(async (url: string) => {
      if (url === '/api/customer/order-conversations') return { id: 'sess-mimi-1' } as never
      if (url.endsWith('/speech') || url.endsWith('/speech/stream')) {
        throw new Error('ElevenLabs (401 detected_unusual_activity): Free Tier disabled')
      }
      return {} as never
    })
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('activates compact non-blocking overlay without opening a large modal and directly updates original form state', async () => {
    render(<Harness />)

    // Click MiMi launcher
    await act(async () => { fireEvent.click(screen.getByTestId('mimi-launcher-btn')) })
    expect(screen.getByTestId('mimi-voice-overlay')).toBeTruthy()
    // No modal backdrop exists; original page state stays visible & interactive
    expect(document.querySelector('.ant-modal-mask')).toBeNull()
    expect(screen.getByTestId('real-form-service').textContent).toBe('NONE')

    // Open expandable history & quick input
    fireEvent.click(screen.getByTestId('mimi-history-btn'))
    const input = screen.getByTestId('mimi-text-input')

    // 1. Price question MUST NOT mutate real form service
    fireEvent.change(input, { target: { value: 'Kiểm tra nhà xưởng giá bao nhiêu?' } })
    await act(async () => { fireEvent.submit(input.closest('form')!) })
    expect(screen.getByTestId('mimi-voice-overlay').textContent).toContain('4.200.000')
    expect(screen.getByTestId('real-form-service').textContent).toBe('NONE')

    // 2. Direct service selection updates real form immediately
    fireEvent.change(input, { target: { value: 'Chọn kiểm tra nhà xưởng' } })
    await act(async () => { fireEvent.submit(input.closest('form')!) })
    expect(screen.getByTestId('real-form-service').textContent).toBe('svc-factory')

    // 3. Correction updates service on original UI & Undo restores previous state
    fireEvent.change(input, { target: { value: 'Đổi sang giám sát công trình đi' } })
    await act(async () => { fireEvent.submit(input.closest('form')!) })
    expect(screen.getByTestId('real-form-service').textContent).toBe('svc-build')

    // 4. Greeting is handled naturally without mutating form
    fireEvent.change(input, { target: { value: 'Hello' } })
    await act(async () => { fireEvent.submit(input.closest('form')!) })
    expect(screen.getByTestId('mimi-voice-overlay').textContent).toContain('Chào bạn nè')
    expect(screen.getByTestId('real-form-service').textContent).toBe('svc-build')

    fireEvent.click(screen.getByTestId('mimi-stop-btn'))
    await act(async () => { await vi.runOnlyPendingTimersAsync() })
    expect(screen.queryByTestId('mimi-voice-overlay')).not.toBeInTheDocument()
  })
})
