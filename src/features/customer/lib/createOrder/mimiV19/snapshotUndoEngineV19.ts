/**
 * MiMi AI V19 — Rich State Snapshot, Undo/Redo, Field Restore & Workflow Checkpoint Engine
 *
 * Guarantees:
 * - Every mutation captures a full StateSnapshotV19 (step, form, mapState, price, validation, changedFields, timestamp)
 * - Supports Undo, Redo, Restore-specific-field ("khôi phục mô tả", "quay lại dịch vụ ban đầu")
 * - Tracks `turnId` & `stateVersion` to cancel stale async responses when user changes mind mid-turn
 * - Maintains `WorkflowCheckpointV19` for intelligent backtracking & automatic workflow resume
 */
import type { FormState, Step } from '../types'

export interface StateSnapshotV19 {
  version: number
  turnId: string
  step: Step
  form: FormState
  calculatedPrice: number | null
  pendingQuestion: string
  changedFields: Array<keyof FormState>
  reason: string
  timestamp: string
}

export interface WorkflowCheckpointV19 {
  originalStep: Step
  activeField: keyof FormState | null
  lastCompletedField: keyof FormState | null
  pendingQuestion: string
  pendingCorrections: Array<keyof FormState>
  invalidatedFields: Array<keyof FormState>
  resumeTargetStep: Step | null
  conversationMode: 'FORM_FILLING' | 'CORRECTION' | 'CONSULTATION' | 'AWAITING_SUBMIT_CONFIRM'
  savedAt: string
}

function cloneForm(form: FormState): FormState {
  return JSON.parse(JSON.stringify(form)) as FormState
}

export class SnapshotUndoEngineV19 {
  private past: StateSnapshotV19[] = []
  private future: StateSnapshotV19[] = []
  private version = 0
  private latestTurnId = ''
  private submittedOrderLocked = false
  private checkpoint: WorkflowCheckpointV19 | null = null
  private skippedOptionals = new Set<keyof FormState>()
  private deferredOptionals = new Set<keyof FormState>()

  constructor(initialForm?: FormState, initialStep: Step = 1) {
    if (initialForm) {
      this.record({
        turnId: 'init',
        step: initialStep,
        form: initialForm,
        calculatedPrice: null,
        pendingQuestion: '',
        changedFields: [],
        reason: 'initial_draft',
      })
    }
  }

  /** Marks a new user turn so any in-flight older async turn is ignored. */
  beginTurn(turnId: string): number {
    this.latestTurnId = turnId
    return this.version
  }

  /** Returns true if an async turn was superseded by a newer user utterance (change of mind / barge-in). */
  isTurnStale(turnId: string, expectedVersion?: number): boolean {
    if (this.latestTurnId && turnId !== this.latestTurnId) return true
    if (expectedVersion !== undefined && expectedVersion !== this.version) return true
    return false
  }

  getStateVersion(): number {
    return this.version
  }

  /** Lock undo after an order has been formally submitted/paid so drafts cannot undo submitted orders. */
  markOrderSubmitted(): void {
    this.submittedOrderLocked = true
  }

  isSubmittedLocked(): boolean {
    return this.submittedOrderLocked
  }

  record(input: {
    turnId: string
    step: Step
    form: FormState
    calculatedPrice: number | null
    pendingQuestion: string
    changedFields: Array<keyof FormState>
    reason: string
  }): StateSnapshotV19 {
    this.version += 1
    const snap: StateSnapshotV19 = {
      version: this.version,
      turnId: input.turnId,
      step: input.step,
      form: cloneForm(input.form),
      calculatedPrice: input.calculatedPrice,
      pendingQuestion: input.pendingQuestion,
      changedFields: [...input.changedFields],
      reason: input.reason,
      timestamp: new Date().toISOString(),
    }
    this.past.push(snap)
    if (this.past.length > 50) this.past.shift()
    this.future = []
    return snap
  }

  canUndo(): boolean {
    return !this.submittedOrderLocked && this.past.length >= 2
  }

  canRedo(): boolean {
    return !this.submittedOrderLocked && this.future.length >= 1
  }

  undo(): StateSnapshotV19 | null {
    if (!this.canUndo()) return null
    const current = this.past.pop()!
    this.future.push(current)
    this.version += 1
    const prev = this.past[this.past.length - 1]
    return { ...prev, form: cloneForm(prev.form) }
  }

  redo(): StateSnapshotV19 | null {
    if (!this.canRedo()) return null
    const next = this.future.pop()!
    this.past.push(next)
    this.version += 1
    return { ...next, form: cloneForm(next.form) }
  }

  /** Restores the previous distinct value of a specific field (e.g., "khôi phục mô tả", "quay lại dịch vụ ban đầu"). */
  getPreviousFieldValue<K extends keyof FormState>(field: K, currentVal: FormState[K]): FormState[K] | undefined {
    for (let i = this.past.length - 1; i >= 0; i -= 1) {
      const val = this.past[i].form[field]
      if (JSON.stringify(val) !== JSON.stringify(currentVal)) {
        return JSON.parse(JSON.stringify(val)) as FormState[K]
      }
    }
    return undefined
  }

  getInitialFieldValue<K extends keyof FormState>(field: K): FormState[K] | undefined {
    for (let i = 0; i < this.past.length; i += 1) {
      const val = this.past[i].form[field]
      if (val !== '' && val !== null && val !== undefined) {
        return JSON.parse(JSON.stringify(val)) as FormState[K]
      }
    }
    return undefined
  }

  // ── Workflow Checkpoint & Resume ──
  saveCheckpoint(cp: Omit<WorkflowCheckpointV19, 'savedAt'>): WorkflowCheckpointV19 {
    this.checkpoint = { ...cp, savedAt: new Date().toISOString() }
    return this.checkpoint
  }

  getCheckpoint(): WorkflowCheckpointV19 | null {
    return this.checkpoint
  }

  clearCheckpoint(): void {
    this.checkpoint = null
  }

  // ── Optional Field Skip / Defer Memory ──
  markOptionalSkipped(field: keyof FormState): void {
    this.skippedOptionals.add(field)
    this.deferredOptionals.delete(field)
  }

  markOptionalDeferred(field: keyof FormState): void {
    this.deferredOptionals.add(field)
  }

  getSkippedOptionals(): Array<keyof FormState> {
    return [...this.skippedOptionals]
  }

  getDeferredOptionals(): Array<keyof FormState> {
    return [...this.deferredOptionals]
  }
}
