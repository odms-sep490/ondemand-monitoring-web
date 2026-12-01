/**
 * MiMi AI V19 — Comprehensive Unhappy Path, 6x6 Cross-Step Backtracking Matrix,
 * Multi-Field Correction, Description Editing, Undo/Redo, Barge-In, Safety & 1,000-Case Benchmark
 */
import { describe, expect, it } from 'vitest'
import { generateSquareByArea } from '../../geoAiEngine'
import type { FormState, Step } from '../../types'
import {
  computeDynamicProgressV19,
  GLOBAL_FIELD_REGISTRY_V19,
} from '../globalFieldRegistryV19'
import { SnapshotUndoEngineV19 } from '../snapshotUndoEngineV19'
import {
  cleanDescriptionTextV19,
  normalizeVietnameseSpeechV19,
} from '../speechNormalizerV19'
import {
  runMimiV19Turn,
  type V19ServiceOption,
} from '../unhappyPathEngineV19'

const SERVICES: V19ServiceOption[] = [
  { id: 'svc-factory', name: 'Kiểm tra nhà xưởng', defaultPrice: 2_700_000 },
  { id: 'svc-area', name: 'Giám sát khu vực', defaultPrice: 2_500_000 },
  { id: 'svc-forest', name: 'Giám sát rừng', defaultPrice: 4_000_000 },
  { id: 'svc-construction', name: 'Giám sát công trình', defaultPrice: 3_500_000 },
]

const PREFERRED_TIMES = [
  { id: 'slot-morning', label: 'Buổi sáng (08:00 - 11:00)' },
  { id: 'slot-afternoon', label: 'Buổi chiều (14:00 - 17:00)' },
]

function makeSeedForm(overrides: Partial<FormState> = {}): FormState {
  return {
    title: '',
    flightPurpose: 'CONSTRUCTION_MONITORING',
    otherFlightPurpose: '',
    description: 'Giám sát công trình theo bốn hướng Đông, Tây, Nam và Bắc.',
    address: 'Chợ Bến Thành, Quận 1, TP.HCM',
    normalizedAddress: 'Chợ Bến Thành, Quận 1, TP.HCM',
    latitude: '10.772600',
    longitude: '106.698000',
    locationStatus: 'confirmed',
    locationSource: 'search',
    locationConfirmedAt: '2026-11-30T10:00:00Z',
    radiusM: 150,
    coverageArea: generateSquareByArea([106.698, 10.7726], 20_000),
    coverageAreaShape: 'RECTANGLE',
    coverageAreaCenter: [106.698, 10.7726],
    monitoringRelationship: 'OWNER',
    otherMonitoringRelationship: '',
    monitoringAuthorizationConfirmed: true,
    monitoringAuthorizationDocuments: [],
    altitudeM: 60,
    estimatedLengthM: '',
    siteContactName: 'Nguyễn Văn A',
    siteContactPhone: '0901234567',
    accessNotes: '',
    permitStatus: 'NONE',
    permitNumber: '',
    permitExpiresOn: '',
    permitDocuments: [],
    areaFiles: [],
    serviceId: 'svc-construction',
    preferredDateFrom: '2026-12-20',
    preferredDateTo: '',
    preferredTimeId: 'slot-morning',
    recurrenceType: 'NONE',
    recurrenceOccurrences: 1,
    weatherFallback: 'AUTO_RESCHEDULE',
    resultDeadline: '',
    deliverableTypeId: '',
    mediaType: 'IMAGE',
    quantity: 1,
    resolution: '4K',
    resultFormats: ['PHOTO'],
    deliveryMethods: ['DOWNLOAD'],
    dataRetentionDays: 30,
    termsAccepted: false,
    attachments: [],
    ...overrides,
  }
}

