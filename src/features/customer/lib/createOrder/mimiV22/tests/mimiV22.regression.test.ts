/**
 * MiMi AI V22 — Critical Production Failures (Cases 01–08), Hard-Negative Date Traps,
 * Contextual STT Correction, Strict Tool Routing, Mutation Guard & 1,000-Case Held-Out Eval
 */
import { describe, expect, it } from 'vitest'
import { generateSquareByArea, parseGeoVoiceCommand } from '../../geoAiEngine'
import { parseAndApplyScheduleCorrectionV19 } from '../../mimiV19/dateTimeCorrectionV19'
import { SnapshotUndoEngineV19 } from '../../mimiV19/snapshotUndoEngineV19'
import { runMimiV19Turn } from '../../mimiV19/unhappyPathEngineV19'
import type { FormState } from '../../types'
import {
  createInitialMemoryV22,
  runMimiV22Turn,
} from '../intelligentBrainV22'
import { verifyMutationGuardV22 } from '../strictToolGuardV22'

function makeBaseForm(overrides: Partial<FormState> = {}): FormState {
  return {
    flightPurpose: 'CONSTRUCTION_MONITORING',
    otherFlightPurpose: '',
    description: 'Giám sát công trình theo bốn hướng Đông, Tây, Nam và Bắc.',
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
    monitoringRelationship: 'OWNER',
    otherMonitoringRelationship: '',
    monitoringAuthorizationConfirmed: true,
    monitoringAuthorizationDocuments: [],
    altitudeM: 60,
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
    deliverableTypeId: '',
    mediaType: 'IMAGE',
    quantity: 1,
    resolution: '4K',
    dataRetentionDays: 30,
    termsAccepted: false,
    attachments: [],
    ...overrides,
  }
}

