/**
 * Realtime Voice Engine — Browser VAD + Full Conversation Lifecycle + Barge-in +
 * WebSocket Streaming (with REST fallback) + Sentence-Level Streaming TTS Queue.
 *
 * Lifecycle:
 *   IDLE -> LISTENING -> SPEECH_DETECTED -> TRANSCRIBING -> THINKING -> EXECUTING -> SPEAKING -> LISTENING
 */

export type VoiceLifecycleState =
  | 'IDLE'
  | 'LISTENING'
  | 'SPEECH_DETECTED'
  | 'TRANSCRIBING'
  | 'THINKING'
  | 'EXECUTING'
  | 'SPEAKING'

export interface BrowserVadOptions {
  /** Minimum speech duration (ms) before confirming SPEECH_DETECTED (target <100ms). */
  speechStartMs?: number
  /** Adaptive silence hangover (ms) after speech before triggering endpointing. */
  silenceEndpointMs?: number
  /** Maximum single utterance duration (ms) before forced endpoint. */
  maxUtteranceMs?: number
  /** RMS threshold multiplier above adaptive ambient noise floor. */
  noiseFloorMultiplier?: number
  /** Minimum absolute RMS energy to consider speech. */
  minRmsThreshold?: number
  onStateChange?: (state: VoiceLifecycleState) => void
  onSpeechStart?: () => void
  onSpeechEnd?: (durationMs: number) => void
  onAudioLevel?: (rms: number) => void
  onError?: (code: 'PERMISSION_DENIED' | 'UNSUPPORTED' | 'STREAM_ERROR', message: string) => void
}

/**
 * Adaptive Web Audio API Browser VAD with Echo Cancellation & Noise Suppression.
 * Supports sub-100ms speech start detection for immediate barge-in and automatic endpointing.
 */
export class AdaptiveBrowserVad {
  private readonly opts: Required<
    Pick<
      BrowserVadOptions,
      'speechStartMs' | 'silenceEndpointMs' | 'maxUtteranceMs' | 'noiseFloorMultiplier' | 'minRmsThreshold'
    >
  > &
    BrowserVadOptions
  private stream: MediaStream | null = null
  private audioCtx: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private rafId: number | null = null
  private running = false
  private muted = false
  private speaking = false
  private noiseFloor = 0.012
  private speechCandidateAt = 0
  private speechStartedAt = 0
  private lastVoiceAt = 0
  private state: VoiceLifecycleState = 'IDLE'

  constructor(options: BrowserVadOptions = {}) {
    this.opts = {
      speechStartMs: options.speechStartMs ?? 65,
      silenceEndpointMs: options.silenceEndpointMs ?? 780,
      maxUtteranceMs: options.maxUtteranceMs ?? 30_000,
      noiseFloorMultiplier: options.noiseFloorMultiplier ?? 2.6,
      minRmsThreshold: options.minRmsThreshold ?? 0.022,
      ...options,
    }
  }

  getState(): VoiceLifecycleState {
    return this.state
  }

  isMuted(): boolean {
    return this.muted
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    if (this.stream) {
      for (const track of this.stream.getAudioTracks()) {
        track.enabled = !muted
      }
    }
    if (muted && this.speaking) {
      this.speaking = false
      this.setState('LISTENING')
    }
  }

  setState(next: VoiceLifecycleState): void {
    if (this.state === next) return
    this.state = next
    this.opts.onStateChange?.(next)
  }

