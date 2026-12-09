/**
 * MiMi AI Phase 3 — Continuous AudioWorklet PCM + WebSocket Streaming STT Client
 *
 * Explicit State Machine:
 *   IDLE -> LISTENING -> SPEECH_DETECTED -> TRANSCRIBING -> THINKING -> SPEAKING -> LISTENING
 *   + INTERRUPTED, RECOVERING, ERROR
 *
 * Features:
 * - Continuous microphone capture with echoCancellation + noiseSuppression + autoGainControl
 * - Binary PCM16 transport (20ms frames, zero Base64 / WebM decode overhead)
 * - Real-time partial transcripts + immediate VAD-triggered finalization
 * - True audio-driven barge-in while SPEAKING (speech onset -> VAD -> cancel signal -> stop audio)
 * - Automatic WebSocket reconnect with exponential backoff & duplicate transcript prevention
 */

export type StreamingVoiceState =
  | 'IDLE'
  | 'LISTENING'
  | 'SPEECH_DETECTED'
  | 'TRANSCRIBING'
  | 'THINKING'
  | 'SPEAKING'
  | 'INTERRUPTED'
  | 'RECOVERING'
  | 'ERROR'

export interface StreamingTranscriptEvent {
  text: string
  isFinal: boolean
  utteranceId: string
  stablePartial?: boolean
  partialLatencyMs?: number
  finalLatencyMs?: number
  vadEndMs?: number
}

export interface StreamingVoiceCallbacks {
  onStateChange: (state: StreamingVoiceState) => void
  onPartialTranscript: (ev: StreamingTranscriptEvent) => void
  onFinalTranscript: (ev: StreamingTranscriptEvent) => void
  onBargeInDetected: (onsetTsMs: number) => void
  onRmsLevel?: (rms: number) => void
  onReady?: (meta: { model: string; device: string; vadEngine: string }) => void
  onError?: (err: string) => void
}

export class MimiStreamingVoiceClient {
  private ws: WebSocket | null = null
  private audioCtx: AudioContext | null = null
  private stream: MediaStream | null = null
  private workletNode: AudioWorkletNode | null = null
  private state: StreamingVoiceState = 'IDLE'
  private ttsPlaying = false
  private closedByUser = false
  private reconnectAttempt = 0
  private lastDeliveredUtteranceId = ''
  private speechFramesDuringTts = 0
  // Loud and long enough to be the customer, not MiMi's voice leaking from the speakers.
  private readonly bargeInRmsThreshold = 0.06
  private readonly bargeInFrames = 8

  private readonly wsUrl: string
  private readonly callbacks: StreamingVoiceCallbacks

  constructor(wsUrl: string, callbacks: StreamingVoiceCallbacks) {
    this.wsUrl = wsUrl
    this.callbacks = callbacks
  }

  getState(): StreamingVoiceState {
    return this.state
  }

  private setState(next: StreamingVoiceState): void {
    if (this.state !== next) {
      this.state = next
      this.callbacks.onStateChange(next)
    }
  }