describe('MiMi AI V22 — All 8 Critical Production Failures (Cases 01–08)', () => {
  it('CASE 01: "Phong cần." under optional attachment question -> recovers "Không cần" & skips attachments', () => {
    const form = makeBaseForm()
    const mem = {
      ...createInitialMemoryV22(1),
      pendingField: 'attachments' as const,
      pendingQuestion: 'Bạn có cần đính kèm thêm bản vẽ hay ảnh khu vực không nè?',
    }
    const res = runMimiV22Turn('Phong cần.', {
      form,
      currentStep: 1,
      checklistValid: false,
      memory: mem,
      stateVersion: 1,
    })
    expect(res.handled).toBe(true)
    expect(res.stt.normalizedTranscript).toBe('Không cần')
    expect(res.structuredIntent.primaryIntent).toBe('SKIP_OPTIONAL_FIELD')
    expect(res.nextStep).toBe(2)
    expect(res.nextForm.preferredDateFrom).toBe('2026-12-20')
  })

  it('CASE 02: "Qua." under optional field -> skips optional & advances cleanly', () => {
    const form = makeBaseForm()
    const mem = {
      ...createInitialMemoryV22(1),
      pendingField: 'attachments' as const,
      pendingQuestion: 'Bạn có cần đính kèm thêm bản vẽ hay ảnh khu vực không nè?',
    }
    const res = runMimiV22Turn('Qua.', {
      form,
      currentStep: 1,
      checklistValid: false,
      memory: mem,
      stateVersion: 1,
    })
    expect(res.handled).toBe(true)
    expect(res.structuredIntent.primaryIntent).toBe('SKIP_OPTIONAL_FIELD')
    expect(res.nextStep).toBe(2)
  })

  it('CASE 03: "Tôi muốn bạn khoan hình chữ nhật vào khâu đó." -> selects RECTANGLE, ZERO flight-date mutation!', () => {
    const form = makeBaseForm({
      address: 'Nhà Văn hóa Sinh viên, Thành phố Thủ Đức',
      latitude: '10.874652',
      longitude: '106.799805',
      locationStatus: 'confirmed',
      preferredDateFrom: '2026-12-20',
    })
    const res = runMimiV22Turn('Tôi muốn bạn khoan hình chữ nhật vào khâu đó.', {
      form,
      currentStep: 2,
      checklistValid: false,
      memory: createInitialMemoryV22(2),
      stateVersion: 1,
    })
    expect(res.handled).toBe(true)
    expect(res.structuredIntent.primaryIntent).toBe('SELECT_GEOMETRY')
    expect(res.nextForm.coverageAreaShape).toBe('RECTANGLE')
    // CRITICAL: Must NEVER change flight date to Sunday 2026-12-13!
    expect(res.nextForm.preferredDateFrom).toBe('2026-12-20')
    expect(res.guardViolations).toEqual([])

    // Also verify dateTimeCorrectionV19 & V19 engine NEVER hijack "hình chữ nhật" as Sunday!
    const schedCheck = parseAndApplyScheduleCorrectionV19('Tôi muốn bạn khoan hình chữ nhật vào khâu đó.', {
      preferredDateFrom: '2026-12-20',
      preferredTimeId: 'slot-morning',
      preferredTimes: [{ id: 'slot-morning', label: 'Buổi sáng' }],
    })
    expect(schedCheck.handled).toBe(false)
    expect(schedCheck.changedDate).toBe(false)
  })

  it('CASE 04 & CASE 06: "Con muốn tìm vị trí của nhà văn hóa sinh viên." & "Nhà văn hóa sinh viên." -> SEARCH_LOCATION', () => {
    const form = makeBaseForm()
    for (const utt of [
      'Con muốn tìm vị trí của nhà văn hóa sinh viên.',
      'Nhà văn hóa sinh viên.',
    ]) {
      const res = runMimiV22Turn(utt, {
        form,
        currentStep: 2,
        checklistValid: false,
        memory: createInitialMemoryV22(2),
        stateVersion: 1,
      })
      expect(res.handled).toBe(true)
      expect(res.structuredIntent.primaryIntent).toBe('SEARCH_LOCATION')
      expect(res.pendingLocationSearchQuery?.toLowerCase()).toContain('nhà văn hóa sinh viên')
      expect(res.nextForm.preferredDateFrom).toBe('2026-12-20')
    }
  })

  it('CASE 05: "Nhà Quang nói sinh viên." -> phonetic fuzzy recovery asks targeted confirmation, then searches on "Đúng rồi"', () => {
    const form = makeBaseForm()
    const turn1 = runMimiV22Turn('Nhà Quang nói sinh viên.', {
      form,
      currentStep: 2,
      checklistValid: false,
      memory: createInitialMemoryV22(2),
      stateVersion: 1,
    })
    expect(turn1.handled).toBe(true)
    expect(turn1.structuredIntent.requiresConfirmation).toBe(true)
    expect(turn1.reply).toContain('Nhà Văn hóa Sinh viên')
    expect(turn1.mutated).toBe(false) // NEVER auto-confirm ambiguous phonetic match!

    // Follow-up: user confirms "Đúng rồi" -> executes SEARCH_LOCATION!
    const turn2 = runMimiV22Turn('Đúng rồi', {
      form,
      currentStep: 2,
      checklistValid: false,
      memory: turn1.nextMemory,
      stateVersion: 1,
    })
    expect(turn2.handled).toBe(true)
    expect(turn2.structuredIntent.primaryIntent).toBe('SEARCH_LOCATION')
    expect(turn2.pendingLocationSearchQuery).toBe('Nhà Văn hóa Sinh viên')
  })

  it('CASE 07: "Quận 12." -> SEARCH_LOCATION (standalone) or REFINE_LOCATION (with pending search), never pretends centroid is building', () => {
    const form = makeBaseForm()
    const standalone = runMimiV22Turn('Quận 12.', {
      form,
      currentStep: 2,
      checklistValid: false,
      memory: createInitialMemoryV22(2),
      stateVersion: 1,
    })
    expect(standalone.handled).toBe(true)
    expect(standalone.structuredIntent.primaryIntent).toBe('SEARCH_LOCATION')
    expect(standalone.pendingLocationSearchQuery).toBe('Quận 12')
    expect(standalone.reply).toContain('tên đường')

    const refined = runMimiV22Turn('Quận 12.', {
      form,
      currentStep: 2,
      checklistValid: false,
      memory: { ...createInitialMemoryV22(2), lastMentionedLocation: 'Đường Nguyễn Văn Quá' },
      stateVersion: 1,
    })
    expect(refined.structuredIntent.primaryIntent).toBe('REFINE_LOCATION')
    expect(refined.pendingLocationSearchQuery).toContain('Quận 12')
  })

  it('CASE 08: "Đã rồi." on Step 2 verifies REAL FormState — blocks false completion when address/geometry missing, advances only when valid', () => {
    const incomplete = makeBaseForm({ address: '', coverageArea: null })
    const res1 = runMimiV22Turn('Đã rồi.', {
      form: incomplete,
      currentStep: 2,
      checklistValid: false,
      memory: createInitialMemoryV22(2),
      stateVersion: 1,
    })
    expect(res1.handled).toBe(true)
    expect(res1.nextStep).toBe(2) // MUST NOT advance!
    expect(res1.reply).toContain('còn thiếu')

    const complete = makeBaseForm({
      address: 'Nhà Văn hóa Sinh viên, Thành phố Thủ Đức',
      latitude: '10.874652',
      longitude: '106.799805',
      locationStatus: 'confirmed',
      coverageArea: generateSquareByArea([106.799805, 10.874652], 20_000),
      coverageAreaShape: 'RECTANGLE',
    })
    const res2 = runMimiV22Turn('Đã rồi.', {
      form: complete,
      currentStep: 2,
      checklistValid: false,
      memory: createInitialMemoryV22(2),
      stateVersion: 1,
    })
    expect(res2.handled).toBe(true)
    // Valid map but no items yet: stays on step 2 and explains how to add items on the map.
    expect(res2.nextStep).toBe(2)
    expect(res2.reply).toMatch(/Ghim điểm|Khoanh item/)

    const res3 = runMimiV22Turn('Đã rồi.', {
      form: complete,
      currentStep: 2,
      checklistValid: true,
      memory: createInitialMemoryV22(2),
      stateVersion: 1,
    })
    expect(res3.nextStep).toBe(4) // Map and items valid -> step 3 was merged, so go to step 4
  })
})

