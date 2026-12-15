import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultForm } from '../draftStorage'
import { circleCoverageArea } from '../coverageGeometry'
import type { FormState, Step } from '../types'
import {
  captureApplicationStateV20,
  WORKFLOW_FIELDS_V20,
  WORKFLOW_STEPS_V20,
} from './workflowRegistryV20'
import { createMapHistory, executeMapToolV20, radiusMetersFromHectares } from './mapToolsV20'
import {
  clearDebugTracesV20,
  computeNextQuestionV20,
  createMimiV20SessionState,
  executeNavigationHandshakeV20,
  getDebugTracesV20,
  runMimiV20Turn,
  runWorkflowGuardV20,
} from './workflowEngineV20'

const SERVICES = [
  { id: 'svc-factory', name: 'Kiểm tra nhà xưởng', defaultPrice: 2700000 },
  { id: 'svc-area', name: 'Giám sát khu vực', defaultPrice: 2500000 },
  { id: 'svc-forest', name: 'Giám sát rừng', defaultPrice: 4000000 },
  { id: 'svc-build', name: 'Giám sát công trình', defaultPrice: 3500000 },
]

// Valid point inside Ho Chi Minh City service area (Bình Trưng Đông, Thủ Đức)
const HCMC_LON = 106.7689
const HCMC_LAT = 10.7852

function step2FormWithAddress(overrides: Partial<FormState> = {}): FormState {
  return {
    ...createDefaultForm(),
    serviceId: 'svc-area',
    flightPurpose: 'AREA_MONITORING',
    description: 'Giám sát từ trên cao',
    address: 'Đường Nguyễn Đôn Tiết, Bình Trưng Đông, Hồ Chí Minh',
    normalizedAddress: 'Đường Nguyễn Đôn Tiết, Bình Trưng Đông, Hồ Chí Minh',
    latitude: String(HCMC_LAT),
    longitude: String(HCMC_LON),
    locationStatus: 'confirmed',
    locationConfirmedAt: '2026-11-30T10:00:00Z',
    coverageAreaShape: '',
    coverageArea: null,
    coverageAreaCenter: [HCMC_LON, HCMC_LAT],
    ...overrides,
  }
}

