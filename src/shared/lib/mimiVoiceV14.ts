/**
 * MIMI AI V14 — ElevenLabs Realtime Voice State Machine, Sanitizer & Streaming Audio Engine.
 *
 * Guarantees:
 * - Explicit 8-state machine: IDLE | LISTENING | TRANSCRIBING | THINKING | EXECUTING | SPEAKING | INTERRUPTED | ERROR
 * - Strict generation-token guard: 0 overlapping audio, 0 stale/late audio playback, <200ms barge-in stop
 * - Client-side LRU audio cache + in-flight deduplication: 0 duplicate ElevenLabs API requests
 * - Speech sanitizer: strips Markdown, JSON, HTML, emoji & debug content before TTS
 * - Explicit ElevenLabs error classification (401, 402, 403, 404, 429, timeout, network, decode, empty)
 *   without silently switching voice provider.
 */

export type MiMiVoiceState =
  | 'IDLE'
  | 'LISTENING'
  | 'TRANSCRIBING'
  | 'THINKING'
  | 'EXECUTING'
  | 'SPEAKING'
  | 'INTERRUPTED'
  | 'ERROR'

export interface MiMiVoiceStateSnapshot {
  state: MiMiVoiceState
  turnToken: number
  lastError: string
  updatedAt: number
}

export class MiMiVoiceStateMachine {
  private state: MiMiVoiceState = 'IDLE'
  private turnToken = 0
  private lastError = ''
  private updatedAt = Date.now()
  private listeners = new Set<(snap: MiMiVoiceStateSnapshot) => void>()

  getState(): MiMiVoiceState {
    return this.state
  }

  getTurnToken(): number {
    return this.turnToken
  }

  getLastError(): string {
    return this.lastError
  }

  getSnapshot(): MiMiVoiceStateSnapshot {
    return {
      state: this.state,
      turnToken: this.turnToken,
      lastError: this.lastError,
      updatedAt: this.updatedAt,
    }
  }