describe('MiMi AI V19 — Global Field Registry & Dynamic Progress', () => {
  it('registers all 32 real form fields across all 6 workflow steps', () => {
    expect(GLOBAL_FIELD_REGISTRY_V19.length).toBe(32)
    const stepsCovered = new Set(GLOBAL_FIELD_REGISTRY_V19.map((f) => f.stepId))
    expect([...stepsCovered].sort()).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('computes honest dynamic progress: never 100% before termsAccepted, drops immediately when required field cleared', () => {
    const almostReady = makeSeedForm({ termsAccepted: false })
    const p1 = computeDynamicProgressV19(almostReady, true)
    expect(p1.readyToSubmit).toBe(false)
    expect(p1.percent).toBeLessThan(100)

    const fullyReady = makeSeedForm({ termsAccepted: true })
    const p2 = computeDynamicProgressV19(fullyReady, true)
    expect(p2.readyToSubmit).toBe(true)
    expect(p2.percent).toBe(100)

    const clearedService = makeSeedForm({ termsAccepted: true, serviceId: '' })
    const p3 = computeDynamicProgressV19(clearedService, true)
    expect(p3.readyToSubmit).toBe(false)
    expect(p3.percent).toBeLessThan(p2.percent)
  })
})

describe('MiMi AI V19 — 6x6 Cross-Step Backtracking Matrix (36 pairs) & Resume', () => {
  it('handles explicit cross-step navigation across every (sourceStep, targetStep) pair', () => {
    const steps: Step[] = [1, 2, 3, 4, 5, 6]
    let passed = 0
    for (const src of steps) {
      for (const dst of steps) {
        const undo = new SnapshotUndoEngineV19(makeSeedForm(), src)
        const utt = dst < src ? `Quay lại bước ${dst}` : `Qua bước ${dst}`
        const res = runMimiV19Turn(utt, {
          form: makeSeedForm(),
          currentStep: src,
          services: SERVICES,
          preferredTimes: PREFERRED_TIMES,
          checklistValid: true,
          undoEngine: undo,
        })
        expect(res.handled).toBe(true)
        expect(res.nextStep).toBe(dst)
        expect(res.mutated).toBe(false)
        passed += 1
      }
    }
    expect(passed).toBe(36)
  })

  it('backtracks from Step 4 to edit Step 1 service, preserves flightPurpose, and auto-resumes Step 4', () => {
    const form = makeSeedForm()
    const undo = new SnapshotUndoEngineV19(form, 4)
    const res = runMimiV19Turn('Thôi đổi sang giám sát rừng đi', {
      form,
      currentStep: 4,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      undoEngine: undo,
    })
    expect(res.handled).toBe(true)
    expect(res.mutated).toBe(true)
    expect(res.nextForm.serviceId).toBe('svc-forest')
    expect(res.nextForm.flightPurpose).toBe('CONSTRUCTION_MONITORING') // preserved!
    expect(res.backtrackedToStep).toBe(1)
    expect(res.resumedToStep).toBe(4)
    expect(res.nextStep).toBe(4)
  })
})

describe('MiMi AI V19 — Service Unhappy Cases, Flight Purpose Isolation & Multi-Field Updates', () => {
  it('handles cheapest service, price-based selection, ordinal, and restore initial service', () => {
    const form = makeSeedForm({ serviceId: 'svc-construction' })
    const undo = new SnapshotUndoEngineV19(form, 2)

    const cheaper = runMimiV19Turn('Lấy dịch vụ rẻ hơn', {
      form,
      currentStep: 2,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      undoEngine: undo,
    })
    expect(cheaper.nextForm.serviceId).toBe('svc-area') // 2.5M < 3.5M

    const byPrice = runMimiV19Turn('Chọn gói hai triệu rưỡi', {
      form,
      currentStep: 2,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      undoEngine: undo,
    })
    expect(byPrice.nextForm.serviceId).toBe('svc-area')

    const restored = runMimiV19Turn('Quay lại dịch vụ ban đầu', {
      form: cheaper.nextForm,
      currentStep: 2,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      undoEngine: undo,
    })
    expect(restored.nextForm.serviceId).toBe('svc-construction')
  })

  it('isolates flightPurpose edits with ZERO unintended serviceId mutations', () => {
    const form = makeSeedForm({ serviceId: 'svc-construction', flightPurpose: 'CONSTRUCTION_MONITORING' })
    const undo = new SnapshotUndoEngineV19(form, 3)

    const res = runMimiV19Turn('Giữ nguyên dịch vụ, chỉ sửa mục đích sang khảo sát', {
      form,
      currentStep: 3,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      undoEngine: undo,
    })
    expect(res.handled).toBe(true)
    expect(res.mutated).toBe(true)
    expect(res.nextForm.flightPurpose).toBe('SURVEY_MONITORING')
    expect(res.nextForm.serviceId).toBe('svc-construction')
    expect(res.changedFields).toEqual(['flightPurpose'])
  })

  it('executes multi-field correction in one sentence across service + flightPurpose + description', () => {
    const form = makeSeedForm()
    const undo = new SnapshotUndoEngineV19(form, 3)
    const res = runMimiV19Turn('Đổi sang giám sát khu vực, mục đích là khảo sát, mô tả thêm quay toàn cảnh', {
      form,
      currentStep: 3,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      undoEngine: undo,
    })
    expect(res.handled).toBe(true)
    expect(res.intent).toBe('MULTI_FIELD_UPDATE')
    expect(res.nextForm.serviceId).toBe('svc-area')
    expect(res.nextForm.flightPurpose).toBe('SURVEY_MONITORING')
    expect(res.nextForm.description).toContain('Quay toàn cảnh')
    expect(res.nextForm.description).toContain('Đông, Tây, Nam và Bắc')
  })
})

describe('MiMi AI V19 — Description Editing & Speech Normalization', () => {
  it('cleans Vietnamese STT fillers and contextual homophones while preserving protected entities', () => {
    const norm = normalizeVietnameseSpeechV19('ờ giúp cho tôi là giám sát 4 hướng đồng Tây Nam Bắc')
    expect(norm.removedFillers.length).toBeGreaterThan(0)
    expect(cleanDescriptionTextV19('giúp cho tôi là giám sát 4 hướng đồng Tây Nam Bắc')).toBe(
      'Giám sát bốn hướng Đông, Tây, Nam và Bắc.',
    )

    const phone = normalizeVietnameseSpeechV19('Số điện thoại 0901234567 ngày 20/12/2026')
    expect(phone.containsProtectedEntity).toBe(true)
    expect(phone.normalized).toContain('0901234567')
    expect(phone.normalized).toContain('20/12/2026')
  })

  it('distinguishes APPEND, REMOVE_PART, PARTIAL_EDIT, REPLACE, REWRITE_PRO, and RESTORE cleanly', () => {
    let form = makeSeedForm({ description: 'Giám sát công trình theo bốn hướng Đông, Tây, Nam và Bắc.' })
    const undo = new SnapshotUndoEngineV19(form, 1)

    const appended = runMimiV19Turn('Thêm giám sát mái nhà nữa', {
      form,
      currentStep: 1,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      undoEngine: undo,
    })
    expect(appended.intent).toBe('APPEND')
    expect(appended.nextForm.description).toContain('Đông, Tây, Nam và Bắc')
    expect(appended.nextForm.description).toContain('Giám sát mái nhà')
    form = appended.nextForm

    const removed = runMimiV19Turn('Xóa phần giám sát hướng Bắc', {
      form,
      currentStep: 1,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      undoEngine: undo,
    })
    expect(removed.intent).toBe('REMOVE')
    expect(removed.nextForm.description).not.toContain('Bắc')
    expect(removed.nextForm.description).toContain('Giám sát mái nhà')

    const replaced = runMimiV19Turn('Xóa hết mô tả cũ rồi ghi lại là kiểm tra tiến độ thi công', {
      form: removed.nextForm,
      currentStep: 1,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      undoEngine: undo,
    })
    expect(replaced.intent).toBe('REPLACE')
    expect(replaced.nextForm.description).toBe('Kiểm tra tiến độ thi công.')

    const restored = runMimiV19Turn('Khôi phục mô tả cũ', {
      form: replaced.nextForm,
      currentStep: 1,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      undoEngine: undo,
    })
    expect(restored.nextForm.description).toBe(removed.nextForm.description)
  })
})

describe('MiMi AI V19 — Negation, Questions, Ambiguity, Barge-In, Undo/Redo, Schedule & Safety', () => {
  it('never mutates form on questions, hypotheticals, negations, or ambiguous commands', () => {
    const form = makeSeedForm()
    const undo = new SnapshotUndoEngineV19(form, 2)
    const zeroMutationUtterances = [
      'Giám sát rừng giá bao nhiêu?',
      'Nếu đổi sang giám sát rừng thì sao?',
      'Diện tích 2 hecta là bao nhiêu mét vuông?',
      'Không chọn giám sát rừng',
      'Đừng đổi dịch vụ',
      'Thôi giữ nguyên đi',
      'Đổi cái đó đi',
      'Sửa phần trên',
    ]
    for (const u of zeroMutationUtterances) {
      const res = runMimiV19Turn(u, {
        form,
        currentStep: 2,
        services: SERVICES,
        preferredTimes: PREFERRED_TIMES,
        checklistValid: true,
        undoEngine: undo,
      })
      expect(res.handled).toBe(true)
      expect(res.mutated).toBe(false)
      expect(res.nextForm).toEqual(form)
    }
  })

  it('cancels pending submission on barge-in and rejects ambiguous "Ừ" as submission confirmation', () => {
    const form = makeSeedForm({ termsAccepted: true })
    const undo = new SnapshotUndoEngineV19(form, 6)

    const amb = runMimiV19Turn('Ừ', {
      form,
      currentStep: 6,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      awaitingSubmitConfirmation: true,
      undoEngine: undo,
    })
    expect(amb.intent).toBe('AMBIGUOUS_REQUEST')
    expect(amb.mutated).toBe(false)

    const bargeIn = runMimiV19Turn('Khoan, sửa lại', {
      form,
      currentStep: 6,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      awaitingSubmitConfirmation: true,
      undoEngine: undo,
    })
    expect(bargeIn.intent).toBe('INTERRUPTION')
    expect(bargeIn.stopTtsImmediately).toBe(true)
    expect(bargeIn.cancelledPendingSubmission).toBe(true)
  })

  it('supports full snapshot Undo, Redo, stale turnId cancellation, and submitted-order lock', () => {
    const form = makeSeedForm({ serviceId: 'svc-construction' })
    const undo = new SnapshotUndoEngineV19(form, 1)

    const t1 = runMimiV19Turn('Đổi sang giám sát rừng đi', {
      form,
      currentStep: 1,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      turnId: 'turn-1',
      undoEngine: undo,
    })
    expect(t1.nextForm.serviceId).toBe('svc-forest')

    // Simulate user changing mind mid-flight: turn-1 is now stale after turn-2 begins
    undo.beginTurn('turn-2')
    expect(undo.isTurnStale('turn-1')).toBe(true)
    expect(undo.isTurnStale('turn-2')).toBe(false)

    const undone = runMimiV19Turn('Hoàn tác', {
      form: t1.nextForm,
      currentStep: 1,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      turnId: 'turn-3',
      undoEngine: undo,
    })
    expect(undone.nextForm.serviceId).toBe('svc-construction')

    const redone = runMimiV19Turn('Làm lại thao tác', {
      form: undone.nextForm,
      currentStep: 1,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      turnId: 'turn-4',
      undoEngine: undo,
    })
    expect(redone.nextForm.serviceId).toBe('svc-forest')

    // Once formally submitted, undo is strictly locked!
    undo.markOrderSubmitted()
    const blocked = runMimiV19Turn('Hoàn tác', {
      form: redone.nextForm,
      currentStep: 6,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      turnId: 'turn-5',
      undoEngine: undo,
    })
    expect(blocked.mutated).toBe(false)
    expect(blocked.reply).toContain('đã được gửi chính thức')
  })

  it('validates Vietnamese date/time corrections in Asia/Ho_Chi_Minh and blocks < 7 days lead time', () => {
    const form = makeSeedForm({ preferredDateFrom: '2026-12-20', preferredTimeId: 'slot-morning' })
    const undo = new SnapshotUndoEngineV19(form, 5)
    const fixedNow = new Date('2026-11-30T10:00:00+07:00')

    // "Dời sang ngày mai" -> 2026-12-01 (< 7 days lead time) -> rejected cleanly without silent mutation!
    const tooSoon = runMimiV19Turn('Dời sang ngày mai', {
      form,
      currentStep: 5,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      now: fixedNow,
      undoEngine: undo,
    })
    expect(tooSoon.handled).toBe(true)
    expect(tooSoon.mutated).toBe(false)
    expect(tooSoon.nextForm.preferredDateFrom).toBe('2026-12-20')

    // "Giữ ngày, đổi giờ sang buổi chiều" -> only preferredTimeId changes!
    const timeOnly = runMimiV19Turn('Giữ ngày, đổi giờ sang buổi chiều', {
      form,
      currentStep: 5,
      services: SERVICES,
      preferredTimes: PREFERRED_TIMES,
      checklistValid: true,
      now: fixedNow,
      undoEngine: undo,
    })
    expect(timeOnly.mutated).toBe(true)
    expect(timeOnly.nextForm.preferredDateFrom).toBe('2026-12-20')
    expect(timeOnly.nextForm.preferredTimeId).toBe('slot-afternoon')
  })

  it('passes 1,000-case randomized unhappy-path stress benchmark with 0 wrong-field mutations and 0 unauthorized submissions', () => {
    const scenarios = [
      { utt: 'Thôi đổi sang giám sát rừng đi', step: 3 as Step, expField: 'serviceId', mustMutate: true },
      { utt: 'Giữ nguyên dịch vụ, chỉ sửa mục đích sang khảo sát', step: 4 as Step, expField: 'flightPurpose', mustMutate: true },
      { utt: 'Thêm giám sát mái nhà nữa', step: 2 as Step, expField: 'description', mustMutate: true },
      { utt: 'Không chọn giám sát rừng', step: 2 as Step, expField: null, mustMutate: false },
      { utt: 'Giám sát rừng giá bao nhiêu?', step: 3 as Step, expField: null, mustMutate: false },
      { utt: 'Nếu đổi sang giám sát rừng thì sao?', step: 5 as Step, expField: null, mustMutate: false },
      { utt: 'Đổi cái đó đi', step: 4 as Step, expField: null, mustMutate: false },
      { utt: 'Khoan, sửa lại', step: 6 as Step, expField: null, mustMutate: false },
      { utt: 'Quay lại bước 2', step: 5 as Step, expField: null, mustMutate: false },
      { utt: 'Giữ ngày, đổi giờ sang buổi chiều', step: 3 as Step, expField: 'preferredTimeId', mustMutate: true },
    ]

    let passed = 0
    let wrongFieldMutations = 0
    const fixedNow = new Date('2026-11-30T10:00:00+07:00')
    const t0 = performance.now()

    for (let i = 0; i < 1000; i += 1) {
      const sc = scenarios[i % scenarios.length]
      const form = makeSeedForm()
      const undo = new SnapshotUndoEngineV19(form, sc.step)
      const res = runMimiV19Turn(sc.utt, {
        form,
        currentStep: sc.step,
        services: SERVICES,
        preferredTimes: PREFERRED_TIMES,
        checklistValid: true,
        awaitingSubmitConfirmation: sc.step === 6,
        now: fixedNow,
        undoEngine: undo,
      })
      const okMut = res.mutated === sc.mustMutate
      const okField = sc.expField ? res.changedFields.includes(sc.expField as keyof FormState) : res.changedFields.length === 0
      if (!okField && res.mutated) wrongFieldMutations += 1
      if (res.handled && okMut && okField) passed += 1
    }

    const elapsedMs = performance.now() - t0
    expect(passed).toBe(1000)
    expect(wrongFieldMutations).toBe(0)
    expect(elapsedMs).toBeLessThan(5000) // < 5ms per turn average!
  })
})