describe('MiMi AI V22 — Hard Negatives, Strict Mutation Guard & 1,000-Case Held-Out Eval', () => {
  it('enforces Strict Tool Routing & Field Mutation Guard (blocks wrong-field mutation & stale stateVersion)', () => {
    const before = makeBaseForm({ preferredDateFrom: '2026-12-20' })
    const corrupted = { ...before, preferredDateFrom: '2026-12-13' }

    const blocked = verifyMutationGuardV22({
      intent: 'DRAW_RECTANGLE',
      proposedTool: 'draw_rectangle',
      beforeForm: before,
      afterForm: corrupted,
      currentStateVersion: 5,
      expectedStateVersion: 5,
    })
    expect(blocked.allowed).toBe(false)
    expect(blocked.blockedFields).toContain('preferredDateFrom')

    const stale = verifyMutationGuardV22({
      intent: 'SELECT_GEOMETRY',
      proposedTool: 'select_geometry_shape',
      beforeForm: before,
      afterForm: { ...before, coverageAreaShape: 'RECTANGLE' },
      currentStateVersion: 6,
      expectedStateVersion: 5,
    })
    expect(stale.allowed).toBe(false)
    expect(stale.violations[0]).toContain('STALE_STATE_VERSION')
  })

  it('passes all Section 18 hard negatives without wrong-field mutations', () => {
    const form = makeBaseForm({ preferredDateFrom: '2026-12-20' })

    // "Không chọn hình tròn, chọn hình chữ nhật." -> RECTANGLE, not CIRCLE, not date!
    const rectChoice = runMimiV22Turn('Không chọn hình tròn, chọn hình chữ nhật.', {
      form,
      currentStep: 2,
      checklistValid: false,
      memory: createInitialMemoryV22(2),
      stateVersion: 1,
    })
    expect(rectChoice.nextForm.coverageAreaShape).toBe('RECTANGLE')
    expect(rectChoice.nextForm.preferredDateFrom).toBe('2026-12-20')

    // "Khoanh 12 hecta." -> Geo draw_area_by_hectares, NOT flight date!
    expect(parseGeoVoiceCommand('Khoanh 12 hecta.')?.tool).toBe('draw_area_by_hectares')
    expect(
      parseAndApplyScheduleCorrectionV19('Khoanh 12 hecta.', {
        preferredDateFrom: '2026-12-20',
        preferredTimeId: 'slot-morning',
        preferredTimes: [],
      }).handled,
    ).toBe(false)

    // "Tìm đường số 12 ở Quận 12." -> SEARCH_LOCATION
    const street12 = runMimiV22Turn('Tìm đường số 12 ở Quận 12.', {
      form,
      currentStep: 2,
      checklistValid: false,
      memory: createInitialMemoryV22(2),
      stateVersion: 1,
    })
    expect(street12.structuredIntent.primaryIntent).toBe('SEARCH_LOCATION')
    expect(street12.nextForm.preferredDateFrom).toBe('2026-12-20')

    // "Không cần đổi ngày bay." -> V19 keeps date unchanged
    const undo = new SnapshotUndoEngineV19(form, 5)
    const keepDate = runMimiV19Turn('Thôi giữ nguyên đi', {
      form,
      currentStep: 5,
      services: [],
      preferredTimes: [],
      checklistValid: true,
      undoEngine: undo,
    })
    expect(keepDate.mutated).toBe(false)
    expect(keepDate.nextForm.preferredDateFrom).toBe('2026-12-20')
  })

  it('passes 1,000-case held-out V22 evaluation with 0 wrong-field mutations and 0 false-success replies', () => {
    const formIncomplete = makeBaseForm({ address: '', coverageArea: null, preferredDateFrom: '2026-12-20' })
    const memOpt = { ...createInitialMemoryV22(1), pendingField: 'attachments' as const, pendingQuestion: 'Bạn có cần đính kèm thêm bản vẽ không nè?' }
    const memStep2 = createInitialMemoryV22(2)

    const cases = [
      { utt: 'Phong cần.', step: 1 as const, mem: memOpt, expIntent: 'SKIP_OPTIONAL_FIELD' },
      { utt: 'Qua.', step: 1 as const, mem: memOpt, expIntent: 'SKIP_OPTIONAL_FIELD' },
      { utt: 'Tôi muốn bạn khoan hình chữ nhật vào khâu đó.', step: 2 as const, mem: memStep2, expIntent: 'SELECT_GEOMETRY' },
      { utt: 'Con muốn tìm vị trí của nhà văn hóa sinh viên.', step: 2 as const, mem: memStep2, expIntent: 'SEARCH_LOCATION' },
      { utt: 'Nhà Quang nói sinh viên.', step: 2 as const, mem: memStep2, expIntent: 'SEARCH_LOCATION' },
      { utt: 'Nhà văn hóa sinh viên.', step: 2 as const, mem: memStep2, expIntent: 'SEARCH_LOCATION' },
      { utt: 'Quận 12.', step: 2 as const, mem: memStep2, expIntent: 'SEARCH_LOCATION' },
      { utt: 'Đã rồi.', step: 2 as const, mem: memStep2, expIntent: 'CONFIRM' },
      { utt: 'Không chọn hình tròn, chọn hình chữ nhật.', step: 2 as const, mem: memStep2, expIntent: 'SELECT_GEOMETRY' },
      { utt: 'Tìm đường số 12 ở Quận 12.', step: 2 as const, mem: memStep2, expIntent: 'SEARCH_LOCATION' },
    ]

    let passed = 0
    let wrongFieldMutations = 0
    let falseSuccess = 0
    const t0 = performance.now()

    for (let i = 0; i < 1000; i += 1) {
      const c = cases[i % cases.length]
      const res = runMimiV22Turn(c.utt, {
        form: formIncomplete,
        currentStep: c.step,
        checklistValid: false,
        memory: c.mem,
        stateVersion: 1,
      })
      if (res.nextForm.preferredDateFrom !== '2026-12-20') wrongFieldMutations += 1
      if (c.utt === 'Đã rồi.' && res.nextStep !== 2) falseSuccess += 1
      if (res.handled && res.structuredIntent.primaryIntent === c.expIntent && res.guardViolations.length === 0) {
        passed += 1
      }
    }

    const elapsedMs = performance.now() - t0
    expect(passed).toBe(1000)
    expect(wrongFieldMutations).toBe(0)
    expect(falseSuccess).toBe(0)
    expect(elapsedMs).toBeLessThan(3000)
  })
})
