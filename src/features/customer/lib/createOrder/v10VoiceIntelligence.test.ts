import { describe, expect, it } from 'vitest'
import {
  DOMAIN_KEYWORD_REGISTRY,
  VoiceActionIdempotencyGuard,
  analyzeUtteranceV10,
  applyPhoneticNormalization,
  normalizeVietnamese,
  type V10ConversationContext,
} from './v10VoiceIntelligence'
import {
  SentenceStreamingTtsQueue,
  splitVietnameseSentences,
} from '../../../../shared/lib/realtimeVoiceEngine'

const CTX: V10ConversationContext = {
  workflow: 'create_order',
  currentStep: 1,
  activeSection: 'service',
  availableServices: [
    { id: 'svc-build', name: 'Giám sát công trình' },
    { id: 'svc-factory', name: 'Kiểm tra nhà xưởng' },
    { id: 'svc-solar', name: 'Giám sát điện mặt trời' },
    { id: 'svc-forest', name: 'Giám sát rừng' },
  ],
  selectedServiceId: 'svc-build',
  selectedServiceName: 'Giám sát công trình',
  previousServiceId: 'svc-forest',
  previousServiceName: 'Giám sát rừng',
}

describe('V10 Voice Intelligence & Realtime Engine', () => {
  it('extracts synchronized domain keywords with canonical IDs and source references', () => {
    expect(DOMAIN_KEYWORD_REGISTRY.length).toBeGreaterThanOrEqual(15)
    for (const entry of DOMAIN_KEYWORD_REGISTRY) {
      expect(entry.canonical).toBeTruthy()
      expect(entry.businessId).toBeTruthy()
      expect(entry.sourceFile).toBeTruthy()
    }
  })

  it('handles Vietnamese phonetic variants & STT corruptions without mutating original text', () => {
    const raw = 'Chọn đi giây ai và ao teo để kiểm tra chéc lích'
    const norm = applyPhoneticNormalization(raw)
    expect(norm).toContain('dji')
    expect(norm).toContain('autel')
    expect(norm).toContain('checklist')
    const res = analyzeUtteranceV10(raw, CTX)
    expect(res.originalText).toBe(raw)
    expect(res.matches.some((m) => m.entry.canonical === 'DJI Mavic 3 Enterprise')).toBe(true)
    expect(res.matches.some((m) => m.entry.canonical === 'Autel EVO II Dual 640T')).toBe(true)
  })

  it('enforces contrastive negation and never triggers UI actions on consultation questions', () => {
    const select = analyzeUtteranceV10('Chọn DJI.', CTX)
    expect(select.intent).toBe('SELECT_OPTION')
    expect(select.shouldExecuteUiAction).toBe(true)

    const dontSelect = analyzeUtteranceV10('Đừng chọn DJI.', CTX)
    expect(dontSelect.intent).toBe('DESELECT_OPTION')
    expect(dontSelect.negatedEntities).toContain('DJI Mavic 3 Enterprise')

    const question = analyzeUtteranceV10('DJI có tốt không?', CTX)
    expect(question.intent).toBe('ASK_RECOMMENDATION')
    expect(question.shouldExecuteUiAction).toBe(false)

    const priceQ = analyzeUtteranceV10('Nếu chọn Autel thì giá bao nhiêu?', CTX)
    expect(priceQ.intent).toBe('ASK_PRICE')
    expect(priceQ.shouldExecuteUiAction).toBe(false)

    const correction = analyzeUtteranceV10('Không phải DJI, Autel mới đúng.', CTX)
    expect(correction.intent).toBe('CHANGE_OPTION')
    expect(correction.negatedEntities).toContain('DJI Mavic 3 Enterprise')
    expect(correction.matches.some((m) => !m.negated && m.entry.canonical === 'Autel EVO II Dual 640T')).toBe(true)

    const selfCorrect = analyzeUtteranceV10('Chọn DJI, à thôi đổi lại Autel.', CTX)
    expect(selfCorrect.intent).toBe('CHANGE_OPTION')
    expect(selfCorrect.negatedEntities).toContain('DJI Mavic 3 Enterprise')

    const noSubmit = analyzeUtteranceV10('Tôi chưa muốn đặt đơn.', CTX)
    expect(noSubmit.intent).toBe('REJECT')
    expect(noSubmit.shouldExecuteUiAction).toBe(false)
  })

  it('resolves contextual references and wait/interrupt commands accurately', () => {
    const second = analyzeUtteranceV10('Chọn cái thứ hai', CTX)
    expect(second.resolvedReference?.resolvedCanonical).toBe('Kiểm tra nhà xưởng')
    expect(second.normalizedCommandForAgent).toBe('Chọn Kiểm tra nhà xưởng')

    const prev = analyzeUtteranceV10('Đổi lại cái lúc nãy', CTX)
    expect(prev.intent).toBe('CHANGE_OPTION')
    expect(prev.resolvedReference?.resolvedCanonical).toBe('Giám sát rừng')

    const wait = analyzeUtteranceV10('Khoan, tôi chưa nói xong', CTX)
    expect(wait.intent).toBe('WAIT')
    expect(wait.isInterruptOrWait).toBe(true)
    expect(wait.shouldExecuteUiAction).toBe(false)
  })

  it('never executes UI actions from partial transcripts and deduplicates/blocks self-echo', () => {
    const partial = analyzeUtteranceV10('Chọn giám sát công trình', { ...CTX, isPartialTranscript: true })
    expect(partial.shouldExecuteUiAction).toBe(false)
    expect(partial.blockedReason).toBe('PARTIAL_TRANSCRIPT_NO_EXECUTION')

    const guard = new VoiceActionIdempotencyGuard(5000)
    guard.recordAssistantSpeech('Mình đã chọn dịch vụ Giám sát công trình giúp bạn rồi nhé.')
    expect(guard.isSelfEcho('Mình đã chọn dịch vụ Giám sát công trình giúp bạn')).toBe(true)
    expect(guard.shouldAcceptFinalUtterance('utt-1', 'Chọn giám sát rừng')).toBe(true)
    expect(guard.shouldAcceptFinalUtterance('utt-1', 'Chọn giám sát rừng')).toBe(false)
    expect(guard.shouldAcceptFinalUtterance('utt-2', 'Chọn giám sát rừng')).toBe(false)
  })

  it('splits Vietnamese replies into streaming sentences and cancels immediately on barge-in', async () => {
    const chunks = splitVietnameseSentences('Chào bạn! Dịch vụ hỗ trợ bay drone giám sát công trình. Bạn muốn chọn ngày nào?')
    expect(chunks).toHaveLength(3)

    const spoken: string[] = []
    let aborted = false
    const queue = new SentenceStreamingTtsQueue({
      speakSentence: async (s, signal) => {
        spoken.push(s)
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 60)
          signal.addEventListener('abort', () => {
            aborted = true
            clearTimeout(timer)
            resolve()
          })
        })
      },
    })
    queue.enqueueText('Câu thứ nhất. Câu thứ hai. Câu thứ ba.')
    await new Promise((r) => setTimeout(r, 15))
    const t0 = performance.now()
    queue.cancel()
    const cancelMs = performance.now() - t0
    expect(aborted).toBe(true)
    expect(cancelMs).toBeLessThan(50)
    expect(spoken.length).toBe(1)
  })

  it('preserves Vietnamese diacritic normalization invariants', () => {
    expect(normalizeVietnamese('Đổi sang Autel EVO II Dual 640T!')).toBe('doi sang autel evo ii dual 640t')
  })
})