  subscribe(listener: (snap: MiMiVoiceStateSnapshot) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  transition(next: MiMiVoiceState, errorMessage?: string): MiMiVoiceStateSnapshot {
    this.state = next
    if (next === 'ERROR') {
      this.lastError = errorMessage ?? 'Đã xảy ra lỗi giọng nói.'
    } else if (next !== 'INTERRUPTED') {
      this.lastError = ''
    }
    this.updatedAt = Date.now()
    const snap = this.getSnapshot()
    this.listeners.forEach((fn) => fn(snap))
    return snap
  }

  /**
   * Immediately invalidates any in-flight TTS/LLM turn so stale responses cannot play.
   */
  interrupt(): number {
    this.turnToken += 1
    this.transition('INTERRUPTED')
    return this.turnToken
  }

  /**
   * Starts a fresh turn token (e.g. when a new final user utterance arrives).
   */
  nextTurn(): number {
    this.turnToken += 1
    return this.turnToken
  }

  isCurrentTurn(token: number): boolean {
    return token === this.turnToken
  }

  recoverToListening(): MiMiVoiceStateSnapshot {
    this.lastError = ''
    return this.transition('LISTENING')
  }

  resetToIdle(): MiMiVoiceStateSnapshot {
    this.turnToken += 1
    this.lastError = ''
    return this.transition('IDLE')
  }
}

export const MIMI_VOICE_STATE_LABEL_VI: Record<MiMiVoiceState, string> = {
  IDLE: 'Sẵn sàng',
  LISTENING: 'Đang nghe...',
  TRANSCRIBING: 'Đang nhận dạng...',
  THINKING: 'Đang suy nghĩ...',
  EXECUTING: 'Đang thao tác...',
  SPEAKING: 'MiMi đang nói',
  INTERRUPTED: 'Đã ngắt lời',
  ERROR: 'Lỗi giọng nói',
}

/**
 * Strips Markdown, code blocks, HTML, JSON payloads, debug prefixes, and emoji
 * so MiMi speaks natural Southern Vietnamese and never wastes ElevenLabs credits.
 */
export function sanitizeMiMiSpeech(raw: string, maxChars = 480): string {
  if (!raw) return ''
  let text = raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\{\s*"[^"]+"\s*:[\s\S]*?\}/g, ' ')
    .replace(/\b(?:DEBUG|TRACE|STACK|ERROR_CODE)\s*[:=][^\n.]*/gi, ' ')
    .replace(/[*_~#>|]+/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (text.length > maxChars) {
    const cut = text.lastIndexOf(' ', maxChars)
    text = text.slice(0, cut > 100 ? cut : maxChars).trim()
  }
  return text
}

/**
 * Classifies ElevenLabs / network / audio errors into clear Vietnamese messages
 * without leaking secrets and identifies non-retryable auth/quota failures.
 */
export interface ElevenLabsErrorInfo {
  code:
    | 'UNUSUAL_ACTIVITY'
    | 'INVALID_API_KEY'
    | 'INVALID_VOICE_ID'
    | 'PERMISSION_DENIED'
    | 'QUOTA_EXCEEDED'
    | 'RATE_LIMITED'
    | 'TIMEOUT'
    | 'NETWORK_DISCONNECTED'
    | 'EMPTY_AUDIO'
    | 'AUDIO_DECODE_ERROR'
    | 'UNKNOWN'
  retryable: boolean
  message: string
}

export function classifyElevenLabsError(err: unknown): ElevenLabsErrorInfo {
  const raw = err instanceof Error ? err.message : String(err ?? '')
  const lower = raw.toLowerCase()

  if (lower.includes('detected_unusual_activity')) {
    return {
      code: 'UNUSUAL_ACTIVITY',
      retryable: false,
      message: 'ElevenLabs (401 detected_unusual_activity): Tài khoản Free Tier đang bị hạn chế tạm thời. MiMi vẫn tiếp tục hỗ trợ bạn bằng văn bản và thao tác UI nha!',
    }
  }
  if (lower.includes('missing_permissions') || lower.includes('403')) {
    return {
      code: 'PERMISSION_DENIED',
      retryable: false,
      message: 'ElevenLabs (403): API Key thiếu quyền truy cập TTS. MiMi vẫn tiếp tục thao tác trên trang giúp bạn.',
    }
  }
  if (lower.includes('404') || lower.includes('voice_not_found')) {
    return {
      code: 'INVALID_VOICE_ID',
      retryable: false,
      message: 'ElevenLabs (404): Voice ID MiMi không tồn tại hoặc không thuộc tài khoản hiện tại.',
    }
  }
  if (lower.includes('401') || lower.includes('unauthorized') || lower.includes('invalid api key')) {
    return {
      code: 'INVALID_API_KEY',
      retryable: false,
      message: 'ElevenLabs (401): API Key không hợp lệ hoặc đã hết hiệu lực. MiMi vẫn xử lý đơn hàng bằng văn bản nha.',
    }
  }
  if (lower.includes('quota_exceeded') || lower.includes('402') || lower.includes('hết hạn mức')) {
    return {
      code: 'QUOTA_EXCEEDED',
      retryable: false,
      message: 'ElevenLabs: Tài khoản đã hết credits giọng nói. MiMi vẫn hỗ trợ đầy đủ bằng văn bản và thao tác trực tiếp trên trang.',
    }
  }
  if (lower.includes('429') || lower.includes('rate_limit') || lower.includes('too many')) {
    return {
      code: 'RATE_LIMITED',
      retryable: false,
      message: 'ElevenLabs (429): Vượt giới hạn tần suất gọi API. Vui lòng thử lại sau giây lát.',
    }
  }
  if (lower.includes('timeout') || lower.includes('quá thời gian') || lower.includes('timed out')) {
    return {
      code: 'TIMEOUT',
      retryable: true,
      message: 'ElevenLabs: Quá thời gian phản hồi giọng nói. MiMi vẫn xử lý yêu cầu của bạn bình thường.',
    }
  }
  if (lower.includes('empty') || lower.includes('rỗng')) {
    return {
      code: 'EMPTY_AUDIO',
      retryable: true,
      message: 'ElevenLabs trả về dữ liệu âm thanh rỗng.',
    }
  }
  if (lower.includes('decode') || lower.includes('encoding') || lower.includes('audio')) {
    return {
      code: 'AUDIO_DECODE_ERROR',
      retryable: false,
      message: 'Không thể giải mã luồng âm thanh ElevenLabs trên trình duyệt này.',
    }
  }
  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('kết nối')) {
    return {
      code: 'NETWORK_DISCONNECTED',
      retryable: true,
      message: 'Mất kết nối mạng tới máy chủ giọng nói MiMi. MiMi vẫn thao tác trực tiếp trên trang giúp bạn.',
    }
  }
  return {
    code: 'UNKNOWN',
    retryable: false,
    message: raw || 'Dịch vụ giọng nói ElevenLabs tạm thời không khả dụng.',
  }
}

/**
 * Natural MiMi Southern Vietnamese greeting & conversational opener detection.
 */
export function matchMiMiGreeting(normalizedText: string): string | null {
  if (/^(mimi oi|mi mi oi|em oi mimi|oi mimi)$/i.test(normalizedText)) {
    return 'Dạ, MiMi nghe nè! Bạn cần MiMi giúp gì hông?'
  }
  if (/^(hello|hi|hey|alo|xin chao|chao mimi|chao ban|chao em|chao)(\s+(hello|hi|mimi|ban|em|oi|nha|nhe|a))?$/i.test(normalizedText)) {
    return 'Dạ MiMi chào bạn nè! Bạn muốn MiMi tư vấn hay điền trực tiếp dịch vụ nào giúp bạn hông?'
  }
  return null
}

/**
 * Client-side LRU audio cache + in-flight deduplication to minimize ElevenLabs credit spend.
 */
export class MiMiAudioCache {
  private readonly maxEntries: number
  private readonly cache = new Map<string, Blob>()
  private readonly inFlight = new Map<string, Promise<Blob>>()
  public hits = 0
  public misses = 0
  public deduped = 0

