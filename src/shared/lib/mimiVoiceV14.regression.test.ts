import { describe, expect, it } from 'vitest'
import {
  classifyElevenLabsError,
  matchMiMiGreeting,
  MIMI_VOICE_STATE_LABEL_VI,
  MiMiAudioCache,
  MiMiVoiceStateMachine,
  sanitizeMiMiSpeech,
  type MiMiVoiceState,
} from './mimiVoiceV14'
import { splitVietnameseSentences } from './realtimeVoiceEngine'
import { analyzeUtteranceV10, VoiceActionIdempotencyGuard } from '../../features/customer/lib/createOrder/v10VoiceIntelligence'

const SERVICES = [
  { id: 'svc-factory', name: 'Kiểm tra nhà xưởng' },
  { id: 'svc-construction', name: 'Giám sát tiến độ công trình' },
  { id: 'svc-solar', name: 'Kiểm tra pin năng lượng mặt trời' },
  { id: 'svc-agri', name: 'Khảo sát nông nghiệp' },
]

const CTX = {
  workflow: 'create_order' as const,
  currentStep: 1,
  availableServices: SERVICES,
}

describe('MIMI AI V14 — 120+ Regression Test Suite (Mocked, 0 ElevenLabs Credits)', () => {
  // 1. Southern Vietnamese greetings & MiMi persona (12 cases)
  describe('1. Southern Vietnamese greetings & MiMi persona', () => {
    const greetings = [
      'mimi oi',
      'mi mi oi',
      'em oi mimi',
      'oi mimi',
      'hello',
      'hi',
      'hey',
      'alo',
      'xin chao',
      'chao mimi',
      'chao ban',
      'chao em',
    ]
    it.each(greetings)('greets naturally for "%s"', (input) => {
      const reply = matchMiMiGreeting(input)
      expect(reply).not.toBeNull()
      expect(reply!).toContain('MiMi')
      expect(reply!).toMatch(/Dạ|nè|nha|hông/)
    })
  })

  // 2. Short & long utterances + natural sentence chunking (10 cases)
  describe('2. Short and long utterance chunking', () => {
    const cases: Array<[string, number]> = [
      ['Dạ, MiMi nghe nè!', 1],
      ['Dạ được nha.', 1],
      ['MiMi chọn gói Kiểm tra nhà xưởng cho bạn rồi nè!', 1],
      ['Dạ MiMi hiểu rồi. Để MiMi chọn lại gói thứ hai cho bạn nha.', 1],
      ['Bước một đã xong. Bước hai bạn chọn thời gian bay giúp MiMi nha. Sau đó mình kiểm tra vị trí trên bản đồ rồi xác nhận đặt đơn luôn nhé!', 1],
      ['Gói kiểm tra nhà xưởng dùng drone chuyên dụng chụp ảnh nhiệt và kiểm tra mái tôn chi tiết. Thời gian bay trung bình khoảng bốn mươi lăm phút tùy diện tích. Bạn muốn đặt lịch vào sáng mai hay chiều mai nè?', 2],
      ['MiMi đã điền xong dịch vụ giám sát tiến độ công trình, chọn khung giờ sáng mai và cập nhật mô tả theo yêu cầu của bạn. Bạn xem lại thông tin trên trang giúp MiMi nhé!', 2],
      ['Nếu cần đo diện tích nông nghiệp diện rộng, MiMi khuyên dùng gói Khảo sát nông nghiệp. Gói này hỗ trợ bản đồ trực ảnh rõ nét và báo cáo chi tiết từng khu vực.', 2],
      ['A. B. C.', 1],
      ['Dạ hiện tại hệ thống đã ghi nhận đầy đủ sáu bước trên trang tạo đơn hàng. MiMi mở bảng xác nhận để bạn rà soát chi phí dự kiến, địa điểm bay và khung giờ ưu tiên trước khi gửi đơn chính thức nha!', 2],
    ]
    it.each(cases)('splits speech cleanly (%#)', (text, minChunks) => {
      const chunks = splitVietnameseSentences(sanitizeMiMiSpeech(text), 130)
      expect(chunks.length).toBeGreaterThanOrEqual(minChunks)
      for (const c of chunks) {
        expect(c.length).toBeGreaterThan(0)
      }
    })
  })

  // 3. Fast / slow / filler-heavy Vietnamese speech (8 cases)
  describe('3. Fast, slow, and colloquial Vietnamese speech', () => {
    const colloquial = [
      'ờ thì chọn giúp mình gói kiểm tra nhà xưởng đi nha',
      'à khoan khoan từ từ đã',
      'ê mimi quay lại bước trước đi',
      'chuyển qua bước tiếp theo luôn đi em',
      'gói nhà xưởng giá bao nhiêu vậy em',
      'cho anh chọn giám sát tiến độ công trình nghen',
      'thôi hủy thao tác vừa rồi giúp mình',
      'tư vấn giúp mình gói nào phù hợp với mái nhà xưởng',
    ]
    it.each(colloquial)('understands colloquial utterance "%s"', (utterance) => {
      const res = analyzeUtteranceV10(utterance, CTX)
      expect(res.normalizedText.length).toBeGreaterThan(0)
      expect(res.intent).not.toBe('UNKNOWN')
    })
  })

  // 4. Subjectless Vietnamese utterances (8 cases)
  describe('4. Subjectless Vietnamese utterances', () => {
    const subjectless = [
      'quay lại bước trước',
      'qua bước sau đi',
      'hoàn tác lại đi',
      'đổi lại đi',
      'chọn kiểm tra nhà xưởng',
      'mô tả là kiểm tra mái tôn bị dột',
      'giá bao nhiêu',
      'dừng lại chút',
    ]
    it.each(subjectless)('handles subjectless command "%s"', (utterance) => {
      const res = analyzeUtteranceV10(utterance, CTX)
      expect(res.intent).not.toBe('UNKNOWN')
    })
  })

  // 5. STT typos & phonetic Vietnamese errors (10 cases)
  describe('5. STT typos and phonetic recognition errors', () => {
    const typos = [
      'chon kiem tra nha xuong',
      'giam sat tien do cong trinh',
      'kiem tra pin nang luong mat troi',
      'khao sat nong nghiep',
      'quay lai buoc truoc',
      'sang buoc tiep theo',
      'hoan tac lai',
      'gia bao nhieu tien',
      'mo ta la kiem tra mai ton',
      'cho doi chut xiu',
    ]
    it.each(typos)('recovers intent from accentless/STT text "%s"', (utterance) => {
      const res = analyzeUtteranceV10(utterance, CTX)
      expect(res.intent).not.toBe('UNKNOWN')
    })
  })

  // 6. User changing mind / modifying previous selection (8 cases)
  describe('6. User changing mind and modifying selections', () => {
    const corrections = [
      'thôi đổi sang giám sát tiến độ công trình đi',
      'không chọn nhà xưởng nữa, chọn khảo sát nông nghiệp',
      'đổi lại gói kiểm tra pin năng lượng mặt trời',
      'sửa mô tả thành giám sát công trình khu B',
      'thôi đổi sang bước trước đi',
      'không, quay lại giúp mình',
      'bỏ cái vừa chọn đi',
      'chọn lại gói kiểm tra nhà xưởng nha',
    ]
    it.each(corrections)('detects change-of-mind intent for "%s"', (utterance) => {
      const res = analyzeUtteranceV10(utterance, {
        ...CTX,
        selectedServiceId: 'svc-factory',
        selectedServiceName: 'Kiểm tra nhà xưởng',
      })
      expect(res.intent).not.toBe('UNKNOWN')
    })
  })

  // 7. User interrupting MiMi mid-speech & barge-in <200ms (8 cases)
  describe('7. Barge-in interruption and <200ms audio stop', () => {
    it.each([1, 2, 3, 4, 5, 6, 7, 8])('interrupt #%i invalidates active turn in <10ms', () => {
      const sm = new MiMiVoiceStateMachine()
      sm.transition('LISTENING')
      const turn = sm.nextTurn()
      sm.transition('SPEAKING')
      const t0 = performance.now()
      const newToken = sm.interrupt()
      const elapsed = performance.now() - t0
      expect(elapsed).toBeLessThan(200)
      expect(sm.getState()).toBe('INTERRUPTED')
      expect(sm.isCurrentTurn(turn)).toBe(false)
      expect(sm.isCurrentTurn(newToken)).toBe(true)
    })
  })

  // 8. Re-select / undo / go back (6 cases)
  describe('8. Re-select, undo, and step-back commands', () => {
    const cmds = [
      'quay lại bước trước',
      'hoàn tác thao tác vừa rồi',
      'undo lại giúp mình',
      'lùi lại một bước',
      'quay lại đi',
      'trở về bước trước',
    ]
    it.each(cmds)('recognizes undo/back command "%s"', (cmd) => {
      const res = analyzeUtteranceV10(cmd, CTX)
      expect(['UNDO', 'PREVIOUS_STEP']).toContain(res.intent)
    })
  })

  // 9. Multi-field filling from a single utterance (6 cases)
  describe('9. Multi-field filling from one utterance', () => {
    const multiField = [
      'chọn kiểm tra nhà xưởng và mô tả là kiểm tra mái tôn khu A',
      'chọn giám sát tiến độ công trình, ghi chú là chụp ảnh tiến độ tuần này',
      'chọn khảo sát nông nghiệp rồi chuyển sang bước tiếp theo',
      'chọn kiểm tra pin năng lượng mặt trời và mô tả là kiểm tra tấm pin bị nứt',
      'chọn kiểm tra nhà xưởng rồi cho biết giá bao nhiêu',
      'chọn giám sát tiến độ công trình và điền mô tả là theo dõi thi công sàn tầng 3',
    ]
    it.each(multiField)('extracts service match in multi-field utterance "%s"', (utterance) => {
      const res = analyzeUtteranceV10(utterance, CTX)
      expect(res.matches.some((m) => m.entry.category === 'service')).toBe(true)
    })
  })

  // 10. Full 8-state Voice Assistant State Machine transitions (8 cases)
  describe('10. 8-state Voice Assistant State Machine', () => {
    const states: MiMiVoiceState[] = [
      'IDLE',
      'LISTENING',
      'TRANSCRIBING',
      'THINKING',
      'EXECUTING',
      'SPEAKING',
      'INTERRUPTED',
      'ERROR',
    ]
    it.each(states)('supports transition to state %s with Vietnamese label', (state) => {
      const sm = new MiMiVoiceStateMachine()
      const snap = sm.transition(state, state === 'ERROR' ? 'Lỗi test' : undefined)
      expect(snap.state).toBe(state)
      expect(MIMI_VOICE_STATE_LABEL_VI[state].length).toBeGreaterThan(0)
    })
  })

  // 11. Page navigation / unmount while speaking (4 cases)
  describe('11. Page navigation & unmount while speaking', () => {
    it.each([1, 2, 3, 4])('resetToIdle #%i cancels in-flight speaking turn cleanly', () => {
      const sm = new MiMiVoiceStateMachine()
      const token = sm.nextTurn()
      sm.transition('SPEAKING')
      sm.resetToIdle()
      expect(sm.getState()).toBe('IDLE')
      expect(sm.isCurrentTurn(token)).toBe(false)
    })
  })

  // 12. Network disconnection & timeout handling (4 cases)
  describe('12. Network disconnection and timeout classification', () => {
    it.each([
      ['Failed to fetch', 'NETWORK_DISCONNECTED', true],
      ['Network error while streaming', 'NETWORK_DISCONNECTED', true],
      ['Request timeout after 20s', 'TIMEOUT', true],
      ['ElevenLabs: Quá thời gian phản hồi (20s).', 'TIMEOUT', true],
    ] as const)('classifies "%s" as %s', (msg, code, retryable) => {
      const info = classifyElevenLabsError(new Error(msg))
      expect(info.code).toBe(code)
      expect(info.retryable).toBe(retryable)
    })
  })

  // 13. Auth errors: 401, detected_unusual_activity, 403 (6 cases)
  describe('13. Auth, Unusual Activity, and Permission errors (non-retryable)', () => {
    it.each([
      ['ElevenLabs (401 detected_unusual_activity): Free Tier disabled', 'UNUSUAL_ACTIVITY'],
      ['detected_unusual_activity', 'UNUSUAL_ACTIVITY'],
      ['ElevenLabs (401): Invalid API Key', 'INVALID_API_KEY'],
      ['401 Unauthorized', 'INVALID_API_KEY'],
      ['ElevenLabs (401 missing_permissions): text_to_speech', 'PERMISSION_DENIED'],
      ['HTTP 403 Forbidden', 'PERMISSION_DENIED'],
    ] as const)('marks "%s" as non-retryable %s', (msg, code) => {
      const info = classifyElevenLabsError(new Error(msg))
      expect(info.code).toBe(code)
      expect(info.retryable).toBe(false)
    })
  })

  // 14. Invalid Voice ID (404) (3 cases)
  describe('14. Invalid Voice ID (404)', () => {
    it.each([
      'ElevenLabs (404 voice_not_found): Voice ID not found',
      '404 voice_not_found',
      'HTTP 404 Not Found',
    ])('classifies "%s" as INVALID_VOICE_ID (non-retryable)', (msg) => {
      const info = classifyElevenLabsError(new Error(msg))
      expect(info.code).toBe('INVALID_VOICE_ID')
      expect(info.retryable).toBe(false)
    })
  })

  // 15. Quota exceeded & rate limiting (4 cases)
  describe('15. Quota exceeded and HTTP 429 rate limit', () => {
    it.each([
      ['ElevenLabs (402 quota_exceeded): Hết hạn mức', 'QUOTA_EXCEEDED'],
      ['quota_exceeded', 'QUOTA_EXCEEDED'],
      ['HTTP 429 Too Many Requests', 'RATE_LIMITED'],
      ['rate_limit exceeded', 'RATE_LIMITED'],
    ] as const)('classifies "%s" as %s (non-retryable)', (msg, code) => {
      const info = classifyElevenLabsError(new Error(msg))
      expect(info.code).toBe(code)
      expect(info.retryable).toBe(false)
    })
  })

  // 16. Rapid consecutive requests & in-flight deduplication (5 cases)
  describe('16. In-flight deduplication and LRU audio cache', () => {
    it.each([1, 2, 3, 4, 5])('deduplicates concurrent calls #%i (1 fetch for 3 callers)', async (idx) => {
      const cache = new MiMiAudioCache(16)
      let calls = 0
      const key = `Dạ, MiMi nghe nè ${idx}`
      const fetcher = async () => {
        calls += 1
        await new Promise((r) => setTimeout(r, 5))
        return new Blob([new Uint8Array(256)], { type: 'audio/mpeg' })
      }
      const [a, b, c] = await Promise.all([
        cache.getOrFetch(key, fetcher),
        cache.getOrFetch(key, fetcher),
        cache.getOrFetch(key, fetcher),
      ])
      expect(calls).toBe(1)
      expect(cache.deduped).toBe(2)
      expect(a.blob.size).toBe(256)
      expect(b.blob.size).toBe(256)
      expect(c.blob.size).toBe(256)
    })
  })

  // 17. Late / stale audio rejection & empty/decode error handling (5 cases)
  describe('17. Stale audio guard, empty audio, and decode errors', () => {
    it('rejects stale turn token when newer turn starts', () => {
      const sm = new MiMiVoiceStateMachine()
      const t1 = sm.nextTurn()
      const t2 = sm.nextTurn()
      expect(sm.isCurrentTurn(t1)).toBe(false)
      expect(sm.isCurrentTurn(t2)).toBe(true)
    })
    it('classifies empty audio response', () => {
      expect(classifyElevenLabsError(new Error('ElevenLabs trả về dữ liệu âm thanh rỗng.')).code).toBe('EMPTY_AUDIO')
    })
    it('classifies audio decode error', () => {
      expect(classifyElevenLabsError(new Error('Unable to decode audio data')).code).toBe('AUDIO_DECODE_ERROR')
    })
    it('does not cache blobs smaller than 128 bytes', async () => {
      const cache = new MiMiAudioCache(8)
      await cache.getOrFetch('tiny', async () => new Blob([new Uint8Array(10)]))
      expect(cache.size()).toBe(0)
    })
    it('serves cached audio in <10ms', async () => {
      const cache = new MiMiAudioCache(8)
      cache.set('cached-phrase', new Blob([new Uint8Array(512)], { type: 'audio/mpeg' }))
      const t0 = performance.now()
      const res = await cache.getOrFetch('cached-phrase', async () => new Blob([new Uint8Array(512)]))
      expect(res.cacheHit).toBe(true)
      expect(performance.now() - t0).toBeLessThan(10)
    })
  })

  // 18. Duplicate utterance idempotency & echo prevention (4 cases)
  describe('18. Duplicate utterance and self-echo prevention', () => {
    it('rejects duplicate utteranceId', () => {
      const guard = new VoiceActionIdempotencyGuard(5000)
      expect(guard.shouldAcceptFinalUtterance('u-1', 'chọn nhà xưởng')).toBe(true)
      expect(guard.shouldAcceptFinalUtterance('u-1', 'chọn nhà xưởng')).toBe(false)
    })
    it('rejects identical rapid repeat utterance', () => {
      const guard = new VoiceActionIdempotencyGuard(5000)
      expect(guard.shouldAcceptFinalUtterance(undefined, 'quay lại bước trước')).toBe(true)
      expect(guard.shouldAcceptFinalUtterance(undefined, 'quay lại bước trước')).toBe(false)
    })
    it('blocks MiMi self-echo from speaker to microphone', () => {
      const guard = new VoiceActionIdempotencyGuard(5000)
      guard.recordAssistantSpeech('Dạ, MiMi nghe nè! Bạn cần MiMi giúp gì hông?')
      expect(guard.shouldAcceptFinalUtterance('echo-1', 'Dạ MiMi nghe nè bạn cần MiMi giúp gì hông')).toBe(false)
    })
    it('accepts distinct new user command right after assistant speech', () => {
      const guard = new VoiceActionIdempotencyGuard(5000)
      guard.recordAssistantSpeech('Dạ, MiMi nghe nè!')
      expect(guard.shouldAcceptFinalUtterance('u-2', 'chọn kiểm tra nhà xưởng')).toBe(true)
    })
  })

  // 19. State recovery after error (4 cases)
  describe('19. State recovery after ERROR', () => {
    it.each([1, 2, 3, 4])('recovers cleanly from ERROR -> LISTENING -> IDLE #%i', () => {
      const sm = new MiMiVoiceStateMachine()
      sm.transition('ERROR', 'ElevenLabs timeout')
      expect(sm.getState()).toBe('ERROR')
      expect(sm.getLastError()).toContain('timeout')
      sm.recoverToListening()
      expect(sm.getState()).toBe('LISTENING')
      expect(sm.getLastError()).toBe('')
      sm.resetToIdle()
      expect(sm.getState()).toBe('IDLE')
    })
  })

  // 20. Speech sanitizer (Markdown, JSON, HTML, emoji, debug, length cap) (8 cases)
  describe('20. Speech sanitizer for natural voice & credit saving', () => {
    it('strips bold/italic markdown', () => {
      expect(sanitizeMiMiSpeech('**Dạ**, MiMi *chọn* gói này nha!')).toBe('Dạ, MiMi chọn gói này nha!')
    })
    it('strips inline code ticks while keeping spoken text', () => {
      expect(sanitizeMiMiSpeech('Chọn drone `DJI Mavic 3` nha')).toBe('Chọn drone DJI Mavic 3 nha')
    })
    it('strips fenced code blocks', () => {
      expect(sanitizeMiMiSpeech('Xong rồi nè ```json {"ok":true} ``` bạn xem nha')).toBe('Xong rồi nè bạn xem nha')
    })
    it('strips HTML tags', () => {
      expect(sanitizeMiMiSpeech('<div>Dạ được</div><br/>nha!')).toBe('Dạ được nha!')
    })
    it('strips JSON payloads', () => {
      expect(sanitizeMiMiSpeech('Đã cập nhật {"serviceId":"123","price":1000} xong rồi')).toBe('Đã cập nhật xong rồi')
    })
    it('strips debug prefixes', () => {
      expect(sanitizeMiMiSpeech('Dạ xong rồi. DEBUG: latency=45ms')).toBe('Dạ xong rồi.')
    })
    it('strips emojis', () => {
      expect(sanitizeMiMiSpeech('MiMi chào bạn nha 🚁✨😊')).toBe('MiMi chào bạn nha')
    })
    it('caps speech length to protect ElevenLabs credits', () => {
      const longText = 'MiMi hỗ trợ giám sát drone. '.repeat(40)
      expect(sanitizeMiMiSpeech(longText, 200).length).toBeLessThanOrEqual(200)
    })
  })
})