  async start(): Promise<boolean> {
    if (this.running) return true
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.opts.onError?.('UNSUPPORTED', 'Trình duyệt không hỗ trợ thu âm micro.')
      return false
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      })
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.audioCtx = new Ctx()
      const src = this.audioCtx.createMediaStreamSource(this.stream)
      this.analyser = this.audioCtx.createAnalyser()
      this.analyser.fftSize = 512
      this.analyser.smoothingTimeConstant = 0.25
      src.connect(this.analyser)
      this.running = true
      this.speaking = false
      this.speechCandidateAt = 0
      this.noiseFloor = 0.012
      this.setState('LISTENING')
      this.loop()
      return true
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể mở micro.'
      this.opts.onError?.('PERMISSION_DENIED', msg)
      this.stop()
      return false
    }
  }

  stop(): void {
    this.running = false
    this.speaking = false
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        try {
          track.stop()
        } catch {
          // ignore
        }
      }
      this.stream = null
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {})
      this.audioCtx = null
    }
    this.analyser = null
    this.setState('IDLE')
  }

  private loop = (): void => {
    if (!this.running || !this.analyser) return
    const buf = new Float32Array(this.analyser.fftSize)
    this.analyser.getFloatTimeDomainData(buf)
    let sumSq = 0
    for (let i = 0; i < buf.length; i++) {
      sumSq += buf[i] * buf[i]
    }
    const rms = Math.sqrt(sumSq / buf.length)
    this.opts.onAudioLevel?.(rms)

    const now = performance.now()
    if (!this.muted) {
      const threshold = Math.max(this.opts.minRmsThreshold, this.noiseFloor * this.opts.noiseFloorMultiplier)
      if (rms >= threshold) {
        this.lastVoiceAt = now
        if (!this.speaking) {
          if (this.speechCandidateAt === 0) this.speechCandidateAt = now
          if (now - this.speechCandidateAt >= this.opts.speechStartMs) {
            this.speaking = true
            this.speechStartedAt = now
            this.setState('SPEECH_DETECTED')
            this.opts.onSpeechStart?.()
          }
        } else if (now - this.speechStartedAt >= this.opts.maxUtteranceMs) {
          this.speaking = false
          this.speechCandidateAt = 0
          this.setState('TRANSCRIBING')
          this.opts.onSpeechEnd?.(now - this.speechStartedAt)
        }
      } else {
        this.speechCandidateAt = 0
        // Slowly adapt ambient noise floor when not speaking
        if (!this.speaking) {
          this.noiseFloor = this.noiseFloor * 0.96 + rms * 0.04
        } else if (now - this.lastVoiceAt >= this.opts.silenceEndpointMs) {
          this.speaking = false
          const dur = now - this.speechStartedAt
          this.setState('TRANSCRIBING')
          this.opts.onSpeechEnd?.(dur)
        }
      }
    }

    this.rafId = requestAnimationFrame(this.loop)
  }
}

/**
 * Split Vietnamese response text into natural short sentences for sentence-level streaming TTS.
 * Starts speaking on the very first meaningful sentence without waiting for the full paragraph.
 */
export function splitVietnameseSentences(text: string, maxChunkChars = 135): string[] {
  const cleaned = (text || '').replace(/\s+/g, ' ').trim()
  if (!cleaned) return []
  const rawParts = cleaned
    .split(/(?<=[.!?;:])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)

  const chunks: string[] = []
  for (const part of rawParts) {
    if (part.length <= maxChunkChars) {
      chunks.push(part)
      continue
    }
    const subParts = part.split(/,\s+/).map((s) => s.trim()).filter(Boolean)
    let acc = ''
    for (const sub of subParts) {
      const next = acc ? `${acc}, ${sub}` : sub
      if (next.length > maxChunkChars && acc) {
        chunks.push(acc)
        acc = sub
      } else {
        acc = next
      }
    }
    if (acc) chunks.push(acc)
  }
  return chunks
}

export interface SentenceTtsQueueHandlers {
  speakSentence: (sentence: string, signal: AbortSignal) => Promise<void>
  onStart?: () => void
  onEnd?: () => void
  onSpokenText?: (sentence: string) => void
}

/**
 * Sentence-level streaming TTS queue with instant barge-in cancellation (<50ms)
 * and duplicate/overlap prevention.
 */
export class SentenceStreamingTtsQueue {
  private readonly handlers: SentenceTtsQueueHandlers
  private queue: string[] = []
  private playing = false
  private generation = 0
  private abortController: AbortController | null = null

  constructor(handlers: SentenceTtsQueueHandlers) {
    this.handlers = handlers
  }

  isPlaying(): boolean {
    return this.playing
  }

