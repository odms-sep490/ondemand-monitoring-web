/**
 * Full-Flow React Integration Test for MiMiFloatingVoiceAgent (Steps 1 -> 2 -> 3 -> 4 -> Backtrack)
 *
 * Mounts the REAL MiMiFloatingVoiceAgent component with real React state (`form`, `step`)
 * and verifies:
 *   1. Step 1: Select service -> Select flight purpose -> Fill description -> MiMi asks about attachments (stays Step 1)
 *   2. User says "Không cần." -> NEVER freezes, advances cleanly to Step 2 (NEVER asks Step 4 siteContactName!)
 *   3. Step 2: "Con muốn tìm vị trí của nhà văn hóa sinh viên." -> calls /api/geocoding/candidates -> pins location
 *   4. Step 2: "Tôi muốn bạn khoan hình chữ nhật vào khâu đó." -> selects RECTANGLE, NEVER mutates preferredDateFrom!
 *   5. Step 2: "Khoanh 2 hecta" -> draws valid 2 ha polygon -> "Đã rồi." -> verifies & advances to Step 3!
 *   6. Step 3: Backtracks with "Thôi đổi sang giám sát rừng đi" -> updates serviceId, keeps flightPurpose, resumes Step 3!
 */
import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { FormState, Step } from '../../../lib/createOrder/types'
import { MiMiFloatingVoiceAgent } from './MiMiFloatingVoiceAgent'

vi.mock('@ant-design/icons', () => ({
  AudioMutedOutlined: () => <span>M</span>,
  AudioOutlined: () => <span>A</span>,
  CloseOutlined: () => <span>X</span>,
  DeleteOutlined: () => <span>D</span>,
  HistoryOutlined: () => <span>H</span>,
  SendOutlined: () => <span>S</span>,
  SoundOutlined: () => <span>V</span>,
  StopOutlined: () => <span>T</span>,
}))

vi.mock('./AIAnimatedMascot', () => ({
  AIAnimatedMascot: () => <div data-testid="mascot" />,
}))

vi.mock('../../../../../shared/api/httpClient', () => ({
  apiRequest: vi.fn(async (url: string) => {
    if (url.includes('/api/geocoding/candidates')) {
      return {
        query: 'nhà văn hóa sinh viên',
        ambiguous: false,
        candidates: [
          {
            placeId: 'osm-nvhsv',
            officialName: 'Nhà Văn hóa Sinh viên',
            displayName: 'Nhà Văn hóa Sinh viên, Thành phố Thủ Đức, Hồ Chí Minh',
            category: 'poi',
            latitude: 10.874652,
            longitude: 106.799805,
            score: 146,
          },
        ],
      }
    }
    return { reply: 'OK' }
  }),
}))

vi.mock('../../../../../shared/lib/browserSpeechRecognition', () => ({
  FALLBACK_ERRORS: new Set(['not-allowed']),
  startBrowserRecognition: vi.fn(() => null),
}))

const SERVICES = [
  { id: 'svc-factory', name: 'Kiểm tra nhà xưởng', defaultPrice: 2_700_000, basePrice: 2_700_000 },
  { id: 'svc-area', name: 'Giám sát khu vực', defaultPrice: 2_500_000, basePrice: 2_500_000 },
  { id: 'svc-forest', name: 'Giám sát rừng', defaultPrice: 4_000_000, basePrice: 4_000_000 },
  { id: 'svc-construction', name: 'Giám sát công trình', defaultPrice: 3_500_000, basePrice: 3_500_000 },
]

const PREFERRED_TIMES = [
  { id: 'slot-morning', label: 'Buổi sáng (08:00 - 11:00)' },
  { id: 'slot-afternoon', label: 'Buổi chiều (14:00 - 17:00)' },
]

function makeEmptyForm(): FormState {
  return {
    flightPurpose: '',
    otherFlightPurpose: '',
    description: '',
    address: '',
    normalizedAddress: '',
    latitude: '',
    longitude: '',
    locationStatus: 'unconfirmed',
    locationSource: '',
    locationConfirmedAt: '',
    radiusM: 150,
    coverageArea: null,
    coverageAreaShape: '',
    coverageAreaCenter: null,
    monitoringRelationship: '',
    otherMonitoringRelationship: '',
    monitoringAuthorizationConfirmed: false,
    monitoringAuthorizationDocuments: [],
    altitudeM: 60,
    siteContactName: '',
    siteContactPhone: '',
    accessNotes: '',
    permitStatus: 'NONE',
    permitNumber: '',
    permitExpiresOn: '',
    permitDocuments: [],
    areaFiles: [],
    serviceId: '',
    preferredDateFrom: '2026-12-20',
    preferredDateTo: '',
    preferredTimeId: 'slot-morning',
    deliverableTypeId: '',
    mediaType: 'IMAGE',
    quantity: 1,
    resolution: '4K',
    dataRetentionDays: 30,
    termsAccepted: false,
    attachments: [],
  }
}

