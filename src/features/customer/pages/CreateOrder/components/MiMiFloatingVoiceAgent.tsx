/**
 * V11 MiMi Floating Autonomous UI Voice Agent
 *
 * Replaces the old duplicated OrderConversation modal with a compact, non-blocking
 * floating voice overlay at the bottom-right corner. Interacts directly with the
 * original CreateOrderPage single source of truth (`FormState`, `step`, `checklist`,
 * `submit.openConfirm`) with real UI scroll/highlight verification and MiMi TTS.
 */
import { useLanguage } from '../../../../../shared/i18n'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AudioMutedOutlined,
  AudioOutlined,
  CloseOutlined,
  DeleteOutlined,
  HistoryOutlined,
  SendOutlined,
  SoundOutlined,
  StopOutlined,
} from '@ant-design/icons'
import { apiRequest } from '../../../../../shared/api/httpClient'
import {
  FALLBACK_ERRORS,
  startBrowserRecognition,
  type BrowserRecognitionSession,
} from '../../../../../shared/lib/browserSpeechRecognition'
import { MimiStreamingVoiceClient } from '../../../../../shared/lib/streamingVoiceClient'
import { playMimiBuffer, playMimiPcm } from '../../../../../shared/lib/playMimiPcm'
import { orderPolicyApi } from '../../../api/orderPolicyApi'
import { customPreferredTimeOption, timeWindowId } from '../../../lib/createOrder/customPreferredTime'
import {
  MIMI_VOICE_STATE_LABEL_VI,
  MiMiAudioCache,
  MiMiVoiceStateMachine,
  sanitizeMiMiSpeech,
  type MiMiVoiceState,
} from '../../../../../shared/lib/mimiVoiceV14'
import { splitVietnameseSentences } from '../../../../../shared/lib/realtimeVoiceEngine'
import { MimiTurnTracer } from '../../../../../shared/lib/mimiPerfTracer'
import { routeWithMimiLlm, runMimiLlmItemAction } from '../../../lib/createOrder/mimiV27/mimiLlmRouterClient'
import { tryHybridFastPath } from '../../../lib/createOrder/mimiV27/hybridFastPathRouter'
import { runMimiItemTurn, splitContinuation } from '../../../lib/createOrder/mimiItemUtterance'
import type { MimiQuoteSnapshot } from '../../../lib/createOrder/mimiItemTools'
import type { ItemPricingCatalog } from '../../../api/itemPricingApi'
import { nextStep as nextWizardStep, normalizeStep, previousStep as previousWizardStep, resolveRequestedStep } from '../../../lib/createOrder/steps'
import { areItemsValid } from '../../../lib/createOrder/itemPricing'
import { AIAnimatedMascot, type AIMascotState } from './AIAnimatedMascot'
import type { FormState, Step } from '../../../lib/createOrder/types'
import { ALTITUDE_MAX, ALTITUDE_MIN } from '../../../lib/createOrder/validators'
import {
  DraftHistory,
  executeFormActions,
  parseUtterance,
  preferredTimeLabel,
  type AgentServiceOption,
  type PreferredTimeCatalogItem,
} from '../../../lib/createOrder/orderActionAgent'
import {
  VoiceActionIdempotencyGuard,
  analyzeUtteranceV10,
  normalizeVietnamese,
} from '../../../lib/createOrder/v10VoiceIntelligence'
import {
  createProactiveMemory,
  processProactiveTurn,
} from '../../../lib/createOrder/proactiveWorkflowEngine'
import {
  createInitialActiveFieldContext,
  type ActiveFieldContextV16,
} from '../../../lib/createOrder/mimiV16/activeFieldContextV16'
import { runMimiV16Turn } from '../../../lib/createOrder/mimiV16/mimiOrchestratorV16'
import { detectMimiContextIntent } from '../../../lib/createOrder/mimiContextIntent'
import { captureApplicationStateV20 } from '../../../lib/createOrder/mimiV20/workflowRegistryV20'
import {
  computeNextQuestionV20,
  createMimiV20SessionState,
  runMimiV20Turn,
  runWorkflowGuardV20,
} from '../../../lib/createOrder/mimiV20/workflowEngineV20'
import {
  highlightRealUiTarget,
  observeRealUiState,
  type DirectUiActionId,
} from '../../../lib/createOrder/uiActionRegistry'
import {
  executeGeoVoiceCommand,
  type PendingGeoDisambiguation,
} from '../../../lib/createOrder/geoVoiceExecutor'
import { computeDynamicProgressV19 } from '../../../lib/createOrder/mimiV19/globalFieldRegistryV19'
import { SnapshotUndoEngineV19 } from '../../../lib/createOrder/mimiV19/snapshotUndoEngineV19'
import { runMimiV19Turn } from '../../../lib/createOrder/mimiV19/unhappyPathEngineV19'
import {
  createInitialMemoryV22,
  runMimiV22Turn,
  type ConversationMemoryV22,
} from '../../../lib/createOrder/mimiV22/intelligentBrainV22'
import {
  answerVoiceGuard,
  asksToCheckMapPlace,
  normalizeSpoken,
  rejectFreeTextBleed,
  spokenAddressQuery,
  spokenAltitudeM,
  mentionsReviewStep,
} from '../../../lib/createOrder/voiceGuards'
import {
  MiMiVoiceDiagnosticsPanel,
  type MiMiDiagnosticsSnapshot,
} from './MiMiVoiceDiagnosticsPanel'
import './MiMiFloatingVoiceAgent.css'

/** Fields shown on the "Chi tiết & quyền giám sát" step. */
const SITE_DETAIL_FIELDS = ['siteContactName', 'siteContactPhone', 'accessNotes', 'monitoringRelationship']

export interface MiMiFloatingVoiceAgentProps {
  form: FormState
  setForm: (updater: (prev: FormState) => FormState) => void
  step: Step
  onOpenStep: (step: Step) => void
  getStepError?: (step: Step, draft: FormState) => string | undefined
  services: AgentServiceOption[]
  preferredTimes: PreferredTimeCatalogItem[]
  stepValidity: Record<number, boolean>
  /** True when every monitoring item is complete (the live quotation can be trusted). */
  checklistValid: boolean
  /** Admin-configured item pricing catalog; MiMi never uses hardcoded prices. */
  itemCatalog?: ItemPricingCatalog | null
  /** Live quotation state owned by the wizard; MiMi only reads it. */
  itemQuote?: MimiQuoteSnapshot
  onRequestFinalConfirm: () => void
}

type HistoryEntry = {
  id: string
  role: 'user' | 'assistant'
  text: string
  actionId?: DirectUiActionId
}

/** Starts a timeout and records its id in `pending`, so the owning component can clear it on unmount. */
function trackTimeout(pending: Set<number>, fn: () => void, ms: number): number | undefined {
  if (typeof window === 'undefined') return undefined
  const id = window.setTimeout(() => {
    pending.delete(id)
    fn()
  }, ms)
  pending.add(id)
  return id
}

/** Like trackTimeout, for animation frames. */
function trackFrame(pending: Set<number>, fn: () => void): number | undefined {
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return undefined
  const id = window.requestAnimationFrame(() => {
    pending.delete(id)
    fn()
  })
  pending.add(id)
  return id
}

const mimiAudioCache = new MiMiAudioCache(64)