  /** Immediately cancel active playback and flush queued sentences (barge-in). */
  cancel(): void {
    this.generation++
    this.queue = []
    if (this.abortController) {
      this.abortController.abort()
      this.abortController = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel()
      } catch {
        // ignore
      }
    }
    if (this.playing) {
      this.playing = false
      this.handlers.onEnd?.()
    }
  }

  enqueueText(fullText: string): void {
    const sentences = splitVietnameseSentences(fullText)
    if (sentences.length === 0) return
    for (const s of sentences) {
      if (this.queue[this.queue.length - 1] !== s) {
        this.queue.push(s)
      }
    }
    if (!this.playing) {
      void this.drain()
    }
  }

  private async drain(): Promise<void> {
    const myGen = this.generation
    this.playing = true
    this.handlers.onStart?.()
    try {
      while (this.queue.length > 0 && myGen === this.generation) {
        const sentence = this.queue.shift()!
        const ac = new AbortController()
        this.abortController = ac
        this.handlers.onSpokenText?.(sentence)
        try {
          await this.handlers.speakSentence(sentence, ac.signal)
        } catch {
          if (ac.signal.aborted || myGen !== this.generation) break
        }
      }
    } finally {
      if (myGen === this.generation) {
        this.abortController = null
        this.playing = false
        this.handlers.onEnd?.()
      }
    }
  }
}

/**
 * WebSocket streaming voice client with automatic reconnect & clean REST fallback flag.
 */
export class RealtimeVoiceWebSocketClient {
  private ws: WebSocket | null = null
  private url: string
  private reconnectAttempts = 0
  private closedByUser = false
  private readonly onPartial?: (text: string) => void
  private readonly onFinal?: (utteranceId: string, text: string) => void
  private readonly onFallbackToRest?: () => void

  constructor(params: {
    url: string
    onPartial?: (text: string) => void
    onFinal?: (utteranceId: string, text: string) => void
    onFallbackToRest?: () => void
  }) {
    this.url = params.url
    this.onPartial = params.onPartial
    this.onFinal = params.onFinal
    this.onFallbackToRest = params.onFallbackToRest
  }

  isOpen(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN
  }

  connect(contextHint?: Record<string, unknown>): void {
    if (typeof WebSocket === 'undefined' || !this.url) {
      this.onFallbackToRest?.()
      return
    }
    this.closedByUser = false
    try {
      const ws = new WebSocket(this.url)
      this.ws = ws
      ws.onopen = () => {
        this.reconnectAttempts = 0
        if (contextHint) {
          ws.send(JSON.stringify({ type: 'config', contextHint }))
        }
      }
      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(String(ev.data)) as { type?: string; text?: string; utteranceId?: string }
          if (data.type === 'partial_transcript' && data.text) {
            this.onPartial?.(data.text)
          } else if (data.type === 'final_transcript') {
            this.onFinal?.(data.utteranceId ?? '', data.text ?? '')
          }
        } catch {
          // ignore malformed event
        }
      }
      ws.onerror = () => {
        if (this.reconnectAttempts >= 2) {
          this.onFallbackToRest?.()
        }
      }
      ws.onclose = () => {
        this.ws = null
        if (!this.closedByUser && this.reconnectAttempts < 2) {
          this.reconnectAttempts++
          window.setTimeout(() => this.connect(contextHint), 800 * this.reconnectAttempts)
        } else if (!this.closedByUser) {
          this.onFallbackToRest?.()
        }
      }
    } catch {
      this.onFallbackToRest?.()
    }
  }

  sendPcmChunk(chunk: ArrayBuffer): void {
    if (this.isOpen()) {
      this.ws!.send(chunk)
    }
  }

  sendEndOfSpeech(utteranceId: string): void {
    if (this.isOpen()) {
      this.ws!.send(JSON.stringify({ type: 'end_of_speech', utteranceId }))
    }
  }

  sendCancel(): void {
    if (this.isOpen()) {
      this.ws!.send(JSON.stringify({ type: 'cancel' }))
    }
  }

  disconnect(): void {
    this.closedByUser = true
    if (this.ws) {
      try {
        this.ws.close()
      } catch {
        // ignore
      }
      this.ws = null
    }
  }
}
