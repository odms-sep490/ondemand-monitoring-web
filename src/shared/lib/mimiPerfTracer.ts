/**
 * MiMi AI End-to-End Monotonic Performance Tracer
 *
 * Uses `performance.now()` (browser monotonic high-resolution clock) per `traceId`
 * to measure every stage of the voice pipeline without cross-clock subtraction bugs.
 * Exposed on `window.__MIMI_PERF_TRACES__` in DEV / test environments only.
 */

export type MimiPerfMark =
  | 'mic_capture_started'
  | 'actual_speech_started'
  | 'vad_speech_detected'
  | 'stt_first_partial'
  | 'actual_speech_ended'
  | 'vad_speech_ended'
  | 'stt_final_transcript'
  | 'llm_request_started'
  | 'llm_first_token'
  | 'llm_first_sentence'
  | 'llm_tool_call'
  | 'tool_exec_started'
  | 'tool_exec_completed'
  | 'ui_state_updated'
  | 'ui_rendered'
  | 'tts_request_started'
  | 'tts_first_audio_chunk'
  | 'audio_playback_started'
  | 'audio_playback_completed'
  | 'barge_in_detected'
  | 'audio_playback_cancelled'
  | 'listening_resumed'

export interface MimiPerfTraceRecord {
  traceId: string
  startedAtIso: string
  utterance: string
  provider?: string
  model?: string
  backendElapsedMs?: number
  backendTtftMs?: number
  marks: Partial<Record<MimiPerfMark, number>>
  durationsMs: {
    vadStartMs?: number
    vadEndMs?: number
    sttFinalizationMs?: number
    contextAndRouteMs?: number
    llmTtftMs?: number
    toolExecutionMs?: number
    uiRenderMs?: number
    ttsFirstAudioMs?: number
    audioPlaybackStartMs?: number
    bargeInCancelMs?: number
    e2eVoiceResponseMs?: number
  }
  status: 'ok' | 'error' | 'cancelled'
  error?: string
}

const MAX_TRACES = 200
const traceBuffer: MimiPerfTraceRecord[] = []

function syncDevGlobal(): void {
  if (typeof window !== 'undefined') {
    ;(window as unknown as Record<string, unknown>).__MIMI_PERF_TRACES__ = traceBuffer
  }
}

export function createTraceId(): string {
  return `mimi-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export class MimiTurnTracer {
  readonly record: MimiPerfTraceRecord

  constructor(utterance = '', traceId = createTraceId()) {
    this.record = {
      traceId,
      startedAtIso: new Date().toISOString(),
      utterance,
      marks: {},
      durationsMs: {},
      status: 'ok',
    }
    traceBuffer.push(this.record)
    if (traceBuffer.length > MAX_TRACES) traceBuffer.shift()
    syncDevGlobal()
  }

  mark(name: MimiPerfMark, ts = performance.now()): number {
    this.record.marks[name] = Number(ts.toFixed(3))
    this.recomputeDurations()
    return ts
  }

  setProviderMeta(meta: { provider?: string; model?: string; backendElapsedMs?: number; backendTtftMs?: number }): void {
    if (meta.provider) this.record.provider = meta.provider
    if (meta.model) this.record.model = meta.model
    if (typeof meta.backendElapsedMs === 'number') this.record.backendElapsedMs = meta.backendElapsedMs
    if (typeof meta.backendTtftMs === 'number') this.record.backendTtftMs = meta.backendTtftMs
  }

  fail(err: string): void {
    this.record.status = 'error'
    this.record.error = err
  }

  cancel(): void {
    this.record.status = 'cancelled'
  }

  private diff(a?: number, b?: number): number | undefined {
    if (typeof a === 'number' && typeof b === 'number' && b >= a) {
      return Number((b - a).toFixed(2))
    }
    return undefined
  }

  private recomputeDurations(): void {
    const m = this.record.marks
    const d = this.record.durationsMs
    d.vadStartMs = this.diff(m.actual_speech_started, m.vad_speech_detected)
    d.vadEndMs = this.diff(m.actual_speech_ended, m.vad_speech_ended)
    d.sttFinalizationMs = this.diff(m.vad_speech_ended ?? m.actual_speech_ended, m.stt_final_transcript)
    d.llmTtftMs = this.record.backendTtftMs ?? this.diff(m.llm_request_started, m.llm_first_token)
    d.contextAndRouteMs = this.diff(m.stt_final_transcript, m.llm_request_started)
    d.toolExecutionMs = this.diff(m.tool_exec_started, m.tool_exec_completed)
    d.uiRenderMs = this.diff(m.ui_state_updated, m.ui_rendered)
    d.ttsFirstAudioMs = this.diff(m.tts_request_started, m.tts_first_audio_chunk)
    d.audioPlaybackStartMs = this.diff(m.tts_first_audio_chunk, m.audio_playback_started)
    d.bargeInCancelMs = this.diff(m.barge_in_detected, m.audio_playback_cancelled)
    // True End-to-End: from actual_speech_ended (or stt_final_transcript if text turn) to audio_playback_started
    const e2eStart = m.actual_speech_ended ?? m.stt_final_transcript
    d.e2eVoiceResponseMs = this.diff(e2eStart, m.audio_playback_started)
  }
}

export function getMimiPerfTraces(): readonly MimiPerfTraceRecord[] {
  return traceBuffer
}

export function clearMimiPerfTraces(): void {
  traceBuffer.length = 0
  syncDevGlobal()
}