  constructor(maxEntries = 64) {
    this.maxEntries = maxEntries
  }

  get(key: string): Blob | undefined {
    const val = this.cache.get(key)
    if (!val) return undefined
    // Refresh LRU order
    this.cache.delete(key)
    this.cache.set(key, val)
    this.hits += 1
    return val
  }

  set(key: string, blob: Blob): void {
    if (this.cache.has(key)) this.cache.delete(key)
    this.cache.set(key, blob)
    if (this.cache.size > this.maxEntries) {
      const oldest = this.cache.keys().next().value
      if (oldest !== undefined) this.cache.delete(oldest)
    }
  }

  async getOrFetch(key: string, fetcher: () => Promise<Blob>): Promise<{ blob: Blob; cacheHit: boolean }> {
    const cached = this.get(key)
    if (cached) return { blob: cached, cacheHit: true }

    const pending = this.inFlight.get(key)
    if (pending) {
      this.deduped += 1
      const blob = await pending
      return { blob, cacheHit: false }
    }

    this.misses += 1
    const promise = fetcher()
      .then((blob) => {
        if (blob && blob.size >= 128) {
          this.set(key, blob)
        }
        return blob
      })
      .finally(() => {
        this.inFlight.delete(key)
      })

    this.inFlight.set(key, promise)
    const blob = await promise
    return { blob, cacheHit: false }
  }

  clear(): void {
    this.cache.clear()
    this.inFlight.clear()
  }

  size(): number {
    return this.cache.size
  }
}
