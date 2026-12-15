import { describe, expect, it } from 'vitest'
import {
  createProactiveMemory,
  processProactiveTurn,
} from '../proactiveWorkflowEngine'
import { createDefaultForm } from '../draftStorage'

const SERVICES = [
  { id: 'svc-factory', name: 'Kiểm tra nhà xưởng', defaultPrice: 2_700_000, description: 'Kiểm tra mái, kết cấu bên ngoài bằng drone.' },
  { id: 'svc-area', name: 'Giám sát khu vực', defaultPrice: 2_500_000, description: 'Quan sát tổng thể, ghi nhận hiện trạng khu vực.' },
  { id: 'svc-forest', name: 'Giám sát rừng', defaultPrice: 4_000_000, description: 'Quan sát hiện trạng rừng và thảm thực vật.' },
  { id: 'svc-build', name: 'Giám sát công trình', defaultPrice: 3_500_000, description: 'Ghi nhận hiện trạng và tiến độ thi công.' },
]

describe('MiMi Step 1 — No default service + Consultation before Selection', () => {
  it('starts with empty serviceId, consults without auto-selecting, then selects upon user confirmation', () => {
    const form = createDefaultForm()
    expect(form.serviceId).toBe('')

    const memory = createProactiveMemory(true)

    // Turn 1: General consultation
    const t1 = processProactiveTurn('Tư vấn giúp mình chọn dịch vụ đi', {
      form,
      step: 1,
      services: SERVICES,
      preferredTimes: [],
      stepValidity: { 1: false },
      checklistValid: false,
      memory,
    })
    expect(t1.intent).toBe('CONSULTATION')
    expect(t1.nextForm.serviceId).toBe('')
    expect(t1.reply).toContain('Kiểm tra nhà xưởng')
    expect(t1.reply).toContain('Giám sát công trình')

    // Turn 2: Need-based consultation (should recommend Kiểm tra nhà xưởng WITHOUT auto-ticking)
    const t2 = processProactiveTurn('Mình muốn bay kiểm tra mái nhà xưởng thì nên chọn gói nào?', {
      form: t1.nextForm,
      step: 1,
      services: SERVICES,
      preferredTimes: [],
      stepValidity: { 1: false },
      checklistValid: false,
      memory,
    })
    expect(t2.intent).toBe('CONSULTATION')
    expect(t2.nextForm.serviceId).toBe('')
    expect(memory.recommendedServiceId).toBe('svc-factory')
    expect(t2.reply).toContain('Kiểm tra nhà xưởng')
    expect(t2.reply).toContain('luôn không')

    // Turn 3: User confirms recommended service -> ticks serviceId and moves to flightPurpose
    const t3 = processProactiveTurn('Ừ chọn gói đó đi', {
      form: t2.nextForm,
      step: 1,
      services: SERVICES,
      preferredTimes: [],
      stepValidity: { 1: false },
      checklistValid: false,
      memory,
    })
    expect(t3.intent).toBe('SELECT_RECOMMENDED_SERVICE')
    expect(t3.nextForm.serviceId).toBe('svc-factory')
    expect(memory.recommendedServiceId).toBeNull()
    expect(t3.reply).toContain('Kiểm tra nhà xưởng')
  })

  it('recommends cheapest service on price-consultation and selects when confirmed', () => {
    const form = createDefaultForm()
    const memory = createProactiveMemory(true)

    const t1 = processProactiveTurn('Gói nào rẻ nhất vậy MiMi?', {
      form,
      step: 1,
      services: SERVICES,
      preferredTimes: [],
      stepValidity: { 1: false },
      checklistValid: false,
      memory,
    })
    expect(t1.intent).toBe('CONSULTATION')
    expect(t1.nextForm.serviceId).toBe('')
    expect(memory.recommendedServiceId).toBe('svc-area')
    expect(t1.reply).toContain('Giám sát khu vực')

    const t2 = processProactiveTurn('Ok chọn luôn', {
      form: t1.nextForm,
      step: 1,
      services: SERVICES,
      preferredTimes: [],
      stepValidity: { 1: false },
      checklistValid: false,
      memory,
    })
    expect(t2.nextForm.serviceId).toBe('svc-area')
  })

  it('recognizes "Tôi muốn giám sát ở trên cao." as SURVEY_MONITORING and never re-asks flightPurpose on Step 2', () => {
    const memory = createProactiveMemory(true)
    memory.lastAskedFieldId = 'flightPurpose'

    const form1 = { ...createDefaultForm(), serviceId: 'svc-build', flightPurpose: 'AREA_MONITORING' as const }
    const tPurpose = processProactiveTurn('Tôi muốn giám sát ở trên cao.', {
      form: form1,
      step: 1,
      services: SERVICES,
      preferredTimes: [],
      stepValidity: { 1: true },
      checklistValid: false,
      memory,
    })
    expect(tPurpose.nextForm.flightPurpose).toBe('SURVEY_MONITORING')

    // Now simulate user manually moving to Step 2 with stale memory.lastAskedFieldId = 'flightPurpose'
    memory.lastAskedFieldId = 'flightPurpose'
    const formStep2 = {
      ...tPurpose.nextForm,
      address: '13/12 Đường Số 28, Cát Lái, Hồ Chí Minh',
      latitude: '10.77',
      longitude: '106.79',
      locationStatus: 'confirmed' as const,
      coverageAreaShape: 'RECTANGLE' as const,
      coverageArea: { type: 'Polygon' as const, coordinates: [[[106.7, 10.7], [106.71, 10.7], [106.71, 10.71], [106.7, 10.71], [106.7, 10.7]]] as Array<Array<[number, number]>> },
    }
    const tStep2 = processProactiveTurn('Chọn rồi.', {
      form: formStep2,
      step: 2,
      services: SERVICES,
      preferredTimes: [],
      stepValidity: { 1: true, 2: true },
      checklistValid: false,
      memory,
    })
    expect(tStep2.intent).not.toBe('INVALID_FLIGHT_PURPOSE')
    expect(tStep2.reply).not.toContain('mục đích nào gần nhất')
    expect(tStep2.nextStep).toBe(3)
  })
})