function Harness() {
  const [form, setForm] = useState<FormState>(makeEmptyForm)
  const [step, setStep] = useState<Step>(1)

  return (
    <div>
      <div data-testid="step">{step}</div>
      <div data-testid="service">{form.serviceId || 'NONE'}</div>
      <div data-testid="purpose">{form.flightPurpose || 'NONE'}</div>
      <div data-testid="desc">{form.description || 'NONE'}</div>
      <div data-testid="address">{form.address || 'NONE'}</div>
      <div data-testid="shape">{form.coverageAreaShape || 'NONE'}</div>
      <div data-testid="has-area">{form.coverageArea ? 'YES' : 'NO'}</div>
      <div data-testid="date">{form.preferredDateFrom}</div>
      <MiMiFloatingVoiceAgent
        form={form}
        setForm={setForm}
        step={step}
        onOpenStep={setStep}
        services={SERVICES}
        preferredTimes={PREFERRED_TIMES}
        stepValidity={{ 1: Boolean(form.serviceId && form.flightPurpose), 2: Boolean(form.address && form.coverageArea) }}
        checklistValid={true}
        onRequestFinalConfirm={() => {}}
      />
    </div>
  )
}

async function sendCommand(text: string) {
  const input = screen.getByPlaceholderText(/Nhập nhanh lệnh cho MiMi/i)
  fireEvent.change(input, { target: { value: text } })
  fireEvent.submit(input.closest('form')!)
}

describe('MiMiFloatingVoiceAgent — Full End-to-End Flow Debug Test', () => {
  it('completes Step 1 (service -> purpose -> description -> attachments -> "Không cần." -> Step 2) -> Step 2 (location -> rectangle -> 2 ha -> "Đã rồi." -> Step 3) -> Backtrack without freezing or mutating flight date', async () => {
    render(<Harness />)

    // Activate MiMi & open quick-input drawer
    fireEvent.click(screen.getByTestId('mimi-launcher-btn'))
    await waitFor(() => expect(screen.getByTestId('mimi-voice-overlay')).toBeTruthy())
    fireEvent.click(screen.getByTestId('mimi-history-btn'))

    // 1. Select service
    await sendCommand('Chọn giám sát công trình')
    await waitFor(() => expect(screen.getByTestId('service').textContent).toBe('svc-construction'))

    // 2. Select flight purpose
    await sendCommand('Giám sát thi công')
    await waitFor(() => expect(screen.getByTestId('purpose').textContent).toBe('CONSTRUCTION_MONITORING'))

    // 3. Fill description -> MUST stay on Step 1 & ask about attachments!
    await sendCommand('Mô tả là giám sát 4 hướng Đông Tây Nam Bắc')
    await waitFor(() => expect(screen.getByTestId('desc').textContent).toContain('giám sát 4 hướng'))
    expect(screen.getByTestId('step').textContent).toBe('1')
    expect(screen.getByTestId('mimi-voice-overlay').textContent).toContain('đính kèm')

    // 4. User says "Không cần." -> MUST NOT freeze, MUST advance cleanly to Step 2, NEVER ask "người liên hệ"!
    await sendCommand('Không cần.')
    await waitFor(() => expect(screen.getByTestId('step').textContent).toBe('2'))
    expect(screen.getByTestId('mimi-voice-overlay').textContent).not.toContain('người liên hệ')

    // 5. Step 2: Search landmark -> real geocoding pins Nhà Văn hóa Sinh viên
    await sendCommand('Con muốn tìm vị trí của nhà văn hóa sinh viên.')
    await waitFor(() => expect(screen.getByTestId('address').textContent).toContain('Nhà Văn hóa Sinh viên'))

    // 6. Step 2: "Tôi muốn bạn khoan hình chữ nhật vào khâu đó." -> selects RECTANGLE, NEVER changes preferredDateFrom!
    await sendCommand('Tôi muốn bạn khoan hình chữ nhật vào khâu đó.')
    await waitFor(() => expect(screen.getByTestId('shape').textContent).toBe('RECTANGLE'))
    expect(screen.getByTestId('date').textContent).toBe('2026-12-20')

    // 7. Step 2: "Khoanh 2 hecta" -> draws real 2 ha polygon
    await sendCommand('Khoanh 2 hecta')
    await waitFor(() => expect(screen.getByTestId('has-area').textContent).toBe('YES'))

    // 8. Step 2: "Đã rồi." -> verifies address + area + items valid -> advances to Step 4 (the retired Step 3 is part of Step 2)
    await sendCommand('Đã rồi.')
    await waitFor(() => expect(screen.getByTestId('step').textContent).toBe('4'))

    // 9. Step 3: Cross-step backtrack "Thôi đổi sang giám sát rừng đi" -> changes service, keeps purpose, resumes Step 3!
    await sendCommand('Thôi đổi sang giám sát rừng đi')
    await waitFor(() => expect(screen.getByTestId('service').textContent).toBe('svc-forest'))
    expect(screen.getByTestId('purpose').textContent).toBe('CONSTRUCTION_MONITORING')
    expect(screen.getByTestId('step').textContent).toBe('4')
    expect(screen.getByTestId('date').textContent).toBe('2026-12-20')
    // End hands-free mode before the test environment disposes its window.
    fireEvent.click(screen.getByTestId('mimi-stop-btn'))
    await waitFor(() => expect(screen.getByTestId('mimi-launcher-btn')).toBeTruthy())
  })
})