  setTtsPlaying(playing: boolean): void {
    this.ttsPlaying = playing
    this.speechFramesDuringTts = 0
    if (playing) {
      this.setState('SPEAKING')
    } else if (this.state === 'SPEAKING') {
      this.setState('LISTENING')
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'tts_state', playing }))
    }
  }

  updateContextHint(hint: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'context', hint }))
    }
  }

  async start(): Promise<void> {
    this.closedByUser = false
    await this.connectWebSocket()
    await this.startAudioCapture()
    this.setState('LISTENING')
  }

  private connectWebSocket(): Promise<void> {
    return new Promise((resolve, reject) => {
      let settled = false
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true
          try { ws.close() } catch { /* ignore */ }
          reject(new Error('Streaming STT WebSocket connect timeout'))
        }
      }, 2500)
      const ws = new WebSocket(this.wsUrl)
      ws.binaryType = 'arraybuffer'
      this.ws = ws
      ws.onopen = () => {
        this.reconnectAttempt = 0
        if (!settled) {
          settled = true
          window.clearTimeout(timer)
          resolve()
        }
      }
      ws.onmessage = (evt) => {
        if (typeof evt.data !== 'string') return
        try {
          const msg = JSON.parse(evt.data) as Record<string, unknown>
          if (msg.type === 'ready') {
            this.callbacks.onReady?.({
              model: String(msg.model ?? 'PhoWhisper-small'),
              device: String(msg.device ?? 'cuda'),
              vadEngine: String(msg.vad_engine ?? 'silero_vad_v6_onnx'),
            })
          } else if (msg.type === 'vad_start') {
            this.setState('SPEECH_DETECTED')
          } else if (msg.type === 'barge_in') {
            this.setState('INTERRUPTED')
            this.callbacks.onBargeInDetected(performance.now())
          } else if (msg.type === 'partial' && typeof msg.text === 'string') {
            this.setState('TRANSCRIBING')
            this.callbacks.onPartialTranscript({
              text: msg.text,
              isFinal: false,
              utteranceId: String(msg.utteranceId ?? ''),
              stablePartial: Boolean(msg.stablePartial),
              partialLatencyMs: typeof msg.latencyMs === 'number' ? msg.latencyMs : undefined,
            })
          } else if (msg.type === 'final' && typeof msg.text === 'string') {
            const uid = String(msg.utteranceId ?? '')
            if (uid && uid === this.lastDeliveredUtteranceId) return // dedup
            this.lastDeliveredUtteranceId = uid
            this.setState('THINKING')
            this.callbacks.onFinalTranscript({
              text: msg.text,
              isFinal: true,
              utteranceId: uid,
              finalLatencyMs: typeof msg.latencyMs === 'number' ? msg.latencyMs : undefined,
              vadEndMs: typeof msg.vadEndMs === 'number' ? msg.vadEndMs : undefined,
            })
          }
        } catch {
          // ignore malformed event
        }
      }
      ws.onerror = () => {
        if (this.state === 'IDLE') reject(new Error('Streaming STT WebSocket connection failed'))
      }
      ws.onclose = () => {
        if (!this.closedByUser) {
          this.setState('RECOVERING')
          const delay = Math.min(4000, 300 * 2 ** this.reconnectAttempt++)
          window.setTimeout(() => {
            if (!this.closedByUser) void this.connectWebSocket().then(() => this.setState('LISTENING')).catch(() => this.setState('ERROR'))
          }, delay)
        }
      }
    })
  }

  private async startAudioCapture(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    })
    // Use native hardware sampleRate (48kHz/44.1kHz on Windows Realtek/USB mics) so Chrome never outputs silent frames;
    // mimi-pcm-worklet.js resamples cleanly to 16kHz mono PCM16.
    this.audioCtx = new AudioContext()
    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume()
    }
    await this.audioCtx.audioWorklet.addModule('/mimi-pcm-worklet.js')
    const source = this.audioCtx.createMediaStreamSource(this.stream)
    this.workletNode = new AudioWorkletNode(this.audioCtx, 'mimi-pcm-worklet')
    this.workletNode.port.onmessage = (evt: MessageEvent<{ pcm16: ArrayBuffer; rms: number }>) => {
      const { pcm16, rms } = evt.data
      this.callbacks.onRmsLevel?.(rms)
      // Local barge-in: 8 consecutive loud 20 ms frames (160 ms).
      if (this.ttsPlaying) {
        if (rms >= this.bargeInRmsThreshold) {
          this.speechFramesDuringTts += 1
          if (this.speechFramesDuringTts >= this.bargeInFrames) {
            this.speechFramesDuringTts = 0
            this.ttsPlaying = false
            this.setState('INTERRUPTED')
            this.callbacks.onBargeInDetected(performance.now())
          }
        } else {
          this.speechFramesDuringTts = 0
        }
      }
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(pcm16)
      }
    }
    // Keep the AudioWorklet graph actively pulled by Chrome via a zero-gain silent sink (prevents Chrome from pausing process() without causing speaker echo)
    const silentGain = this.audioCtx.createGain()
    silentGain.gain.value = 0
    source.connect(this.workletNode)
    this.workletNode.connect(silentGain)
    silentGain.connect(this.audioCtx.destination)
  }

  async stop(): Promise<void> {
    this.closedByUser = true
    this.ttsPlaying = false
    try { this.workletNode?.disconnect() } catch { /* ignore */ }
    this.stream?.getTracks().forEach((t) => t.stop())
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      try { await this.audioCtx.close() } catch { /* ignore */ }
    }
    try { this.ws?.close() } catch { /* ignore */ }
    this.workletNode = null
    this.stream = null
    this.audioCtx = null
    this.ws = null
    this.setState('IDLE')
  }
}