describe('MIMI AI V20 — End-to-End Workflow Synchronization, Map Tools & Critical Regression Suite', () => {
  beforeEach(() => {
    clearDebugTracesV20()
  })

  // ── 12 CRITICAL REGRESSION CASES (Section 22) ──────────────────────────────

  it('Case 01: Step 2 with address confirmed & NO geometry -> asks coverageArea, FORBIDS siteContactName', () => {
    const snap = captureApplicationStateV20({
      stateVersion: 1,
      step: 2,
      form: step2FormWithAddress(),
      services: SERVICES,
      checklistValid: true,
    })
    const nq = computeNextQuestionV20(snap)
    expect(nq.nextField).toBe('coverageArea')
    expect(nq.forbiddenFields).toContain('siteContactName')
    expect(nq.question).toContain('khoanh vùng')
    expect(nq.question).not.toContain('người liên hệ')
    expect(snap.navigationAvailability.stepValidity[2]).toBe(false)
  })

  it('Case 02: Step 2 with NO address -> asks address, FORBIDS flight date & siteContactName', () => {
    const form = {
      ...createDefaultForm(),
      serviceId: 'svc-area',
      flightPurpose: 'AREA_MONITORING' as const,
      address: '',
      locationStatus: 'unconfirmed' as const,
    }
    const snap = captureApplicationStateV20({
      stateVersion: 1,
      step: 2,
      form,
      services: SERVICES,
      checklistValid: false,
    })
    const nq = computeNextQuestionV20(snap)
    expect(nq.nextField).toBe('address')
    expect(nq.forbiddenFields).toContain('siteContactName')
    expect(nq.forbiddenFields).toContain('preferredDateFrom')
    expect(nq.question).toContain('địa chỉ')
  })

  it('Case 03: Step 2 with CIRCLE selected but NO radius/geometry -> asks area/radius, NEVER auto-advances', () => {
    const form = step2FormWithAddress({ coverageAreaShape: 'CIRCLE', coverageArea: null })
    const snap = captureApplicationStateV20({
      stateVersion: 1,
      step: 2,
      form,
      services: SERVICES,
      checklistValid: true,
    })
    const nq = computeNextQuestionV20(snap)
    expect(nq.nextField).toBe('coverageArea')
    expect(nq.stepComplete).toBe(false)
    expect(nq.question).toContain('hecta')
    expect(snap.navigationAvailability.canGoNext).toBe(false)
  })

  it('Case 04: Step 2 with valid address AND valid geometry -> validates and advances to Step 3', () => {
    const geom = circleCoverageArea([HCMC_LON, HCMC_LAT], radiusMetersFromHectares(2))
    const form = step2FormWithAddress({ coverageAreaShape: 'CIRCLE', coverageArea: geom })
    let actualStep: Step = 2
    const res = runMimiV20Turn({
      utterance: 'Tiếp tục đi',
      form,
      step: 2,
      services: SERVICES,
      checklistValid: false,
      session: createMimiV20SessionState(),
      navigate: (s) => { actualStep = s; return true },
      readActualStep: () => actualStep,
    })
    expect(res.nextStep).toBe(3)
    expect(actualStep).toBe(3)
    expect(res.nextField).toBe('checklist')
  })

  it('Case 05: User says "Hello" while at Step 2 -> brief greeting + Step 2 missing field, NEVER resets to Step 1', () => {
    const res = runMimiV20Turn({
      utterance: 'Hello',
      form: step2FormWithAddress(),
      step: 2,
      services: SERVICES,
      checklistValid: true,
      session: createMimiV20SessionState(),
    })
    expect(res.nextStep).toBe(2)
    expect(res.nextField).toBe('coverageArea')
    expect(res.reply).toContain('Chào')
    expect(res.reply).toContain('khoanh vùng')
    expect(res.reply).not.toContain('người liên hệ')
  })

  it('Case 06: User says "Tiếp tục đi" when geometry is missing -> blocks navigation & guides coverageArea', () => {
    let actualStep: Step = 2
    const res = runMimiV20Turn({
      utterance: 'Tiếp tục đi',
      form: step2FormWithAddress(),
      step: 2,
      services: SERVICES,
      checklistValid: true,
      session: createMimiV20SessionState(),
      navigate: (s) => { actualStep = s; return true },
      readActualStep: () => actualStep,
    })
    expect(res.nextStep).toBe(2)
    expect(actualStep).toBe(2)
    expect(res.intent).toBe('NAVIGATION_BLOCKED')
    expect(res.nextField).toBe('coverageArea')
  })

  it('Case 07: User draws geometry manually with mouse -> MiMi immediately sees valid geometry & Step 2 complete', () => {
    const geom = circleCoverageArea([HCMC_LON, HCMC_LAT], radiusMetersFromHectares(1.5))
    const snap = captureApplicationStateV20({
      stateVersion: 5,
      step: 2,
      form: step2FormWithAddress({ coverageAreaShape: 'CIRCLE', coverageArea: geom }),
      services: SERVICES,
      checklistValid: false,
    })
    expect(snap.mapGeometry.valid).toBe(true)
    expect(snap.mapGeometry.areaHa).toBeGreaterThan(1.4)
    expect(snap.mapGeometry.areaHa).toBeLessThan(1.6)
    expect(snap.navigationAvailability.stepValidity[2]).toBe(true)
    expect(computeNextQuestionV20(snap).stepComplete).toBe(true)
  })

  it('Case 08: User changes service from Step 2 -> updates service, preserves location, resumes Step 2 coverageArea', () => {
    const res = runMimiV20Turn({
      utterance: 'Khoan, đổi dịch vụ sang giám sát rừng',
      form: step2FormWithAddress(),
      step: 2,
      services: SERVICES,
      checklistValid: true,
      session: createMimiV20SessionState(),
    })
    expect(res.nextForm.serviceId).toBe('svc-forest')
    expect(res.nextForm.address).toContain('Nguyễn Đôn Tiết')
    expect(res.nextStep).toBe(2)
    expect(res.nextField).toBe('coverageArea')
    expect(res.reply).not.toContain('người liên hệ')
  })

  it('Case 09: Navigation timeout/failure -> keeps currentStep and NEVER asks unopened step fields', () => {
    const geom = circleCoverageArea([HCMC_LON, HCMC_LAT], radiusMetersFromHectares(2))
    const res = runMimiV20Turn({
      utterance: 'Tiếp tục đi',
      form: step2FormWithAddress({ coverageAreaShape: 'CIRCLE', coverageArea: geom }),
      step: 2,
      services: SERVICES,
      checklistValid: false,
      session: createMimiV20SessionState(),
      navigate: () => false,
      readActualStep: () => 2,
    })
    expect(res.nextStep).toBe(2)
    expect(res.intent).toBe('NAVIGATION_BLOCKED')
    expect(res.debugTrace.navigationResult).toContain('TIMEOUT')
  })

  it('Case 10: User provides contact name while on Step 2 -> stores siteContactName, keeps Step 2 & resumes coverageArea', () => {
    const res = runMimiV20Turn({
      utterance: 'Tên người liên hệ là Nguyễn Văn An',
      form: step2FormWithAddress(),
      step: 2,
      services: SERVICES,
      checklistValid: true,
      session: createMimiV20SessionState(),
    })
    expect(res.nextForm.siteContactName).toBe('Nguyễn Văn An')
    expect(res.nextStep).toBe(2)
    expect(res.nextField).toBe('coverageArea')
    expect(res.reply).toContain('khoanh vùng')
  })

  it('Case 11: Anomalous STT area ("Khoanh 20 ha" instead of 2 ha) -> requests confirmation before drawing', () => {
    const res = runMimiV20Turn({
      utterance: 'Khoanh hình tròn 20 ha',
      form: step2FormWithAddress(),
      step: 2,
      services: SERVICES,
      checklistValid: true,
      session: createMimiV20SessionState(),
    })
    expect(res.requiresConfirmation).toBe(true)
    expect(res.nextForm.coverageArea).toBeNull()
    expect(res.reply).toContain('xác nhận')
  })

  it('Case 12: Stale Step 1 response arrives after UI moved to Step 2 -> Workflow Guard blocks stale stateVersion', () => {
    const snap = captureApplicationStateV20({
      stateVersion: 10,
      step: 2,
      form: step2FormWithAddress(),
      services: SERVICES,
      checklistValid: true,
    })
    const guard = runWorkflowGuardV20({
      snapshot: snap,
      proposedField: 'description',
      proposedReply: 'Bạn mô tả thêm yêu cầu nha',
      responseStateVersion: 8,
    })
    expect(guard.allowed).toBe(false)
    expect(guard.decision).toBe('BLOCK_STALE_STATE')
    expect(guard.safeReply).toBe('')
  })

  // ── MAP TOOL CALLING & GEODESIC MATH ───────────────────────────────────────

  it('Map Tools: "Khoanh hình tròn 2 hecta" draws real ~2 ha geodesic circle polygon on Step 2', () => {
    const res = runMimiV20Turn({
      utterance: 'Khoanh hình tròn 2 hecta',
      form: step2FormWithAddress(),
      step: 2,
      services: SERVICES,
      checklistValid: true,
      session: createMimiV20SessionState(),
    })
    expect(res.mutated).toBe(true)
    expect(res.toolName).toBe('draw_circle')
    expect(res.nextForm.coverageAreaShape).toBe('CIRCLE')
    expect(res.nextForm.coverageArea).not.toBeNull()
    expect(res.snapshot.mapGeometry.valid).toBe(true)
    expect(res.snapshot.mapGeometry.areaHa).toBeGreaterThanOrEqual(1.9)
    expect(res.snapshot.mapGeometry.areaHa).toBeLessThanOrEqual(2.1)
  })

  it('Map Tools: supports rectangle, clear, undo, redo, calculate_area & validate_geometry', () => {
    const history = createMapHistory()
    const base = step2FormWithAddress()
    const r1 = executeMapToolV20('draw_rectangle', { hectares: 1 }, base, history)
    expect(r1.ok).toBe(true)
    expect(r1.mapState.valid).toBe(true)

    const calc = executeMapToolV20('calculate_area', {}, r1.nextForm, history)
    expect(calc.ok).toBe(true)
    expect(calc.mapState.areaHa).toBeGreaterThan(0.9)

    const clr = executeMapToolV20('clear_geometry', {}, r1.nextForm, history)
    expect(clr.nextForm.coverageArea).toBeNull()

    const undo = executeMapToolV20('undo_geometry', {}, clr.nextForm, history)
    expect(undo.ok).toBe(true)
    expect(undo.nextForm.coverageArea).not.toBeNull()

    const redo = executeMapToolV20('redo_geometry', {}, undo.nextForm, history)
    expect(redo.ok).toBe(true)
    expect(redo.nextForm.coverageArea).toBeNull()
  })

  // ── FULL 6×6 WORKFLOW GUARD MATRIX (36 source->target combinations) ────────

  describe('6x6 Workflow Guard Matrix: 0 wrong-step leaks & 0 hallucinated fields', () => {
    const steps: Step[] = [1, 2, 3, 4, 5, 6]
    for (const sourceStep of steps) {
      for (const targetStep of steps) {
        it(`guards Step ${sourceStep} against Step ${targetStep} field proposal`, () => {
          const emptyForm: FormState = { ...createDefaultForm(), flightPurpose: '', address: '', locationStatus: 'unconfirmed' }
          const snap = captureApplicationStateV20({
            stateVersion: 1,
            step: sourceStep,
            form: emptyForm,
            services: SERVICES,
            checklistValid: false,
          })
          const targetDef = WORKFLOW_STEPS_V20.find((s) => s.stepIndex === targetStep)!
          const targetField = targetDef.requiredFields[0]
          const guard = runWorkflowGuardV20({
            snapshot: snap,
            proposedField: targetField,
            proposedReply: WORKFLOW_FIELDS_V20[targetField].questionTemplate,
            responseStateVersion: 1,
          })
          if (sourceStep !== targetStep) {
            expect(guard.allowed).toBe(false)
            expect(guard.decision).toBe('BLOCK_WRONG_STEP')
          } else {
            expect(guard.allowed).toBe(true)
          }
        })
      }
    }

    it('blocks hallucinated field IDs outside WORKFLOW_FIELDS_V20', () => {
      const snap = captureApplicationStateV20({
        stateVersion: 1,
        step: 2,
        form: step2FormWithAddress(),
        services: SERVICES,
        checklistValid: true,
      })
      const guard = runWorkflowGuardV20({
        snapshot: snap,
        proposedField: 'nonExistentDroneBatterySerial',
        proposedReply: 'Fake question',
        responseStateVersion: 1,
      })
      expect(guard.allowed).toBe(false)
      expect(guard.decision).toBe('BLOCK_HALLUCINATED_FIELD')
    })

    it('records structured debug traces with zero secret leakage', () => {
      runMimiV20Turn({
        utterance: 'Hello',
        form: step2FormWithAddress(),
        step: 2,
        services: SERVICES,
        checklistValid: true,
        session: createMimiV20SessionState(),
      })
      const traces = getDebugTracesV20()
      expect(traces.length).toBeGreaterThan(0)
      expect(traces[0].actualStep).toBe(2)
      expect(traces[0].nextField).toBe('coverageArea')
      expect(JSON.stringify(traces[0])).not.toContain('sk_')
    })

    it('blocks premature navigation handshake when current step is invalid', () => {
      const snap = captureApplicationStateV20({
        stateVersion: 1,
        step: 2,
        form: step2FormWithAddress(),
        services: SERVICES,
        checklistValid: true,
      })
      const hs = executeNavigationHandshakeV20({
        snapshot: snap,
        targetStep: 3,
        navigate: () => true,
        readActualStep: () => 2,
      })
      expect(hs.ok).toBe(false)
      expect(hs.actualStep).toBe(2)
    })

    it.each([
      'Tao không muốn chỉnh sửa gì hết.',
      'Không muốn',
      'Giữ nguyên',
      'Không cần sửa gì đâu',
      'Ổn rồi',
    ])('Step 3 Checklist: "%s" keeps valid checklist & auto-advances to Step 4', (utterance) => {
      let actualStep: Step = 3
      const res = runMimiV20Turn({
        utterance,
        form: step2FormWithAddress(),
        step: 3,
        services: SERVICES,
        checklistValid: true,
        session: createMimiV20SessionState(),
        navigate: (s) => { actualStep = s; return true },
        readActualStep: () => actualStep,
      })
      expect(res.handled).toBe(true)
      expect(res.intent).toBe('CHECKLIST_KEEP_AND_ADVANCE')
      expect(res.nextStep).toBe(4)
      expect(actualStep).toBe(4)
      expect(res.nextField).toBe('siteContactName')
      expect(res.reply).toContain('bước 4')
    })

    it('Step 3 Checklist: supports direct image/video/select-all voice commands', () => {
      let images = 4
      let videos = 1
      let allSelected = false
      const checklistActions = {
        checklistSelectAll: () => { allSelected = true },
        checklistSetImages: (n: number) => { images = n },
        checklistSetVideos: (n: number) => { videos = n },
      }
      const r1 = runMimiV20Turn({
        utterance: 'Đổi thành 6 ảnh giúp mình',
        form: step2FormWithAddress(),
        step: 3,
        services: SERVICES,
        checklistValid: true,
        checklistActions,
        session: createMimiV20SessionState(),
      })
      expect(r1.handled).toBe(true)
      expect(images).toBe(6)

      const r2 = runMimiV20Turn({
        utterance: 'Bỏ quay video đi',
        form: step2FormWithAddress(),
        step: 3,
        services: SERVICES,
        checklistValid: true,
        checklistActions,
        session: createMimiV20SessionState(),
      })
      expect(r2.handled).toBe(true)
      expect(videos).toBe(0)

      const r3 = runMimiV20Turn({
        utterance: 'Chọn tất cả',
        form: step2FormWithAddress(),
        step: 3,
        services: SERVICES,
        checklistValid: true,
        checklistActions,
        session: createMimiV20SessionState(),
      })
      expect(r3.handled).toBe(true)
      expect(allSelected).toBe(true)
    })

    it('Step 4 -> Step 5 -> Step 6: completes site contact ("Nguyễn Văn A."), phone, access, relationship, auth, schedule & terms', () => {
      const session = createMimiV20SessionState()
      let form = step2FormWithAddress({ altitudeM: 60 })
      let step: Step = 4
      const nav = (s: Step) => { step = s; return true }
      const read = () => step

      // Turn 1: Exact screenshot utterance "Nguyễn Văn A."
      const t1 = runMimiV20Turn({ utterance: 'Nguyễn Văn A.', form, step, services: SERVICES, checklistValid: true, session, navigate: nav, readActualStep: read })
      expect(t1.handled).toBe(true)
      expect(t1.nextForm.siteContactName).toBe('Nguyễn Văn A')
      expect(t1.nextField).toBe('siteContactPhone')
      form = t1.nextForm

      // Turn 2: Phone with spaces
      const t2 = runMimiV20Turn({ utterance: '0912 345 678', form, step, services: SERVICES, checklistValid: true, session, navigate: nav, readActualStep: read })
      expect(t2.nextForm.siteContactPhone).toBe('0912345678')
      expect(t2.nextField).toBe('accessNotes')
      form = t2.nextForm

      // Turn 3: Access notes
      const t3 = runMimiV20Turn({ utterance: 'Gọi bảo vệ cổng chính trước 15 phút', form, step, services: SERVICES, checklistValid: true, session, navigate: nav, readActualStep: read })
      expect(t3.nextForm.accessNotes).toContain('bảo vệ cổng chính')
      expect(t3.nextField).toBe('monitoringRelationship')
      form = t3.nextForm

      // Turn 4: Relationship
      const t4 = runMimiV20Turn({ utterance: 'Tôi là chủ sở hữu', form, step, services: SERVICES, checklistValid: true, session, navigate: nav, readActualStep: read })
      expect(t4.nextForm.monitoringRelationship).toBe('OWNER')
      expect(t4.nextField).toBe('monitoringAuthorizationConfirmed')
      form = t4.nextForm

      // Turn 5: Authorization checkbox -> auto-advances to Step 5!
      const t5 = runMimiV20Turn({ utterance: 'Đồng ý', form, step, services: SERVICES, checklistValid: true, session, navigate: nav, readActualStep: read })
      expect(t5.nextForm.monitoringAuthorizationConfirmed).toBe(true)
      expect(t5.nextStep).toBe(5)
      expect(step).toBe(5)
      form = t5.nextForm

      // Turn 6: Step 5 date + time -> auto-advances to Step 6!
      const t6 = runMimiV20Turn({
        utterance: 'Đặt lịch 10 ngày nữa buổi sáng nha',
        form,
        step,
        services: SERVICES,
        preferredTimes: [{ id: 't-am', name: 'Buổi sáng' }, { id: 't-pm', name: 'Buổi chiều' }],
        checklistValid: true,
        session,
        navigate: nav,
        readActualStep: read,
      })
      expect(t6.nextForm.preferredDateFrom).toBeTruthy()
      expect(t6.nextForm.preferredTimeId).toBe('t-am')
      expect(t6.nextStep).toBe(6)
      expect(step).toBe(6)
      form = t6.nextForm

      // Turn 7: Step 6 accept terms & confirm submit
      const t7 = runMimiV20Turn({ utterance: 'Đồng ý điều khoản', form, step, services: SERVICES, checklistValid: true, session })
      expect(t7.nextForm.termsAccepted).toBe(true)
      const t8 = runMimiV20Turn({
        utterance: 'Xác nhận gửi đơn',
        form: t7.nextForm,
        step: 6,
        services: SERVICES,
        checklistValid: true,
        session,
      })
      expect(t8.openFinalConfirmModal).toBe(true)
      expect(t8.intent).toBe('STEP6_OPEN_CONFIRM')
    })

    it.each([
      'Tích vô và tạo order',
      'Xác nhận.',
      'Tạo đơn luôn đi',
      'Đồng ý và gửi yêu cầu',
    ])('Step 6 Review: "%s" ticks termsAccepted AND triggers final confirmation modal', (utterance) => {
      const form = step2FormWithAddress({ termsAccepted: false })
      const res = runMimiV20Turn({
        utterance,
        form,
        step: 6,
        services: SERVICES,
        checklistValid: true,
        session: createMimiV20SessionState(),
      })
      expect(res.handled).toBe(true)
      expect(res.nextForm.termsAccepted).toBe(true)
      expect(res.openFinalConfirmModal).toBe(true)
      expect(res.intent).toBe('STEP6_OPEN_CONFIRM')
    })

    it('Step 1 Other Flight Purpose: fills otherFlightPurpose directly & supports 1-shot "Mục đích khác là..."', () => {
      const formOther = {
        ...createDefaultForm(),
        serviceId: 'svc-build',
        flightPurpose: 'OTHER' as const,
        otherFlightPurpose: '',
      }
      const r1 = runMimiV20Turn({
        utterance: 'Kiểm tra đường dây điện trung thế.',
        form: formOther,
        step: 1,
        services: SERVICES,
        checklistValid: false,
        session: createMimiV20SessionState(),
      })
      expect(r1.handled).toBe(true)
      expect(r1.nextForm.otherFlightPurpose).toBe('Kiểm tra đường dây điện trung thế')
      expect(r1.nextField).toBe('description')

      const r2 = runMimiV20Turn({
        utterance: 'Mục đích khác là kiểm tra cột thu phát sóng.',
        form: { ...createDefaultForm(), serviceId: 'svc-build', flightPurpose: '' as const },
        step: 1,
        services: SERVICES,
        checklistValid: false,
        session: createMimiV20SessionState(),
      })
      expect(r2.handled).toBe(true)
      expect(r2.nextForm.flightPurpose).toBe('OTHER')
      expect(r2.nextForm.otherFlightPurpose).toBe('kiểm tra cột thu phát sóng')
      expect(r2.nextField).toBe('description')

      // Exact screenshot cases: "Chọn mục đích khác." -> empty detail, then "Mục đích của tôi là đạp 4 hướng."
      const r3 = runMimiV20Turn({
        utterance: 'Chọn mục đích khác.',
        form: { ...createDefaultForm(), serviceId: 'svc-build', flightPurpose: 'CONSTRUCTION_MONITORING' },
        step: 1,
        services: SERVICES,
        checklistValid: false,
        session: createMimiV20SessionState(),
      })
      expect(r3.nextForm.flightPurpose).toBe('OTHER')
      expect(r3.nextForm.otherFlightPurpose).toBe('')
      expect(r3.nextField).toBe('otherFlightPurpose')

      const r4 = runMimiV20Turn({
        utterance: 'Mục đích của tôi là đạp 4 hướng.',
        form: { ...r3.nextForm, otherFlightPurpose: 'đích khác' },
        step: 1,
        services: SERVICES,
        checklistValid: false,
        session: createMimiV20SessionState(),
      })
      expect(r4.handled).toBe(true)
      expect(r4.nextForm.otherFlightPurpose).toBe('đạp 4 hướng')
      expect(r4.nextField).toBe('description')
    })

    it('Step 5 Schedule: updates ONLY preferredDateTo for "Cho mỗi ngày muộn nhất là ngày 30." & supports range/time', ({ onTestFinished }) => {
      vi.useFakeTimers({ toFake: ['Date'] })
      onTestFinished(() => { vi.useRealTimers() })
      vi.setSystemTime(new Date(2026, 11, 1, 12))
      const baseForm = step2FormWithAddress({
        preferredDateFrom: '2026-12-08',
        preferredDateTo: '2026-12-08',
        preferredTimeId: 't-am',
      })
      const times = [
        { id: 't-am', name: 'Buổi sáng 07:00-11:00' },
        { id: 't-pm', name: 'Buổi chiều 13:00-17:00' },
      ]

      // Exact screenshot utterance!
      const r1 = runMimiV20Turn({
        utterance: 'Cho mỗi ngày muộn nhất là ngày 30.',
        form: baseForm,
        step: 5,
        services: SERVICES,
        preferredTimes: times,
        checklistValid: true,
        session: createMimiV20SessionState(),
      })
      expect(r1.handled).toBe(true)
      expect(r1.nextForm.preferredDateFrom).toBe('2026-12-08')
      expect(r1.nextForm.preferredDateTo).toBe('2026-12-30')
      expect(r1.nextStep).toBe(5)
      expect(r1.reply).toContain('30/12/2026')

      // Switch time slot to afternoon
      const r2 = runMimiV20Turn({
        utterance: 'Đổi sang buổi chiều nha',
        form: r1.nextForm,
        step: 5,
        services: SERVICES,
        preferredTimes: times,
        checklistValid: true,
        session: createMimiV20SessionState(),
      })
      expect(r2.nextForm.preferredTimeId).toBe('t-pm')

      // Range update
      const r3 = runMimiV20Turn({
        utterance: 'Từ ngày 12 đến ngày 20',
        form: r2.nextForm,
        step: 5,
        services: SERVICES,
        preferredTimes: times,
        checklistValid: true,
        session: createMimiV20SessionState(),
      })
      expect(r3.nextForm.preferredDateFrom).toBe('2026-12-12')
      expect(r3.nextForm.preferredDateTo).toBe('2026-12-20')
    })
  })
})