export function MiMiFloatingVoiceAgent({
  form,
  setForm,
  step,
  onOpenStep,
  getStepError,
  services,
  preferredTimes,
  stepValidity,
  checklistValid,
  itemCatalog,
  itemQuote,
  onRequestFinalConfirm,
}: MiMiFloatingVoiceAgentProps) {
  const { lang } = useLanguage()
  const [active, setActive] = useState(false)
  const [minimized, setMinimized] = useState(false)
  const [voiceState, setVoiceState] = useState<MiMiVoiceState>('IDLE')
  const [muted, setMuted] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [liveTranscript, setLiveTranscript] = useState('')
  const rmsShownAtRef = useRef(0)
  // Voice turns run from callbacks created on an earlier render; the page's submit check must
  // see the current form, or it reports filled fields as missing and jumps back to them.
  const finalConfirmRef = useRef(onRequestFinalConfirm)
  finalConfirmRef.current = onRequestFinalConfirm
  const [subtitle, setSubtitle] = useState('Dạ, MiMi chào bạn nè! Nhấn Micro rồi nói yêu cầu, MiMi sẽ điền trực tiếp trên trang giúp bạn nha.')
  const [voiceError, setVoiceError] = useState('')
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [typedInput, setTypedInput] = useState('')
  const [speechAnalyser, setSpeechAnalyser] = useState<AnalyserNode | null>(null)
  const [showDiagnostics, setShowDiagnostics] = useState(() => {
    if (typeof window === 'undefined') return false
    return new URLSearchParams(window.location.search).get('mimiDiag') === '1'
  })
  const [diag, setDiag] = useState<MiMiDiagnosticsSnapshot>({
    micPermission: 'unknown',
    inputVolumeRms: 0,
    vadState: 'IDLE',
    wsStatus: 'BROWSER_SR',
    partialTranscript: '',
    finalTranscript: '',
    activeAsrModel: 'PhoWhisper-small + whisper-tiny',
    gpuStatus: 'RTX 3050 CUDA FP16',
    llmLatencyMs: null,
    currentTool: 'NONE',
    ttsPlaybackState: 'IDLE',
    ttsFirstAudibleMs: null,
    bargeInCount: 0,
    ttsUnderruns: 0,
    ttsUnderrunMs: 0,
    totalResponseLatencyMs: null,
  })

  // Dev-only Ctrl+Shift+D shortcut to toggle MiMi Voice Diagnostics Mode
  useEffect(() => {
    if (typeof window === 'undefined' || !import.meta.env.DEV) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        setShowDiagnostics((v) => !v)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Query real microphone permission state when diagnostics is open
  useEffect(() => {
    if (!showDiagnostics || typeof navigator === 'undefined' || !navigator.permissions?.query) return
    navigator.permissions
      .query({ name: 'microphone' as PermissionName })
      .then((res) => {
        const mapped = res.state === 'granted' || res.state === 'denied' || res.state === 'prompt' ? res.state : 'unknown'
        setDiag((d) => ({ ...d, micPermission: mapped }))
      })
      .catch(() => {})
  }, [showDiagnostics])

  const stateMachineRef = useRef(new MiMiVoiceStateMachine())
  const pendingGeoDisambiguationRef = useRef<PendingGeoDisambiguation | null>(null)
  const v19UndoEngineRef = useRef(new SnapshotUndoEngineV19(form, step))
  const v22MemoryRef = useRef<ConversationMemoryV22>(createInitialMemoryV22(step))
  const utteranceSeqRef = useRef(0)
  const setMachineState = useCallback((next: MiMiVoiceState, err?: string) => {
    const snap = stateMachineRef.current.transition(next, err)
    setVoiceState(snap.state)
  }, [])

  const listening = voiceState === 'LISTENING' || voiceState === 'TRANSCRIBING'

  // Services carry no price any more: the price follows the monitoring items and the admin catalog.
  const agentServices = useMemo(
    () => services.map((service) => ({ ...service, defaultPrice: null, basePrice: null })) as AgentServiceOption[],
    [services],
  )
  const liveRef = useRef({ form, setForm, step, services: agentServices, preferredTimes, stepValidity, checklistValid, itemCatalog, itemQuote })
  liveRef.current = { form, setForm, step, services: agentServices, preferredTimes, stepValidity, checklistValid, itemCatalog, itemQuote }

  const activeRef = useRef(active)
  activeRef.current = active
  const mutedRef = useRef(muted)
  mutedRef.current = muted
  const historyRef = useRef(history)
  historyRef.current = history

  const draftHistoryRef = useRef(new DraftHistory())
  const idempotencyRef = useRef(new VoiceActionIdempotencyGuard(5000))
  const proactiveMemoryRef = useRef(createProactiveMemory(true))
  const mimiV16ContextRef = useRef<ActiveFieldContextV16 | null>(null)
  const awaitingMapAdvanceRef = useRef(false)
  const v20SessionRef = useRef(createMimiV20SessionState())
  const previousServiceRef = useRef<{ id: string; name: string } | null>(null)
  const sessionIdRef = useRef<string | null>(null)
  const sessionRevisionRef = useRef<number>(0)
  const recognitionRef = useRef<BrowserRecognitionSession | null>(null)
  const streamingClientRef = useRef<MimiStreamingVoiceClient | null>(null)
  const streamingActiveRef = useRef(false)
  const speculativeAbortRef = useRef<AbortController | null>(null)
  const speculativeQueryRef = useRef<string>('')
  const ttsAbortRef = useRef<AbortController | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const activeHtmlAudioRef = useRef<HTMLAudioElement | null>(null)
  const silenceTimerRef = useRef<number | undefined>(undefined)

  // Always track manual user edits & step changes on the original form so MiMi stays 100% synchronized.
  useEffect(() => {
    draftHistoryRef.current.observe(form)
    v20SessionRef.current.stateVersion += 1
  }, [form, step, checklistValid])

  // Deferred work scheduled by this component; cleared on unmount so nothing fires after teardown.
  const pendingTimersRef = useRef(new Set<number>())
  const pendingFramesRef = useRef(new Set<number>())

  const stopAudio = useCallback((markInterrupted = false) => {
    if (markInterrupted && stateMachineRef.current.getState() === 'SPEAKING') {
      stateMachineRef.current.interrupt()
      setVoiceState('INTERRUPTED')
    } else {
      stateMachineRef.current.nextTurn()
    }
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort()
      ttsAbortRef.current = null
    }
    if (activeHtmlAudioRef.current) {
      try {
        activeHtmlAudioRef.current.pause()
        activeHtmlAudioRef.current.src = ''
      } catch {
        // ignore
      }
      activeHtmlAudioRef.current = null
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
    setSpeechAnalyser(null)
    streamingClientRef.current?.setTtsPlaying(false)
  }, [])

  const stopListening = useCallback(() => {
    if (silenceTimerRef.current !== undefined) {
      window.clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = undefined
    }
    if (streamingClientRef.current) {
      const client = streamingClientRef.current
      streamingClientRef.current = null
      streamingActiveRef.current = false
      void client.stop()
      setDiag((d) => ({ ...d, wsStatus: 'DISCONNECTED', vadState: 'IDLE', inputVolumeRms: 0 }))
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {
        // ignore
      }
      recognitionRef.current = null
    }
    if (stateMachineRef.current.getState() === 'LISTENING' || stateMachineRef.current.getState() === 'TRANSCRIBING') {
      setMachineState('IDLE')
    }
  }, [setMachineState])

  useEffect(() => {
    const timers = pendingTimersRef.current
    const frames = pendingFramesRef.current
    return () => {
      stopListening()
      stopAudio()
      timers.forEach((id) => window.clearTimeout(id))
      timers.clear()
      frames.forEach((id) => window.cancelAnimationFrame(id))
      frames.clear()
    }
  }, [stopAudio, stopListening])

  const ensureSpeechSessionId = useCallback(async (signal: AbortSignal): Promise<string> => {
    if (sessionIdRef.current) return sessionIdRef.current
    const created = await apiRequest<{ id: string; revision?: number }>('/api/customer/order-conversations', {
      method: 'POST',
      signal,
      timeoutMs: 12_000,
    })
    sessionIdRef.current = created.id
    sessionRevisionRef.current = typeof created.revision === 'number' ? created.revision : 0
    return created.id
  }, [])

  /** Call real backend LLM for support, consultation, and structured draft slot extraction. */
  const callSupportLlm = useCallback(
    async (userText: string): Promise<{ reply: string; draftPatch: Partial<FormState> }> => {
      const ac = new AbortController()
      const draftPatch: Partial<FormState> = {}
      try {
        const sid = await ensureSpeechSessionId(ac.signal)
        const cur = liveRef.current
        const view = await apiRequest<{
          revision?: number
          state?: {
            messages?: Array<{ role?: string; content?: string }>
            draft?: Record<string, unknown>
          }
        }>(`/api/customer/order-conversations/${sid}/messages`, {
          method: 'POST',
          body: {
            revision: sessionRevisionRef.current,
            requestId: `mimi-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            text: userText,
            customerContext: {
              currentStep: cur.step,
              locationConfirmed: cur.form.locationStatus === 'confirmed',
              ...(cur.form.locationStatus === 'confirmed' && cur.form.address ? { address: cur.form.address } : {}),
            },
          },
          signal: ac.signal,
          timeoutMs: 25_000,
        })
        if (typeof view.revision === 'number') sessionRevisionRef.current = view.revision
        const draft = view.state?.draft
        if (draft && typeof draft === 'object') {
          if (typeof draft.siteContactName === 'string' && draft.siteContactName.trim() && !cur.form.siteContactName.trim()) {
            draftPatch.siteContactName = draft.siteContactName.trim()
          }
          if (typeof draft.siteContactPhone === 'string' && draft.siteContactPhone.trim() && !cur.form.siteContactPhone.trim()) {
            draftPatch.siteContactPhone = draft.siteContactPhone.trim()
          }
          if (typeof draft.accessNotes === 'string' && draft.accessNotes.trim() && !cur.form.accessNotes.trim()) {
            draftPatch.accessNotes = draft.accessNotes.trim()
          }
          if (typeof draft.description === 'string' && draft.description.trim() && !cur.form.description.trim()) {
            draftPatch.description = draft.description.trim()
          }
          if (typeof draft.serviceId === 'string' && draft.serviceId.trim() && !cur.form.serviceId) {
            const exists = cur.services.some((s) => s.id === draft.serviceId)
            if (exists) draftPatch.serviceId = draft.serviceId
          }
          if (typeof draft.preferredDateFrom === 'string' && draft.preferredDateFrom.trim() && !cur.form.preferredDateFrom) {
            draftPatch.preferredDateFrom = draft.preferredDateFrom.trim()
          }
          if (typeof draft.preferredDateTo === 'string' && draft.preferredDateTo.trim() && !cur.form.preferredDateTo) {
            draftPatch.preferredDateTo = draft.preferredDateTo.trim()
          }
          if (typeof draft.preferredTimeId === 'string' && draft.preferredTimeId.trim() && !cur.form.preferredTimeId) {
            draftPatch.preferredTimeId = draft.preferredTimeId.trim()
          }
        }
        const msgs = view.state?.messages ?? []
        const lastAssistant = [...msgs].reverse().find((m) => m.role === 'assistant' && m.content)
        if (lastAssistant?.content) return { reply: lastAssistant.content.trim(), draftPatch }
      } catch {
        // Keep an unavailable order assistant inside the current workflow.
      }
      return {
        reply: 'Dạ hiện tại máy chủ AI tư vấn đang bận một chút á. Bạn vẫn có thể nói lệnh trực tiếp như "chọn kiểm tra nhà xưởng", "mô tả là..." để MiMi điền giúp ngay trên trang nha!',
        draftPatch,
      }
    },
    [ensureSpeechSessionId],
  )

  /**
   * Plays MiMi voice chunks from the order conversation speech endpoint.
   * - Pipelined sentence chunking: plays chunk N while prefetching chunk N+1
   * - LRU cache and in-flight deduplication for repeated speech.
   * - Generation-token guard: 0 overlapping / stale audio after barge-in
   */
  const speakWithMiMi = useCallback(
    async (text: string, onFinished?: () => void) => {
      stopAudio()
      setVoiceError('')
      const clean = sanitizeMiMiSpeech(text)
      if (!clean || mutedRef.current || !activeRef.current) {
        onFinished?.()
        return
      }
      idempotencyRef.current.recordAssistantSpeech(clean)

      const turnToken = stateMachineRef.current.nextTurn()
      const controller = new AbortController()
      ttsAbortRef.current = controller
      setMachineState('SPEAKING')
      streamingClientRef.current?.setTtsPlaying(true)
      const ttsStartedAt = performance.now()
      setDiag((d) => ({ ...d, ttsPlaybackState: 'FETCHING' }))

      try {
        const chunks = splitVietnameseSentences(clean, 95)
        if (!chunks.length) return
        const sid = await ensureSpeechSessionId(controller.signal)
        if (controller.signal.aborted || !stateMachineRef.current.isCurrentTurn(turnToken) || !activeRef.current) {
          return
        }

        let ctx: AudioContext | null = null
        let analyser: AnalyserNode | null = null
        if (typeof AudioContext !== 'undefined') {
          try {
            ctx = new AudioContext()
            analyser = ctx.createAnalyser()
            analyser.fftSize = 256
            analyser.connect(ctx.destination)
            audioCtxRef.current = ctx
            setSpeechAnalyser(analyser)
          } catch {
            ctx = null
            analyser = null
          }
        }

        if (ctx && analyser) {
          await ctx.resume()
          if (controller.signal.aborted || !stateMachineRef.current.isCurrentTurn(turnToken)) return
          const audioContext = ctx
          const output = analyser
          const isCurrent = () => !controller.signal.aborted &&
            stateMachineRef.current.isCurrentTurn(turnToken) && activeRef.current
          const fetchSentence = async (text: string) => {
            const response = await apiRequest<Response>(
              `/api/customer/order-conversations/${sid}/speech/stream`,
              {
                method: 'POST',
                body: { text },
                headers: { Accept: 'application/octet-stream' },
                responseType: 'stream',
                signal: controller.signal,
                timeoutMs: 95_000,
              },
            )
            const contentType = response.headers.get('Content-Type') ?? ''
            if (!response.body || (!contentType.startsWith('audio/') &&
                !contentType.startsWith('application/octet-stream'))) {
              await response.body?.cancel()
              throw new Error('Không nhận được luồng âm thanh từ MiMi.')
            }
            return { contentType, bytes: await response.arrayBuffer() }
          }
          const prepare = (text: string) => {
            // Observe early rejection while the preceding sentence is still playing.
            return fetchSentence(text).then(audio => ({ audio }), error => ({ error }))
          }
          let started = false
          const onStart = () => {
            if (started) return
            started = true
            const firstAudibleMs = Math.max(1, Math.round(performance.now() - ttsStartedAt))
            setDiag((d) => ({ ...d, ttsPlaybackState: 'PLAYING', ttsFirstAudibleMs: firstAudibleMs }))
            const w = window as unknown as { __MIMI_TTS_METRICS__?: Array<{ ts: number; firstAudibleMs: number; chunks: number }> }
            w.__MIMI_TTS_METRICS__ = [...(w.__MIMI_TTS_METRICS__ ?? []), { ts: Date.now(), firstAudibleMs, chunks: chunks.length }]
          }

          let pending = prepare(chunks[0])
          for (let i = 0; i < chunks.length && isCurrent(); i++) {
            const result = await pending
            if (!isCurrent()) break
            if ('error' in result) throw result.error
            const { contentType, bytes } = result.audio
            if (i + 1 < chunks.length) pending = prepare(chunks[i + 1])
            if (contentType.startsWith('application/octet-stream')) {
              await playMimiPcm(bytes, audioContext, output, controller.signal, onStart)
            } else {
              const buffer = await audioContext.decodeAudioData(bytes)
              if (isCurrent()) await playMimiBuffer(buffer, audioContext, output, controller.signal, onStart)
            }
          }
          return
        }

        const fetchChunk = async (chunkText: string): Promise<Blob> => {
          const { blob } = await mimiAudioCache.getOrFetch(chunkText, async () => {
            const res = await apiRequest<Blob>(`/api/customer/order-conversations/${sid}/speech/stream`, {
              method: 'POST',
              body: { text: chunkText },
              responseType: 'blob',
              signal: controller.signal,
              timeoutMs: 95_000,
            })
            if (!res || res.size < 128) {
              throw new Error('Không nhận được âm thanh hợp lệ từ MiMi.')
            }
            return res
          })
          return blob
        }

        let nextPromise: Promise<Blob> | null = fetchChunk(chunks[0])
        for (let i = 0; i < chunks.length; i++) {
          if (controller.signal.aborted || !stateMachineRef.current.isCurrentTurn(turnToken) || !activeRef.current) break
          const currentBlob = await nextPromise!
          nextPromise = i + 1 < chunks.length ? fetchChunk(chunks[i + 1]) : null
          if (controller.signal.aborted || !stateMachineRef.current.isCurrentTurn(turnToken) || !activeRef.current) break

          const url = URL.createObjectURL(currentBlob)
          await new Promise<void>((resolve) => {
            const el = new Audio(url)
            activeHtmlAudioRef.current = el
            const done = () => {
              URL.revokeObjectURL(url)
              if (activeHtmlAudioRef.current === el) activeHtmlAudioRef.current = null
              resolve()
            }
            el.onplaying = () => {
              if (i === 0) {
                const firstAudibleMs = Math.max(1, Math.round(performance.now() - ttsStartedAt))
                setDiag((d) => ({ ...d, ttsPlaybackState: 'PLAYING', ttsFirstAudibleMs: firstAudibleMs }))
              }
            }
            el.onended = done
            el.onerror = done
            void el.play().catch(done)
          })
        }
      } catch (err) {
        if (!controller.signal.aborted && stateMachineRef.current.isCurrentTurn(turnToken)) {
          const message = err instanceof Error ? err.message : 'Giọng MiMi local chưa sẵn sàng.'
          setVoiceError(message)
          setMachineState('ERROR', message)
          setDiag((d) => ({ ...d, ttsPlaybackState: 'ERROR' }))
        }
      } finally {
        if (ttsAbortRef.current === controller) {
          controller.abort()
          ttsAbortRef.current = null
          if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
            void audioCtxRef.current.close().catch(() => {})
            audioCtxRef.current = null
          }
          setSpeechAnalyser(null)
          streamingClientRef.current?.setTtsPlaying(false)
          setDiag((d) => ({ ...d, ttsPlaybackState: 'IDLE' }))
          if (stateMachineRef.current.getState() === 'SPEAKING') {
            setMachineState(streamingActiveRef.current ? 'LISTENING' : 'IDLE')
          }
          onFinished?.()
        }
      }
    },
    [ensureSpeechSessionId, setMachineState, stopAudio],
  )

  const startListeningRef = useRef<() => void>(() => {})

  /**
   * Execute a finalized user utterance directly against the real CreateOrderPage state,
   * verify the resulting state, highlight affected UI targets, and reply with MiMi's voice.
   */
  const handleUtterance = useCallback(
    async (rawText: string, utteranceId?: string) => {
      const heard = rawText.trim()
      if (!heard) return
      const purposeList = liveRef.current.step === 1 && !liveRef.current.form.flightPurpose
        ? document.querySelector<HTMLSelectElement>('#co-flight-purpose')
        : null
      const visiblePurposes = purposeList && purposeList.size > 1
        ? Array.from(purposeList.options).filter(option => option.value && !option.hidden && !option.disabled).map(option => option.label)
        : []
      const spoken = normalizeSpoken(heard, liveRef.current.services, visiblePurposes)
      if (!idempotencyRef.current.shouldAcceptFinalUtterance(utteranceId, spoken)) return

      stopAudio(true)
      setMachineState('THINKING')
      setVoiceError('')
      setLiveTranscript(heard)

      const cur = liveRef.current
      const before = observeRealUiState({
        form: cur.form,
        step: cur.step,
        services: cur.services,
        preferredTimes: cur.preferredTimes,
        checklistValid: cur.checklistValid,
        stepValidity: cur.stepValidity,
      })

      const v10 = analyzeUtteranceV10(spoken, {
        workflow: 'create_order',
        currentStep: before.currentStep,
        availableServices: before.availableServices.map((s) => ({ id: s.id, name: s.name })),
        selectedServiceId: before.selectedServiceId,
        selectedServiceName: before.selectedServiceName ?? undefined,
        previousServiceId: previousServiceRef.current?.id,
        previousServiceName: previousServiceRef.current?.name,
        utteranceId,
      })

      const turnTracer = new MimiTurnTracer(heard)
      turnTracer.mark('stt_final_transcript')
      let reply = ''
      let guardReply: string | null
      let itemTurn: ReturnType<typeof runMimiItemTurn>
      let executedActionId: DirectUiActionId | undefined
      let shouldResumeMic = true
      let effectiveForm: FormState = cur.form
      let effectiveStep: Step = cur.step
      let navigationError: string | undefined
      let navigationPreface = ''
      let bleedRejected = false
      const applyFormUpdate = (proposed: FormState) => {
        const next = rejectFreeTextBleed(spoken, effectiveForm, proposed)
        if (next !== proposed) bleedRejected = true
        if (JSON.stringify(next) === JSON.stringify(effectiveForm)) return
        draftHistoryRef.current.record(effectiveForm, next)
        effectiveForm = next
        cur.setForm(() => next)
        turnTracer.mark('ui_state_updated')
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
          trackFrame(pendingFramesRef.current, () => turnTracer.mark('ui_rendered'))
        }
      }
      // Validity is always judged on the form as this turn leaves it (an item added or fixed earlier in the same
      // turn counts), never on the render that started the turn.
      const itemsValidFor = (draft: FormState) =>
        cur.itemCatalog
          ? areItemsValid(draft.monitoringItems ?? [], draft.coverageArea, cur.itemCatalog)
          : cur.checklistValid
      // Step 2's validity prop covers the items too; this is the location/area part on its own.
      const step2FormValidFor = (draft: FormState) =>
        getStepError ? getStepError(2, draft) === undefined : cur.stepValidity[2] || !cur.checklistValid
      const applyStepUpdate = (requested: Step) => {
        if (bleedRejected) return
        // Step 3 (checklist) was merged into step 2: forward requests land on step 4, anything else on step 2.
        const next: Step = resolveRequestedStep(requested, effectiveStep)
        if (next > effectiveStep) {
          const requiredStep = previousWizardStep(next)
          // The prop's step-2 flag also reflects the items as rendered before this turn; those are re-checked below.
          const staleInvalid =
            cur.stepValidity[requiredStep] === false && (requiredStep !== 2 || cur.checklistValid)
          navigationError = getStepError
            ? getStepError(requiredStep, effectiveForm)
            : staleInvalid ? 'Bạn điền đủ các mục bắt buộc nha.' : undefined
          if (!navigationError && requiredStep >= 2 && !itemsValidFor(effectiveForm)) {
            navigationError = 'Bạn thêm đủ và hoàn tất các hạng mục giám sát ở bước 2 nha (nói loại quan sát, hoặc bấm "Ghim điểm"/"Khoanh item" trên bản đồ).'
          }
          if (navigationError) return
        }
        if (next !== effectiveStep) {
          effectiveStep = next
          onOpenStep(next)
        }
      }

      const itemSentence = splitContinuation(spoken)
      const currentQuestion = computeNextQuestionV20(captureApplicationStateV20({
        stateVersion: v20SessionRef.current.stateVersion,
        step: cur.step,
        form: cur.form,
        services: cur.services,
        checklistValid: cur.checklistValid,
        skippedOptionalFields: v20SessionRef.current.skippedOptionalFields,
      }))
      const intentHint = detectMimiContextIntent(spoken, cur.step, currentQuestion.nextField)
      const mapCommand = normalizeVietnamese(spoken)
      const policyCommand = mapCommand.match(/^(?:(?:mimi|cho toi|cho minh)\s+)*(mo|xem|doc|tom tat|xem tom tat)\s+(?:giup (?:toi|minh)\s+)?(dieu khoan(?: su dung)?|chinh sach (?:xu ly du lieu|bao mat))(?:\s+(?:giup toi|giup minh|nha|a))*$/)
      const previousRequest = historyRef.current.filter((entry) => entry.role === 'user').at(-1)
      const endTimeEdit = mapCommand.match(/^\s*(?:(?:doi|sua|chinh) )?gio ket thuc (?:thanh|sang|la) (.+)$/)
        ?? (previousRequest && /\bgio ket thuc\b/.test(normalizeVietnamese(previousRequest.text))
          ? mapCommand.match(/^(?:doi|sua|chinh) (?:sang|thanh) (.+)$/) : null)
      const contactCommand = cur.step === 4 && (
        /^(?:chuyen|qua|sang|quay lai)\b/.test(mapCommand) &&
        !/\b(?:buoc|truoc|sau|tiep)\b/.test(mapCommand)
      )
      const phoneDigits = mapCommand.replace(/[\s.+()-]/g, '')
      const partialPhone = cur.step === 4 && (
        /^\d{1,8}$/.test(phoneDigits) ||
        (/\b(?:doc|noi|nhap) so dien thoai\b/.test(mapCommand) && !/\d/.test(mapCommand))
      )
      const mapDone = /\b(?:da |vua )?(?:chon|ve|khoanh)(?: (?:diem|vi tri|vung|khu vuc))? xong\b|\b(?:xong roi|hoan tat|kiem tra (?:lai |giup )?(?:ban do|vi tri|vung))\b/.test(mapCommand)
      const mapHelp = /\b(?:cach|huong dan|lam sao|the nao)\b.*\b(?:chon|ve|khoanh|ban do)\b/.test(mapCommand)
      const mapNext = /^(?:(?:cho |giup )?(?:minh |toi |con |em )?)?(?:tiep tuc|tiep theo|(?:sang|qua|chuyen sang) buoc (?:sau|3|ba|4|bon|noi dung giam sat))(?: (?:di|nhe|nha|a))?[.!?]?$/.test(mapCommand)
      const mapConfirmed = awaitingMapAdvanceRef.current &&
        /^(?:ok(?:ay)?|vang|da(?: vang)?|dong y|duoc(?: roi)?|co|uh|u)(?: (?:nhe|nha|a))?$/.test(mapCommand)
      awaitingMapAdvanceRef.current = false

      try {
        if (contactCommand || (intentHint === 'clarify_navigation' && !/\b(?:buoc|ten|lien he)\b/.test(mapCommand))) {
          reply = `MiMi chưa rõ bạn muốn chuyển sang bước nào. ${currentQuestion.question}`
        } else if (partialPhone || (intentHint === 'clarify_phone' && !/\d/.test(mapCommand))) {
          reply = 'MiMi chưa nghe đủ số điện thoại. Bạn đọc lại toàn bộ số của người liên hệ, bắt đầu từ số 0, hoặc nhập trực tiếp vào ô Số điện thoại nhé.'
        } else if (policyCommand) {
          const kind = policyCommand[2].startsWith('dieu khoan') ? 'terms' : 'privacy'
          if (policyCommand[1].includes('tom tat')) {
            try {
              const policy = await orderPolicyApi.current()
              const document = policy.translations.vi[kind]
              const points = document.sections.slice(0, 4).map(({ heading, paragraphs }) => {
                const firstSentence = paragraphs.find((paragraph) => paragraph.trim())
                  ?.match(/^.*?[.!?](?=\s|$)/)?.[0]
                return firstSentence ? `${heading}: ${firstSentence}` : heading
              })
              reply = `${document.title}. Các ý chính: ${points.join(' ')} Bạn có thể mở tài liệu để đọc đầy đủ trước khi đồng ý.`
            } catch {
              reply = 'MiMi chưa tải được tài liệu để tóm tắt. Bạn thử lại sau nha.'
            }
          } else {
            const link = document.querySelector<HTMLButtonElement>(`.co-review-agreement [data-mimi-policy="${kind}"]`)
            if (link && !link.disabled) {
              link.click()
              reply = kind === 'terms' ? 'MiMi đã mở điều khoản sử dụng.' : 'MiMi đã mở chính sách xử lý dữ liệu.'
            } else {
              reply = 'Bạn có thể mở tài liệu trong mục Điều khoản & bảo mật ở bước rà soát.'
            }
          }
        } else if (cur.step >= 5 && endTimeEdit) {
          const slot = customPreferredTimeOption(cur.form.preferredTimeId)
            ?? cur.preferredTimes.find((item) => item.id === cur.form.preferredTimeId)
          const time = endTimeEdit[1].match(/^(\d{1,2}|muoi)(?::([0-5]\d)|\s*gio(?:\s+([0-5]?\d)\s*phut)?)?(?:\s+(sang|chieu|toi))?$/)
          const hour = time?.[1] === 'muoi' ? 10 : Number(time?.[1])
          const period = time?.[4]
          const hour24 = (period === 'chieu' || period === 'toi') && hour < 12 ? hour + 12 : hour
          const end = `${String(hour24).padStart(2, '0')}:${(time?.[2] ?? time?.[3] ?? '0').padStart(2, '0')}`
          const updated = time && customPreferredTimeOption(timeWindowId(slot?.startTime, end))
          if (updated) {
            applyFormUpdate({ ...effectiveForm, preferredTimeId: updated.id })
            reply = effectiveForm.preferredTimeId === updated.id
              ? `Khung giờ mong muốn hiện là ${updated.name}.`
              : 'MiMi chưa đổi được giờ kết thúc. Bạn kiểm tra lại lịch bay mong muốn nha.'
          } else {
            reply = 'Bạn nói rõ giờ kết thúc theo định dạng 24 giờ, ví dụ 10:00, và chọn giờ sau giờ bắt đầu nha.'
          }
        } else if (cur.step > 2 && /^quay lai buoc (?:chon )?(?:vi tri|2)(?: giup (?:toi|minh))?[.!?]?$/.test(mapCommand)) {
          applyStepUpdate(2)
          reply = 'Đã quay lại bước Chọn vị trí. Bạn có thể tìm địa chỉ hoặc chọn điểm trực tiếp trên bản đồ.'
        } else if (cur.step === 2 && (mapDone || mapHelp || mapNext || mapConfirmed || (intentHint === 'map_review' && !/\b(?:tim|doi|ban kinh|met|ha)\b|\d/.test(mapCommand)))) {
          const locationConfirmed = cur.form.locationStatus === 'confirmed' && Boolean(cur.form.locationConfirmedAt)
          if (!locationConfirmed) {
            reply = 'Bạn nhập địa chỉ rồi bấm Tìm vị trí và chọn kết quả, hoặc bấm Chọn trên bản đồ rồi chạm vào điểm cần giám sát. Chọn xong, bạn khoanh vùng giám sát nhé.'
          } else if (!step2FormValidFor(cur.form)) {
            reply = 'Ở mục Khoanh vùng giám sát, chọn Tự vẽ vùng, Đa giác, Chữ nhật hoặc Hình tròn rồi vẽ trực tiếp trên bản đồ. Hãy để điểm đã chọn nằm trong vùng và kiểm tra diện tích hiển thị. Xong rồi bạn nói “đã chọn xong” để MiMi kiểm tra nhé.'
          } else if (!cur.checklistValid) {
            reply = 'Vị trí và vùng giám sát đã hợp lệ. Bạn thêm các hạng mục cần giám sát ngay tại Bước 2: nói loại quan sát (ví dụ "thêm hạng mục ..."), hoặc bấm "Ghim điểm"/"Khoanh item" rồi bấm lên bản đồ. Báo giá sẽ cập nhật ngay bên cạnh.'
          } else if (mapNext || mapConfirmed) {
            applyStepUpdate(4)
            reply = 'Đã sang bước 4: thông tin hiện trường. Bạn điền người liên hệ và điều kiện ra vào nha.'
          } else {
            awaitingMapAdvanceRef.current = true
            reply = 'MiMi đã kiểm tra vị trí, vùng và hạng mục giám sát hợp lệ. Bạn muốn sang bước 4 không?'
          }
        } else if (/^(lam lai thao tac|redo|tien lai thao tac)$/.test(mapCommand) && draftHistoryRef.current.canRedo) {
          // Replay only the still-current draft version restored by the fast undo path.
          const restored = draftHistoryRef.current.redo()
          if (restored.ok) {
            effectiveForm = restored.form
            cur.setForm(() => restored.form)
            reply = 'MiMi đã áp dụng lại thao tác vừa hoàn tác.'
          } else {
            reply = restored.reason
          }
        } else if (v10.intent === 'UNDO') {
          const restored = draftHistoryRef.current.undo()
          if (restored.ok) {
            effectiveForm = restored.form
            cur.setForm(() => restored.form)
            executedActionId = 'UNDO_LAST_ACTION'
            reply = 'MiMi hoàn tác thao tác vừa rồi cho bạn rồi đó! Bạn muốn chọn lại mục nào nè?'
          } else {
            reply = restored.reason
          }
        } else if (cur.itemCatalog && (itemTurn = runMimiItemTurn(itemSentence.text, effectiveForm, { catalog: cur.itemCatalog, quote: cur.itemQuote ?? { status: 'idle', breakdown: null, itemIds: [] }, lang })) !== null) {
          // Item tools: add/update/remove items and read the live quotation (no prices computed here).
          if (itemTurn.nextForm !== effectiveForm) applyFormUpdate(itemTurn.nextForm)
          if (itemSentence.continues && itemTurn.ok && effectiveStep === 2) {
            // "…rồi tiếp tục": the move is judged on the form after this very change.
            navigationPreface = `${itemTurn.reply} `
            applyStepUpdate(nextWizardStep(effectiveStep))
          } else if (itemTurn.openItemsStep && effectiveStep !== 2) applyStepUpdate(2)
          reply = itemTurn.reply
        } else if ((guardReply = answerVoiceGuard(spoken)) !== null) {
          reply = guardReply
        } else {
          // 0a. Confidence-Aware Hybrid Fast-Path (< 1ms) for simple, unambiguous deterministic commands.
          // Ambiguous, multi-intent, contextual, consultation, date-parsing, and submit commands ALWAYS route to DeepSeek.
          setMachineState('EXECUTING')
          const fastAction = tryHybridFastPath(spoken, {
            form: cur.form,
            step: cur.step,
            preferredTimes: cur.preferredTimes,
            services: cur.services,
          })

          if (fastAction) {
            const fpStart = performance.now()
            turnTracer.mark('tool_exec_started')
            if (fastAction.kind === 'OPEN_MAP') {
              applyStepUpdate(fastAction.targetStep)
              highlightRealUiTarget('.co-map-shell, .leaflet-container')
              reply = fastAction.reply
            } else if (fastAction.kind === 'GO_BACK') {
              applyStepUpdate(fastAction.targetStep)
              reply = fastAction.reply
            } else if (fastAction.kind === 'UNDO') {
              const restored = draftHistoryRef.current.undo()
              if (restored.ok) {
                applyFormUpdate({ ...restored.form })
                executedActionId = 'UNDO_LAST_ACTION'
                reply = fastAction.reply
              } else {
                reply = 'Dạ, chưa có thao tác trước đó để hoàn tác ạ.'
              }
            } else if (fastAction.kind === 'SELECT_TIME_SLOT') {
              const nextForm: FormState = { ...cur.form, preferredTimeId: fastAction.preferredTimeId }
              applyFormUpdate(nextForm)
              reply = fastAction.reply
            } else if (fastAction.kind === 'CLEAR_FIELD') {
              const nextForm: FormState = { ...cur.form }
              ;(nextForm as unknown as Record<string, unknown>)[fastAction.field] = ''
              applyFormUpdate(nextForm)
              reply = fastAction.reply
            } else if (fastAction.kind === 'DRAW_SHAPE') {
              const shapeVi =
                fastAction.shape === 'POLYGON'
                  ? 'đa giác'
                  : fastAction.shape === 'RECTANGLE'
                    ? 'hình chữ nhật'
                    : 'hình tròn'
              const geoCmd = fastAction.radiusM ? `vẽ ${shapeVi} bán kính ${fastAction.radiusM} mét` : `vẽ ${shapeVi}`
              const geoRes = await executeGeoVoiceCommand(geoCmd, {
                form: cur.form,
                step: cur.step,
                pendingDisambiguation: pendingGeoDisambiguationRef.current,
              })
              if (geoRes.mutated && geoRes.nextForm !== cur.form) {
                applyFormUpdate(geoRes.nextForm)
                reply = fastAction.reply
              } else {
                // Ensure selected shape mode is persisted in FormState and reflected on map
                applyFormUpdate({ ...cur.form, coverageAreaShape: fastAction.shape })
                if (cur.step !== 2) applyStepUpdate(2)
                reply = fastAction.reply
              }
            } else if (fastAction.kind === 'REVIEW_ORDER' || fastAction.kind === 'NEGATE_SUBMIT') {
              reply = fastAction.reply
            }
            const fpMs = Math.max(1, Math.round(performance.now() - fpStart))
            turnTracer.mark('tool_exec_completed')
            setDiag((d) => ({
              ...d,
              finalTranscript: spoken,
              llmLatencyMs: fpMs,
              currentTool: `FAST_PATH:${fastAction.kind}`,
              totalResponseLatencyMs: fpMs,
            }))
          } else {
          // 0b. Unified LLM-First System & Route Brain (DeepSeek streaming JSON router)
          const recentHistory = historyRef.current.slice(-6).map((t) => ({
            role: (t.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
            content: t.text,
          }))
          turnTracer.mark('llm_request_started')
          const llmRoute = await routeWithMimiLlm({
            utterance: spoken,
            currentStep: cur.step,
            form: cur.form,
            services: cur.services,
            preferredTimes: cur.preferredTimes,
            history: recentHistory,
            traceId: turnTracer.record.traceId,
          })

          if (llmRoute && llmRoute.handled) {
            turnTracer.mark('llm_first_token')
            turnTracer.mark('llm_first_sentence')
            turnTracer.setProviderMeta({
              provider: llmRoute.provider ?? 'deepseek',
              model: llmRoute.model,
              backendElapsedMs: llmRoute.elapsedMs,
              backendTtftMs: llmRoute.ttftMs,
            })
            turnTracer.mark('tool_exec_started')
            let nextForm: FormState = { ...cur.form }
            let mutatedByLlm = false

            // Handle undoLastAction via real DraftHistory snapshot stack
            if (llmRoute.undoLastAction) {
              const restored = draftHistoryRef.current.undo()
              if (restored.ok) {
                nextForm = { ...restored.form }
                mutatedByLlm = true
                executedActionId = 'UNDO_LAST_ACTION'
              }
            }

            // Handle selective clearFields without wiping unrelated form state
            if (Array.isArray(llmRoute.clearFields) && llmRoute.clearFields.length > 0) {
              for (const fieldKey of llmRoute.clearFields) {
                if (fieldKey in nextForm) {
                  ;(nextForm as unknown as Record<string, unknown>)[fieldKey] = ''
                  mutatedByLlm = true
                }
              }
            }

            const patch = { ...llmRoute.draftPatch }
            // The router has no altitude field, so the height on the details step is read here.
            // A height spoken about an item is not the flight altitude.
            const altitude = cur.step === 4 && !llmRoute.itemAction ? spokenAltitudeM(spoken) : undefined
            const altitudeValid = altitude !== undefined && altitude >= ALTITUDE_MIN && altitude <= ALTITUDE_MAX
            if (altitudeValid) patch.altitudeM = altitude
            delete patch.termsAccepted
            if (Object.keys(patch).length > 0) {
              nextForm = { ...nextForm, ...patch }
              mutatedByLlm = true
            }

            const spokenAddress = cur.step === 2 ? spokenAddressQuery(spoken) : undefined
            let mapReply: string | undefined
            if ((llmRoute.mapAction && llmRoute.mapAction.type !== 'NONE') || spokenAddress) {
              let geoCmd = ''
              if (llmRoute.mapAction?.type === 'SEARCH_PLACE' && llmRoute.mapAction.query) {
                geoCmd = `tìm ${llmRoute.mapAction.query}`
              } else if (spokenAddress) {
                geoCmd = `tìm ${spokenAddress}`
              } else if (llmRoute.mapAction?.type === 'CLEAR_AREA') {
                geoCmd = 'xóa vùng'
              } else if (llmRoute.mapAction?.type === 'DRAW_AREA') {
                const shapeVi =
                  llmRoute.mapAction.shape === 'RECTANGLE'
                    ? 'hình chữ nhật'
                    : llmRoute.mapAction.shape === 'POLYGON'
                      ? 'đa giác'
                      : 'hình tròn'
                if (typeof llmRoute.mapAction.areaHa === 'number' && llmRoute.mapAction.areaHa > 0) {
                  geoCmd = `khoanh ${shapeVi} ${llmRoute.mapAction.areaHa} hecta`
                } else if (typeof llmRoute.mapAction.radiusM === 'number' && llmRoute.mapAction.radiusM > 0) {
                  geoCmd = `vẽ ${shapeVi} bán kính ${llmRoute.mapAction.radiusM} mét`
                } else {
                  geoCmd = `vẽ ${shapeVi}`
                }
              }
              if (geoCmd) {
                const geoRes = await executeGeoVoiceCommand(geoCmd, {
                  form: nextForm,
                  step: cur.step,
                  pendingDisambiguation: pendingGeoDisambiguationRef.current,
                })
                if (geoRes.handled) mapReply = geoRes.reply
                if (geoRes.pendingDisambiguation !== undefined) {
                  pendingGeoDisambiguationRef.current = geoRes.pendingDisambiguation
                }
                if (geoRes.mutated && geoRes.nextForm !== nextForm) {
                  nextForm = geoRes.nextForm
                  mutatedByLlm = true
                }
              }
            }

            const llmItemTurn = llmRoute.itemAction
              ? runMimiLlmItemAction(nextForm, llmRoute.itemAction, {
                  catalog: cur.itemCatalog ?? null,
                  quote: cur.itemQuote ?? { status: 'idle', breakdown: null, itemIds: [] },
                  lang,
                })
              : undefined
            if (llmItemTurn && llmItemTurn.nextForm !== nextForm) {
              nextForm = llmItemTurn.nextForm
              mutatedByLlm = true
            }
            // A refused item change is answered first; MiMi does not move on past it.
            const itemRefused = llmItemTurn?.ok === false

            if (mutatedByLlm) {
              applyFormUpdate(nextForm)
              turnTracer.mark('ui_state_updated')
              trackFrame(pendingFramesRef.current, () => turnTracer.mark('ui_rendered'))
            }
            turnTracer.mark('tool_exec_completed')
            setDiag((d) => ({
              ...d,
              finalTranscript: spoken,
              llmLatencyMs: llmRoute.elapsedMs ?? null,
              currentTool: `${llmRoute.intent}${llmRoute.undoLastAction ? ':UNDO' : ''}${llmRoute.validateForm ? ':VALIDATE' : ''}${llmRoute.reviewOrder ? ':REVIEW' : ''}`,
              totalResponseLatencyMs: llmRoute.elapsedMs ?? null,
            }))

            const movingPastMap = !itemRefused && cur.step === 2 && (
              llmRoute.navigation === 'NEXT_STEP' ||
              (llmRoute.navigation === 'GOTO_STEP' && (llmRoute.targetStep ?? 0) > 2 && normalizeStep(llmRoute.targetStep as Step) > 2)
            )
            const mapNeedsAttention = movingPastMap && (!step2FormValidFor(effectiveForm) || !itemsValidFor(effectiveForm))
            if (itemRefused) {
              // Stay where the customer is.
            } else if (llmItemTurn?.openItemsStep && cur.step !== 2) {
              applyStepUpdate(2)
            } else if (mapNeedsAttention) {
              mapReply ??= !step2FormValidFor(effectiveForm)
                ? 'Bạn chọn đúng vị trí trên bản đồ và khoanh vùng giám sát xong thì MiMi mới chuyển bước tiếp được nhé.'
                : 'Bạn thêm các hạng mục cần giám sát ở Bước 2 (nói loại quan sát, hoặc bấm "Ghim điểm"/"Khoanh item" trên bản đồ) rồi MiMi mới chuyển sang bước 4 được nhé.'
            } else if (llmRoute.navigation === 'NEXT_STEP' && cur.step < 6) {
              // "Qua bước rà soát" from an earlier step: open review if everything before it is done,
              // so the screen matches what MiMi says.
              const toReview = mentionsReviewStep(`${spoken} ${llmRoute.reply}`) &&
                ([1, 2, 4, 5] as Step[]).every((s) => s === cur.step || cur.stepValidity[s])
              applyStepUpdate(toReview ? 6 : nextWizardStep(cur.step))
            } else if (llmRoute.navigation === 'PREV_STEP' && cur.step > 1) {
              applyStepUpdate(previousWizardStep(cur.step))
            } else if (llmRoute.navigation === 'GOTO_STEP' && llmRoute.targetStep) {
              applyStepUpdate(llmRoute.targetStep)
            } else if (cur.step === 2 && itemsValidFor(effectiveForm) && SITE_DETAIL_FIELDS.some((key) => key in patch)) {
              // Show the step that holds what was just filled in.
              applyStepUpdate(4)
            }

            if (llmRoute.openSubmitConfirm) {
              executedActionId = 'REQUEST_FINAL_CONFIRMATION'
              trackTimeout(pendingTimersRef.current, () => finalConfirmRef.current(), mutatedByLlm ? 120 : 0)
            }

            reply = llmItemTurn
              ? [mapReply, llmItemTurn.reply].filter(Boolean).join(' ')
              : mapReply || llmRoute.reply
            if (altitude !== undefined) {
              reply = altitudeValid
                ? `MiMi đã đặt độ cao giám sát ${altitude} mét.`
                : `Độ cao giám sát phải từ ${ALTITUDE_MIN} đến ${ALTITUDE_MAX} mét. Bạn đọc lại độ cao giúp MiMi nhé.`
            }
            // The review step is already open, so do not ask whether to open it.
            if (cur.step !== 6 && effectiveStep === 6 && !llmRoute.openSubmitConfirm) {
              reply = 'MiMi đã mở bước rà soát. Bạn kiểm tra lại thông tin, đánh dấu ô đồng ý rồi bấm Gửi yêu cầu nhé.'
            }
            // Never ask the customer to confirm a place that was not looked up.
            if (cur.step === 2 && !mapReply && !llmItemTurn && !nextForm.address && asksToCheckMapPlace(reply)) {
              reply = 'MiMi chưa tìm được địa điểm đó trên bản đồ. Bạn nói "địa chỉ là" rồi đọc tên địa điểm giúp MiMi nhé.'
            }
          } else {
          // 1a-00. Offline Fallback: V22 Contextual STT Correction, Short-Answer, Strict Mutation Guard, Location & Verify-Before-Response
          const v22 = runMimiV22Turn(spoken, {
            form: cur.form,
            currentStep: cur.step,
            checklistValid: cur.checklistValid,
            memory: v22MemoryRef.current,
            stateVersion: v19UndoEngineRef.current.getStateVersion(),
          })
          v22MemoryRef.current = v22.nextMemory

          if (v22.handled && v22.pendingLocationSearchQuery) {
            const geoSearch = await executeGeoVoiceCommand(`tìm ${v22.pendingLocationSearchQuery}`, {
              form: cur.form,
              step: cur.step,
              pendingDisambiguation: pendingGeoDisambiguationRef.current,
            })
            if (geoSearch.pendingDisambiguation !== undefined) {
              pendingGeoDisambiguationRef.current = geoSearch.pendingDisambiguation
            }
            if (geoSearch.mutated && geoSearch.nextForm !== cur.form) {
              applyFormUpdate(geoSearch.nextForm)
            }
            applyStepUpdate(geoSearch.nextStep)
            reply = geoSearch.handled && geoSearch.reply ? geoSearch.reply : v22.reply
          } else if (v22.handled) {
            if (v22.mutated && v22.nextForm !== cur.form) {
              applyFormUpdate(v22.nextForm)
            }
            applyStepUpdate(v22.nextStep)
            reply = v22.reply
          } else {
          // 1a-0. V19 Advanced Unhappy Path, Backtracking, Multi-Field Correction, Description Editing, Undo/Redo & Barge-In
          const v19 = runMimiV19Turn(v22.stt.normalizedTranscript || spoken, {
            form: cur.form,
            currentStep: cur.step,
            services: cur.services as Array<AgentServiceOption & { defaultPrice?: number | null; basePrice?: number | null }>,
            preferredTimes: cur.preferredTimes.map((slot) => ({
              id: slot.id,
              label: preferredTimeLabel(slot),
            })),
            checklistValid: cur.checklistValid,
            awaitingSubmitConfirmation: Boolean(mimiV16ContextRef.current?.awaitingSubmitConfirmation),
            turnId: utteranceId,
            undoEngine: v19UndoEngineRef.current,
          })
          if (v19.stopTtsImmediately) {
            stopAudio(true)
          }
          if (v19.cancelledPendingSubmission && mimiV16ContextRef.current) {
            mimiV16ContextRef.current = { ...mimiV16ContextRef.current, awaitingSubmitConfirmation: false }
          }
          if (v19.handled) {
            if (v19.mutated && v19.nextForm !== cur.form) {
              applyFormUpdate(v19.nextForm)
            }
            applyStepUpdate(v19.nextStep)
            if (v19.openFilePicker) {
              const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]')
              fileInput?.click()
            }
            reply = v19.reply
          } else {
          // 1a. V18 HCMC GeoAI Autonomous Geocoding, Area Drawing & Map Control
          const geoResult = await executeGeoVoiceCommand(spoken, {
            form: cur.form,
            step: cur.step,
            pendingDisambiguation: pendingGeoDisambiguationRef.current,
          })
          if (geoResult.pendingDisambiguation !== undefined) {
            pendingGeoDisambiguationRef.current = geoResult.pendingDisambiguation
          }
          if (geoResult.handled) {
            if (geoResult.mutated && geoResult.nextForm !== cur.form) {
              applyFormUpdate(geoResult.nextForm)
            }
            applyStepUpdate(geoResult.nextStep)
            reply = geoResult.reply
          } else {
          // 1a. V20 Workflow Synchronization, Map Tools & Navigation Handshake
          let confirmedStep: Step = cur.step
          const v20Turn = runMimiV20Turn({
            utterance: spoken,
            form: cur.form,
            step: cur.step,
            services: cur.services as Array<{ id: string; name: string; defaultPrice?: number | null }>,
            preferredTimes: cur.preferredTimes,
            checklistValid: cur.checklistValid,
            session: v20SessionRef.current,
            navigate: (targetStep) => {
              confirmedStep = targetStep
              applyStepUpdate(targetStep)
              return true
            },
            readActualStep: () => confirmedStep,
            onRequestFinalConfirm: () => finalConfirmRef.current(),
          })
          if (v20Turn.handled) {
            if (v20Turn.mutated && v20Turn.nextForm !== cur.form) {
              applyFormUpdate(v20Turn.nextForm)
            }
            applyStepUpdate(v20Turn.nextStep)
            if (v20Turn.openFinalConfirmModal) {
              executedActionId = 'REQUEST_FINAL_CONFIRMATION'
              if (v20Turn.mutated) {
                // Allow React to commit `termsAccepted = true` before opening ConfirmSubmitModal
                trackTimeout(pendingTimersRef.current, () => finalConfirmRef.current(), 120)
              } else {
                finalConfirmRef.current()
              }
            }
            reply = v20Turn.reply
          } else {
          // 1b. V16 Domain-Aware Skills, Active Field Context, Structured Tool Routing & Cross-Field Protection
          if (!mimiV16ContextRef.current) {
            mimiV16ContextRef.current = createInitialActiveFieldContext(
              cur.form,
              cur.step,
              cur.services.map((s) => ({ id: s.id, name: s.name })),
            )
          }
          const v16Turn = runMimiV16Turn(spoken, mimiV16ContextRef.current, {
            form: cur.form,
            currentStep: cur.step,
            services: cur.services.map((s) => ({
              id: s.id,
              name: s.name,
              description: s.description,
              basePrice: s.defaultPrice ?? undefined,
            })),
            preferredTimes: cur.preferredTimes,
            checklistValid: cur.checklistValid,
            onNavigateStep: (targetStep) => applyStepUpdate(targetStep),
            onSubmitOrder: () => finalConfirmRef.current(),
          })
          mimiV16ContextRef.current = v16Turn.nextContext

          if (v16Turn.handled) {
            if (v16Turn.mutated && v16Turn.nextForm !== cur.form) {
              if (cur.form.serviceId && v16Turn.nextForm.serviceId !== cur.form.serviceId) {
                const prevSvc = cur.services.find((s) => s.id === cur.form.serviceId)
                if (prevSvc) previousServiceRef.current = { id: prevSvc.id, name: prevSvc.name }
              }
              applyFormUpdate(v16Turn.nextForm)
            }
            applyStepUpdate(v16Turn.nextStep)
            reply = v16Turn.reply
          } else {
          // 2. V15 Proactive Workflow Engine (deterministic 12-step cycle + dynamic slot filling)
          const proactive = processProactiveTurn(spoken, {
            form: cur.form,
            step: cur.step,
            services: cur.services as Array<AgentServiceOption & { defaultPrice?: number | null }>,
            preferredTimes: cur.preferredTimes,
            stepValidity: cur.stepValidity,
            checklistValid: cur.checklistValid,
            memory: proactiveMemoryRef.current,
          })

          // Apply direct form updates to single source of truth
          if (proactive.uiActions.length > 0 && proactive.nextForm !== cur.form) {
            if (cur.form.serviceId && proactive.nextForm.serviceId !== cur.form.serviceId) {
              const prevSvc = cur.services.find((s) => s.id === cur.form.serviceId)
              if (prevSvc) previousServiceRef.current = { id: prevSvc.id, name: prevSvc.name }
            }
            applyFormUpdate(proactive.nextForm)
          }

          // Auto-advance or navigate real step
          applyStepUpdate(proactive.nextStep)

          // Highlight & scroll to real target field
          if (proactive.highlightSelector) {
            highlightRealUiTarget(proactive.highlightSelector)
          }

          // Optional upload trigger (only when user explicitly asked)
          if (proactive.openUploadDialog) {
            const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]')
            fileInput?.click()
          }

          // Explicit final confirmation modal (never auto-submits silently)
          if (proactive.openFinalConfirmModal) {
            finalConfirmRef.current()
            executedActionId = 'REQUEST_FINAL_CONFIRMATION'
          }

          if (proactive.conversationState === 'PAUSED') {
            shouldResumeMic = false
          }

          // If proactive engine handled it deterministically (and NOT ambiguous), use its reply directly!
          if (proactive.uiActions.length > 0 || (!proactive.needsLlmFallback && proactive.intent !== 'AMBIGUOUS')) {
            reply = proactive.reply
            if (proactive.uiActions[0]) {
              const act = proactive.uiActions[0].actionType
              if (act === 'SELECT_SERVICE' || act === 'CHANGE_SERVICE') executedActionId = act
              else if (act === 'SELECT_FLIGHT_PURPOSE') executedActionId = 'SELECT_FLIGHT_PURPOSE'
              else if (act === 'FILL_DESCRIPTION' || act === 'APPEND_DESCRIPTION') executedActionId = 'FILL_DESCRIPTION'
              else if (act === 'PREVIOUS_STEP') executedActionId = 'PREVIOUS_STEP'
              else if (act === 'ADVANCE_STEP') executedActionId = 'NEXT_STEP'
            }
          } else {
            // Complex open-ended consultation -> try Local Action Agent first, then backend LLM with clean fallback
            const parsed = v10.shouldExecuteUiAction
              ? parseUtterance(v10.normalizedCommandForAgent || spoken, {
                  services: before.availableServices,
                  preferredTimes: cur.preferredTimes,
                })
              : { actions: [] }

            if (parsed.actions.length > 0) {
              const executed = executeFormActions(effectiveForm, parsed.actions, {
                services: before.availableServices as never,
                purposeLabels: {
                  CONSTRUCTION_MONITORING: 'Giám sát thi công',
                  INDUSTRIAL_INSPECTION: 'Kiểm tra nhà xưởng',
                  SURVEY_MONITORING: 'Khảo sát và đo đạc',
                  AREA_MONITORING: 'Giám sát khu vực',
                  FOREST_MONITORING: 'Giám sát rừng',
                  AGRICULTURE: 'Nông nghiệp',
                  OTHER: 'Mục đích khác',
                },
                items: cur.itemCatalog
                  ? { catalog: cur.itemCatalog, quote: cur.itemQuote ?? { status: 'idle', breakdown: null, itemIds: [] }, lang }
                  : undefined,
                handlers: {
                  preferredTimes: cur.preferredTimes,
                  openStep: applyStepUpdate,
                },
              })
              if (executed.form !== effectiveForm) applyFormUpdate(executed.form)
              const okSummary = executed.results.find((r) => r.ok && r.message)?.message
              reply = okSummary ? `${okSummary}. ${proactive.reply}` : proactive.reply
            } else if (!currentQuestion.stepComplete) {
              reply = `MiMi chưa nghe rõ. ${currentQuestion.question}`
            } else {
              const llm = await callSupportLlm(spoken)
              if (Object.keys(llm.draftPatch).length > 0) {
                applyFormUpdate({ ...effectiveForm, ...llm.draftPatch })
              }
              // Never dead-end on LLM busy; always keep workflow moving
              reply = llm.reply.includes('đang bận')
                ? `Hiện máy chủ tư vấn nâng cao phản hồi hơi chậm, nhưng MiMi vẫn điền đơn trực tiếp cùng bạn được nha! ${proactive.reply}`
                : llm.reply
            }
          }
          }
          }
          }
          }
          }
          }
          }
        }
      } catch (err) {
        console.error('[MiMi] handleUtterance error:', err)
        if (!reply) {
          reply = 'MiMi gặp trục trặc nhẹ khi xử lý câu vừa rồi. Bạn nói lại giúp MiMi nhé!'
        }
      } finally {
        if (stateMachineRef.current.getState() === 'THINKING' || stateMachineRef.current.getState() === 'EXECUTING') {
          setMachineState('IDLE')
        }
      }

      // Use the updated step and form to validate the reply before display and speech.
      const guardSnap = captureApplicationStateV20({
        stateVersion: v20SessionRef.current.stateVersion,
        step: effectiveStep,
        form: effectiveForm,
        services: liveRef.current.services as Array<{ id: string; name: string; defaultPrice?: number | null }>,
        checklistValid: liveRef.current.checklistValid,
        skippedOptionalFields: v20SessionRef.current.skippedOptionalFields,
      })
      const guarded = runWorkflowGuardV20({
        snapshot: guardSnap,
        proposedField: null,
        proposedReply: reply,
        responseStateVersion: guardSnap.stateVersion,
      })
      if (!guarded.allowed && guarded.safeReply) {
        reply = guarded.safeReply
      }

      // The layer's reply claims it stored the sentence; never report a write that did not happen.
      if (bleedRejected)
        reply =
          JSON.stringify(effectiveForm) === JSON.stringify(cur.form)
            ? 'MiMi chưa ghi câu này vào đơn vì nghe giống câu hỏi hoặc thông tin của mục khác. Phần này đội vận hành sẽ tư vấn thêm, còn bạn muốn điền mục nào tiếp theo ạ?'
            : 'MiMi đã cập nhật thông tin bạn vừa nói và giữ nguyên các mục khác rồi nè. Bạn muốn điền mục nào tiếp theo ạ?'

      if (executedActionId === 'REQUEST_FINAL_CONFIRMATION' && effectiveStep === 6) {
        reply = cur.form.termsAccepted
          ? 'Bạn kiểm tra lại thông tin trong hộp xác nhận rồi bấm Xác nhận gửi. Yêu cầu sẽ được gửi sau khi bạn bấm nút đó.'
          : 'Bạn đọc và đánh dấu ô đồng ý trong mục Điều khoản & bảo mật. Sau đó bấm Gửi yêu cầu để mở hộp xác nhận.'
      }

      const currentStepError = effectiveStep === 4 || effectiveStep === 5
        ? getStepError?.(effectiveStep, effectiveForm) : undefined
      if (navigationError || currentStepError) {
        reply = `${navigationPreface}Mình vẫn đang ở bước ${effectiveStep}. ${navigationError ?? currentStepError}`
      }
      setSubtitle(reply)
      if (/mục đích (?:chuyến )?bay/i.test(reply) && !liveRef.current.form.flightPurpose) {
        window.dispatchEvent(new Event('mimi:choose-flight-purpose'))
      }
      v22MemoryRef.current = { ...v22MemoryRef.current, pendingQuestion: reply }
      setHistory((prev) => [
        ...prev.slice(-18),
        { id: `u-${Date.now()}`, role: 'user', text: heard },
        { id: `a-${Date.now() + 1}`, role: 'assistant', text: reply, actionId: executedActionId },
      ])

      turnTracer.mark('tts_request_started')
      await speakWithMiMi(reply, () => {
        turnTracer.mark('audio_playback_completed')
        // Continuous hands-free conversation: reactivate microphone automatically unless paused
        if (shouldResumeMic && activeRef.current && !mutedRef.current) {
          trackTimeout(pendingTimersRef.current, () => {
            if (activeRef.current && !mutedRef.current) {
              turnTracer.mark('listening_resumed')
              startListeningRef.current()
            }
          }, 60)
        }
      })
    },
    [callSupportLlm, getStepError, onOpenStep, setMachineState, speakWithMiMi, stopAudio],
  )

  const startListening = useCallback(() => {
    // If continuous AudioWorklet + GPU WebSocket STT is already open, stay hands-free without restarting mic!
    if (streamingClientRef.current && streamingActiveRef.current) {
      stopAudio(true)
      setMachineState('LISTENING')
      return
    }
    stopAudio(true)
    stopListening()
    setVoiceError('')

    const startBrowserFallback = () => {
      let latest = ''
      let dispatched = false
      let watchdogTimer: number | undefined

      const dispatchFinalTranscript = (text: string) => {
        if (dispatched) return
        dispatched = true
        if (silenceTimerRef.current !== undefined) {
          window.clearTimeout(silenceTimerRef.current)
          silenceTimerRef.current = undefined
        }
        if (watchdogTimer !== undefined) {
          window.clearTimeout(watchdogTimer)
          watchdogTimer = undefined
        }
        recognitionRef.current = null
        const resolved = text.trim()
        if (resolved && activeRef.current) {
          void handleUtterance(resolved, `voice-${Date.now()}-${++utteranceSeqRef.current}`)
        } else if (stateMachineRef.current.getState() === 'LISTENING' || stateMachineRef.current.getState() === 'TRANSCRIBING') {
          setMachineState('IDLE')
        }
      }

      const session = startBrowserRecognition({
        onTranscript: (spoken) => {
          const clean = spoken.trim()
          if (!clean || dispatched) return
          stopAudio(true)
          setMachineState('TRANSCRIBING')
          latest = clean
          setLiveTranscript(clean)
          if (silenceTimerRef.current !== undefined) window.clearTimeout(silenceTimerRef.current)
          if (watchdogTimer !== undefined) window.clearTimeout(watchdogTimer)
          silenceTimerRef.current = window.setTimeout(() => {
            const rec = recognitionRef.current
            rec?.stop()
            watchdogTimer = trackTimeout(pendingTimersRef.current, () => {
              if (!dispatched) {
                rec?.abort()
                dispatchFinalTranscript(latest)
              }
            }, 700)
          }, 900)
        },
        onEnd: (finalText) => {
          dispatchFinalTranscript(finalText || latest)
        },
        onError: (err) => {
          if (err === 'aborted' || err === 'no-speech') {
            if (latest && !dispatched) {
              dispatchFinalTranscript(latest)
            }
            return
          }
          if (watchdogTimer !== undefined) window.clearTimeout(watchdogTimer)
          recognitionRef.current = null
          if (err === 'not-allowed' || err === 'audio-capture') {
            const msg = 'Không mở được micro. Bạn có thể cấp quyền micro hoặc nhập nhanh bên dưới.'
            setVoiceError(msg)
            setMachineState('ERROR', msg)
          } else if (FALLBACK_ERRORS.has(err)) {
            const msg = 'Trình duyệt không hỗ trợ nhận dạng giọng nói trực tiếp. Bạn có thể gõ lệnh cho MiMi bên dưới.'
            setVoiceError(msg)
            setMachineState('ERROR', msg)
          } else {
            setMachineState('IDLE')
          }
        },
      })
      if (!session) {
        const msg = 'Trình duyệt chưa hỗ trợ Web Speech API. Bạn có thể gõ lệnh trực tiếp bên dưới.'
        setVoiceError(msg)
        setMachineState('ERROR', msg)
        return
      }
      recognitionRef.current = session
      setDiag((d) => ({ ...d, wsStatus: 'BROWSER_SR' }))
      ;(window as unknown as { __MIMI_PIPELINE_MODE__?: string }).__MIMI_PIPELINE_MODE__ = 'browser_speech_fallback'
      setMachineState('LISTENING')
    }

    // Primary Production Pipeline: Continuous AudioWorklet PCM16 + WebSocket -> Silero VAD v6 -> RTX 3050 Two-Stage ASR
    const canStreamWs =
      typeof window !== 'undefined' &&
      typeof WebSocket !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof AudioContext !== 'undefined'

    if (!canStreamWs) {
      startBrowserFallback()
      return
    }

    const wsUrl =
      (import.meta.env.VITE_MIMI_STT_WS_URL as string | undefined)?.trim() ||
      'ws://127.0.0.1:8766/ws/voice-stt'

    setDiag((d) => ({ ...d, wsStatus: 'CONNECTING' }))
    const client = new MimiStreamingVoiceClient(wsUrl, {
      onReady: (meta) => {
        setDiag((d) => ({
          ...d,
          wsStatus: 'CONNECTED',
          activeAsrModel: meta.model.includes('PhoWhisper') ? 'PhoWhisper-small + whisper-tiny' : meta.model,
          gpuStatus: meta.device === 'cuda' ? 'RTX 3050 CUDA FP16' : 'CPU INT8 Fallback',
        }))
        ;(window as unknown as { __MIMI_PIPELINE_MODE__?: string }).__MIMI_PIPELINE_MODE__ = 'streaming_ws_gpu'
      },
      onRmsLevel: (rms) => {
        // Only the diagnostics panel shows this; a re-render per mic frame stalls audio playback.
        const now = performance.now()
        if (now - rmsShownAtRef.current < 250) return
        rmsShownAtRef.current = now
        setDiag((d) => (Math.abs(d.inputVolumeRms - rms) > 0.015 ? { ...d, inputVolumeRms: rms } : d))
      },
      onStateChange: (st) => {
        if (st === 'SPEECH_DETECTED') {
          setDiag((d) => ({ ...d, vadState: 'SPEECH' }))
        } else if (st === 'LISTENING' || st === 'IDLE') {
          setDiag((d) => ({ ...d, vadState: 'IDLE' }))
        } else if (st === 'RECOVERING') {
          setDiag((d) => ({ ...d, wsStatus: 'CONNECTING' }))
        }
      },
      onPartialTranscript: (ev) => {
        if (!activeRef.current) return
        setLiveTranscript(ev.text)
        setMachineState('TRANSCRIBING')
        setDiag((d) => ({ ...d, partialTranscript: ev.text }))
        // Speculative Processing (reversible only — NEVER mutates form state or submits orders!)
        if (ev.stablePartial && ev.text.length >= 6) {
          const locMatch = ev.text.match(/(?:trường fpt|fpt university|nhà văn hóa sinh viên|khu công nghệ cao|quận \d+|thủ đức|cát lái)/i)
          const q = locMatch?.[0]?.trim()
          if (q && q.toLowerCase() !== speculativeQueryRef.current.toLowerCase()) {
            speculativeAbortRef.current?.abort()
            const ctrl = new AbortController()
            speculativeAbortRef.current = ctrl
            speculativeQueryRef.current = q
            void apiRequest(`/api/geocoding/search?q=${encodeURIComponent(q)}`, {
              method: 'GET',
              signal: ctrl.signal,
              timeoutMs: 3000,
            }).catch(() => {})
          }
        }
      },
      onFinalTranscript: (ev) => {
        if (!activeRef.current) return
        const resolved = ev.text.trim()
        if (!resolved) return
        // Cancel speculative prefetch if final transcript diverges
        if (speculativeQueryRef.current && !resolved.toLowerCase().includes(speculativeQueryRef.current.toLowerCase())) {
          speculativeAbortRef.current?.abort()
          speculativeAbortRef.current = null
          speculativeQueryRef.current = ''
        }
        setLiveTranscript(resolved)
        setDiag((d) => ({ ...d, finalTranscript: resolved, vadState: 'SILENCE' }))
        void handleUtterance(resolved, ev.utteranceId || `ws-${Date.now()}-${++utteranceSeqRef.current}`)
      },
      onBargeInDetected: () => {
        stopAudio(true)
        setDiag((d) => ({ ...d, bargeInCount: d.bargeInCount + 1, ttsPlaybackState: 'INTERRUPTED' }))
      },
      onError: (err) => {
        setVoiceError(err)
      },
    })

    streamingClientRef.current = client
    void client
      .start()
      .then(() => {
        if (!activeRef.current) {
          void client.stop()
          return
        }
        streamingActiveRef.current = true
        setDiag((d) => ({ ...d, wsStatus: 'CONNECTED', micPermission: 'granted' }))
        ;(window as unknown as { __MIMI_PIPELINE_MODE__?: string }).__MIMI_PIPELINE_MODE__ = 'streaming_ws_gpu'
        setMachineState('LISTENING')
      })
      .catch((err) => {
        console.error('[MiMi-Streaming] start failed, falling back to browser SR:', err)
        if (streamingClientRef.current === client) {
          streamingClientRef.current = null
          streamingActiveRef.current = false
        }
        startBrowserFallback()
      })
  }, [handleUtterance, setMachineState, stopAudio, stopListening])

  startListeningRef.current = startListening

  const activateMiMi = () => {
    activeRef.current = true
    setActive(true)
    setVoiceError('')
    const cur = liveRef.current
    const startWithIntro = (introReply: string, selector: string | null) => {
      setSubtitle(introReply)
      if (selector?.includes('#co-flight-purpose') && !cur.form.flightPurpose) {
        window.dispatchEvent(new Event('mimi:choose-flight-purpose'))
      }
      if (selector) highlightRealUiTarget(selector)
      if (!mutedRef.current) {
        void speakWithMiMi(introReply, () => {
          if (activeRef.current && !mutedRef.current) {
            trackTimeout(pendingTimersRef.current, () => {
              if (activeRef.current && !mutedRef.current) startListeningRef.current()
            }, 220)
          }
        })
      } else {
        startListening()
      }
    }

    if (cur.step === 1) {
      if (!cur.form.serviceId) {
        startWithIntro(
          'Chào bạn, bạn muốn giám sát gì để MiMi chọn dịch vụ giúp bạn nha?',
          '.co-service-grid',
        )
        return
      }
      if (!cur.form.flightPurpose) {
        startWithIntro(
          'Bạn chọn mục đích chuyến bay trong danh sách, hoặc nói mục bạn muốn để MiMi điền giúp nha.',
          '#co-flight-purpose, select[aria-label*="Mục đích"]',
        )
        return
      }
      if (cur.form.flightPurpose === 'OTHER' && !cur.form.otherFlightPurpose.trim()) {
        startWithIntro(
          'Chào bạn nè! Bạn đang chọn Mục đích khác, bạn nói rõ mục đích chuyến bay cụ thể để MiMi điền vào giúp nha!',
          'input[aria-label*="Mục đích khác"]',
        )
        return
      }
      if (!cur.form.description.trim()) {
        startWithIntro(
          'Chào bạn nè! Tiếp theo là phần mô tả yêu cầu: bạn muốn drone giám sát những nội dung cụ thể nào tại khu vực đó?',
          'textarea',
        )
        return
      }
    }

    const siteError = cur.step === 4 ? getStepError?.(4, cur.form) : undefined
    if (siteError) {
      startWithIntro(`Mình đang ở bước 4. ${siteError}`, null)
      return
    }

    const intro = processProactiveTurn('Xin chào', {
      form: cur.form,
      step: cur.step,
      services: cur.services as Array<AgentServiceOption & { defaultPrice?: number | null }>,
      preferredTimes: cur.preferredTimes,
      stepValidity: cur.stepValidity,
      checklistValid: cur.checklistValid,
      memory: proactiveMemoryRef.current,
    })
    startWithIntro(intro.reply, intro.highlightSelector)
  }

  const stopConversation = () => {
    stopListening()
    stopAudio()
    awaitingMapAdvanceRef.current = false
    stateMachineRef.current.resetToIdle()
    setVoiceState('IDLE')
    setMinimized(false)
    setActive(false)
  }

  const mascotState: AIMascotState =
    voiceState === 'SPEAKING'
      ? 'speaking'
      : voiceState === 'THINKING' || voiceState === 'EXECUTING'
        ? 'thinking'
        : voiceState === 'LISTENING' || voiceState === 'TRANSCRIBING'
          ? 'listening'
          : voiceState === 'ERROR' || voiceError
            ? 'error'
            : 'idle'

  const statusText = voiceError ? MIMI_VOICE_STATE_LABEL_VI.ERROR : MIMI_VOICE_STATE_LABEL_VI[voiceState]

  const statusClass =
    voiceError || voiceState === 'ERROR'
      ? 'is-error'
      : voiceState === 'SPEAKING'
        ? 'is-speaking'
        : voiceState === 'LISTENING' || voiceState === 'TRANSCRIBING'
          ? 'is-listening'
          : ''

  const dynamicProgress = computeDynamicProgressV19(
    form,
    checklistValid,
    v19UndoEngineRef.current.getSkippedOptionals(),
  )
  const progressPercent = dynamicProgress.percent

  return (
    <div className="mimi-dock-root" data-testid="mimi-floating-agent">
      {!active ? (
        <button
          type="button"
          className="mimi-launcher"
          onClick={activateMiMi}
          aria-label={lang === 'en' ? 'Open MiMi voice assistant' : 'Mở trợ lý giọng nói MiMi'}
          data-testid="mimi-launcher-btn"
        >
          <div className="mimi-avatar-wrap">
            <AIAnimatedMascot state="idle" size="avatar" rigMode="image" showHologram={false} />
          </div>
          <span className="mimi-launcher-label">
            <strong>{lang === 'en' ? 'MiMi assistant' : 'Trợ lý MiMi'}</strong>
            <span>· {lang === 'en' ? 'Fill by voice' : 'Nói để điền đơn'}</span>
          </span>
        </button>
      ) : (
        <section
          className="mimi-overlay-card"
          aria-label="Trợ lý giọng nói MiMi"
          data-testid="mimi-voice-overlay"
        >
          {/* Ultra-compact single-row Dynamic Island bar */}
          <div className="mimi-island-bar">
            <div className={`mimi-avatar-wrap ${statusClass}`}>
              <AIAnimatedMascot
                state={mascotState}
                size="avatar"
                rigMode="image"
                showHologram={false}
                speechAnalyser={speechAnalyser}
              />
            </div>

            <div
              className="mimi-island-center"
              onClick={() => setMinimized((v) => !v)}
              title="Bấm để xem chi tiết / thu gọn"
              aria-live="polite"
            >
              <div className="mimi-title-row">
                <strong>MiMi</strong>
                <span className={`mimi-status-pill ${statusClass}`}>{statusText}</span>
                <span className="mimi-step-hint">
                  B{step}/6 · {progressPercent}%
                </span>
              </div>
              <div className="mimi-island-preview">
                {subtitle}
              </div>
            </div>

            <div className="mimi-island-actions">
              <button
                type="button"
                className={`mimi-btn ${listening ? 'is-active-mic' : 'is-primary'}`}
                onClick={listening ? stopListening : startListening}
                aria-label={listening ? 'Tạm dừng micro' : 'Bật micro'}
                data-testid="mimi-mic-btn"
              >
                {listening ? <StopOutlined /> : <AudioOutlined />}
                <span>{listening ? 'Nghe' : 'Nói'}</span>
              </button>
              <button
                type="button"
                className="mimi-btn is-icon"
                onClick={() => {
                  const next = !muted
                  setMuted(next)
                  if (next) stopAudio()
                }}
                aria-label={muted ? 'Bật tiếng MiMi' : 'Tắt tiếng MiMi'}
                title={muted ? 'Bật tiếng' : 'Tắt tiếng'}
                data-testid="mimi-mute-btn"
              >
                {muted ? <AudioMutedOutlined /> : <SoundOutlined />}
              </button>
              <button
                type="button"
                className="mimi-btn is-icon"
                onClick={() => setShowHistory((v) => !v)}
                aria-label="Lịch sử hội thoại"
                title="Lịch sử & nhập nhanh"
                data-testid="mimi-history-btn"
              >
                <HistoryOutlined />
              </button>
              <button
                type="button"
                className="mimi-btn is-icon"
                onClick={() => {
                  stopAudio()
                  setHistory([])
                  setLiveTranscript('')
                  setTypedInput('')
                  setVoiceError('')
                  setSubtitle('Đã làm mới hội thoại. Bạn có thể nói hoặc nhập lệnh mới cho MiMi.')
                  mimiV16ContextRef.current = null
                  proactiveMemoryRef.current = createProactiveMemory(true)
                }}
                aria-label="Làm mới hội thoại"
                title="Xóa hội thoại & làm mới"
                data-testid="mimi-clear-btn"
              >
                <DeleteOutlined />
              </button>
              <button
                type="button"
                className="mimi-btn is-icon is-danger"
                onClick={stopConversation}
                aria-label="Đóng MiMi"
                title="Dừng & đóng trợ lý"
                data-testid="mimi-stop-btn"
              >
                <CloseOutlined />
              </button>
            </div>
          </div>

          {voiceError && (
            <div className="mimi-error-banner" role="alert" data-testid="mimi-voice-error">
              {voiceError}
            </div>
          )}

          {(minimized || showHistory) && (
            <div className="mimi-drawer">
              <div className="mimi-subtitle-box">
                {liveTranscript && <div className="mimi-subtitle-user">Bạn: “{liveTranscript}”</div>}
                <div>{subtitle}</div>
              </div>

              {showHistory && (
                <>
                  <div className="mimi-history-panel" data-testid="mimi-history-panel">
                    {history.length === 0 ? (
                      <div className="mimi-step-hint">Chưa có tin nhắn nào.</div>
                    ) : (
                      history.map((m) => (
                        <div
                          key={m.id}
                          className={`mimi-msg ${m.role === 'user' ? 'is-user' : 'is-assistant'}`}
                        >
                          {m.text}
                        </div>
                      ))
                    )}
                  </div>
                  <form
                    className="mimi-quick-input-row"
                    onSubmit={(e) => {
                      e.preventDefault()
                      const v = typedInput.trim()
                      if (!v) return
                      setTypedInput('')
                      void handleUtterance(v, `text-${Date.now()}-${++utteranceSeqRef.current}`)
                    }}
                  >
                    <input
                      className="mimi-quick-input"
                      value={typedInput}
                      onChange={(e) => setTypedInput(e.target.value)}
                      placeholder="Nhập nhanh lệnh cho MiMi..."
                      aria-label="Nhập lệnh cho MiMi"
                      data-testid="mimi-text-input"
                    />
                    <button type="submit" className="mimi-btn is-primary is-icon" aria-label="Gửi lệnh">
                      <SendOutlined />
                    </button>
                  </form>
                </>
              )}
            </div>
          )}
        </section>
      )}
      {import.meta.env.DEV && (
        <MiMiVoiceDiagnosticsPanel
          visible={showDiagnostics}
          onClose={() => setShowDiagnostics(false)}
          snapshot={diag}
        />
      )}
    </div>
  )
}
