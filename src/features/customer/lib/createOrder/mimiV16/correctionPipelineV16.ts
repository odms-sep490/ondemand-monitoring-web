/**
 * MiMi AI V16 — Opt-In Continuous Correction Pipeline
 *
 * Captures misheard/misunderstood turns ONLY with explicit user consent, strips PII,
 * queues records for human review (never auto-mutates production models from a single
 * correction), and exports deterministic Vitest regression cases.
 */
import type { MimiV16Intent } from './intentEngineV16'
import type { MimiToolName } from './crossFieldGuardV16'

export interface CorrectionQueueItem {
  id: string
  recordedAt: string
  transcript: string
  predictedIntent: MimiV16Intent
  predictedTool: MimiToolName | null
  currentStep: number
  activeField: string
  correctedIntent: MimiV16Intent | null
  correctedTool: MimiToolName | null
  correctedValue: string | null
  reviewStatus: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED'
}

const PHONE_RE = /(?:\+84|0)[0-9\s.-]{8,13}/g
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g

function redactPii(text: string): string {
  return text.replace(PHONE_RE, '[REDACTED_PHONE]').replace(EMAIL_RE, '[REDACTED_EMAIL]')
}

export class ContinuousCorrectionPipelineV16 {
  private queue: CorrectionQueueItem[] = []

  recordCorrection(params: {
    consentGiven: boolean
    transcript: string
    predictedIntent: MimiV16Intent
    predictedTool: MimiToolName | null
    currentStep: number
    activeField: string
    correctedIntent?: MimiV16Intent | null
    correctedTool?: MimiToolName | null
    correctedValue?: string | null
  }): CorrectionQueueItem | null {
    // Privacy rule: never store correction transcript/audio without explicit consent
    if (!params.consentGiven) return null

    const item: CorrectionQueueItem = {
      id: `corr-${Date.now()}-${this.queue.length + 1}`,
      recordedAt: new Date().toISOString(),
      transcript: redactPii(params.transcript.trim()),
      predictedIntent: params.predictedIntent,
      predictedTool: params.predictedTool,
      currentStep: params.currentStep,
      activeField: params.activeField,
      correctedIntent: params.correctedIntent ?? null,
      correctedTool: params.correctedTool ?? null,
      correctedValue: params.correctedValue ? redactPii(params.correctedValue) : null,
      reviewStatus: 'PENDING_REVIEW',
    }
    this.queue.push(item)
    return item
  }

  getPendingQueue(): readonly CorrectionQueueItem[] {
    return this.queue.filter((x) => x.reviewStatus === 'PENDING_REVIEW')
  }

  exportApprovedRegressionCases(): Array<{
    input: string
    step: number
    activeField: string
    expectedIntent: MimiV16Intent
    expectedTool: MimiToolName | null
  }> {
    return this.queue
      .filter((x) => x.reviewStatus === 'APPROVED' && x.correctedIntent)
      .map((x) => ({
        input: x.transcript,
        step: x.currentStep,
        activeField: x.activeField,
        expectedIntent: x.correctedIntent as MimiV16Intent,
        expectedTool: x.correctedTool,
      }))
  }

  clear(): void {
    this.queue = []
  }
}
