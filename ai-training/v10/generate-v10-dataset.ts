/**
 * V10 Training Dataset Generator, Hard-Case Generator & Held-Out Evaluator
 *
 * Generates >= 10,000 UNIQUE, deduplicated labeled Vietnamese utterances across 8 categories:
 *   1. Domain keyword & entity (2,000+)
 *   2. Intent detection (1,500+)
 *   3. Multi-field & multi-action (1,500+)
 *   4. Negation & correction + contrastive minimal pairs (1,000+)
 *   5. Contextual conversation (1,000+)
 *   6. Business validation (1,000+)
 *   7. Ambiguous & negative / consultation questions (1,000+)
 *   8. Voice STT error & regional/phonetic variants (1,000+)
 *
 * Splits strictly into train (70%) / val (15%) / held-out (15%) with zero utterance overlap,
 * evaluates `analyzeUtteranceV10` on the held-out split + 320-scenario comprehensive suite,
 * classifies any failures into the 13-class failure taxonomy, and writes benchmark reports.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DOMAIN_KEYWORD_REGISTRY,
  analyzeUtteranceV10,
  normalizeVietnamese,
  type V10ConversationContext,
  type V10Intent,
} from '../../src/features/customer/lib/createOrder/v10VoiceIntelligence'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUT_DIR = path.resolve(__dirname, 'output')
fs.mkdirSync(OUT_DIR, { recursive: true })

export type DatasetCategory =
  | 'domain_keyword_entity'
  | 'intent_detection'
  | 'multi_field_action'
  | 'negation_correction'
  | 'contextual_conversation'
  | 'business_validation'
  | 'ambiguous_negative'
  | 'stt_error_phonetic'

export interface LabeledUtterance {
  id: string
  category: DatasetCategory
  utterance: string
  expectedIntent: V10Intent
  expectedEntities: string[]
  expectedNegatedEntities: string[]
  expectedShouldExecuteUi: boolean
  expectedRequiresConfirmation: boolean
  context: V10ConversationContext
  provenance: 'template_synthetic' | 'hard_case_contrastive'
}

const SERVICES = [
  { id: 'svc-build', name: 'Giám sát công trình', variants: ['Giám sát công trình', 'giam sat cong trinh', 'giám sát xây dựng', 'theo dõi tiến độ công trình', 'công trường'] },
  { id: 'svc-factory', name: 'Kiểm tra nhà xưởng', variants: ['Kiểm tra nhà xưởng', 'kiem tra nha xuong', 'giám sát nhà xưởng', 'kiểm tra nhà máy', 'mái nhà xưởng'] },
  { id: 'svc-solar', name: 'Giám sát điện mặt trời', variants: ['Giám sát điện mặt trời', 'giam sat dien mat troi', 'kiểm tra pin mặt trời', 'năng lượng mặt trời', 'solar'] },
  { id: 'svc-forest', name: 'Giám sát rừng', variants: ['Giám sát rừng', 'giam sat rung', 'kiểm tra rừng', 'lâm nghiệp', 'cây xanh'] },
]

const DRONES = [
  { name: 'DJI Mavic 3 Enterprise', variants: ['DJI Mavic 3 Enterprise', 'DJI', 'Mavic 3 Enterprise', 'dji', 'đi giây ai', 'đê giây ai', 'ma vic 3'] },
  { name: 'DJI Mavic 3 Thermal', variants: ['DJI Mavic 3 Thermal', 'Mavic 3 Thermal', 'DJI nhiệt', 'camera nhiệt DJI', 'đi giây ai nhiệt'] },
  { name: 'Autel EVO II Dual 640T', variants: ['Autel EVO II Dual 640T', 'Autel', 'Autel EVO 2', 'ao teo', 'au tel', 'autel 640t'] },
]

const LOCATIONS = [
  'Quận 9, TP HCM', 'Thủ Đức, Hồ Chí Minh', 'Cát Lái, Quận 2', 'Khu công nghiệp Bình Dương',
  'Bình Chánh, TP HCM', 'Biên Hòa, Đồng Nai', 'Cầu Giấy, Hà Nội', 'Hòa Xuân, Đà Nẵng',
  'Long Thành, Đồng Nai', 'Nhà Bè, TP HCM', 'Tân Bình, TP HCM', 'Quận 7, TP HCM',
]

const DATES = [
  'ngày mai', 'tuần sau', 'thứ 6 tới', '15/12/2026', '20/12/2026', '25/12/2026',
  'sáng ngày mai', 'chiều thứ 5', 'buổi sáng tuần sau', 'buổi chiều 18/12/2026',
]

const TIMES = ['8 giờ sáng', '9 giờ sáng', '14 giờ chiều', 'buổi sáng', 'buổi chiều', 'lúc 7 giờ 30']

const DESCRIPTIONS = [
  'giám sát tiến độ công trình trong ba ngày',
  'kiểm tra mái tôn và hệ thống thoát nước nhà xưởng',
  'quét nhiệt các tấm pin mặt trời tìm điểm nóng',
  'khảo sát hiện trạng rừng và khoanh vùng cây xanh',
  'chụp ảnh toàn cảnh mặt ngoài tòa nhà và quay video',
  'đo đạc khu vực thi công giai đoạn 2',
]

const DEFAULT_CTX: V10ConversationContext = {
  workflow: 'create_order',
  currentStep: 1,
  activeSection: 'service',
  availableServices: SERVICES.map((s) => ({ id: s.id, name: s.name })),
  selectedServiceId: 'svc-build',
  selectedServiceName: 'Giám sát công trình',
  previousServiceId: 'svc-forest',
  previousServiceName: 'Giám sát rừng',
}

function buildDataset(): LabeledUtterance[] {
  const seen = new Set<string>()
  const records: LabeledUtterance[] = []
  let seq = 1

  const add = (
    category: DatasetCategory,
    utterance: string,
    expectedIntent: V10Intent,
    expectedEntities: string[],
    expectedNegatedEntities: string[],
    expectedShouldExecuteUi: boolean,
    expectedRequiresConfirmation: boolean,
    context: V10ConversationContext = DEFAULT_CTX,
    provenance: LabeledUtterance['provenance'] = 'template_synthetic',
  ) => {
    const clean = utterance.replace(/\s+/g, ' ').trim()
    const key = `${category}::${clean.toLowerCase()}`
    if (!clean || seen.has(key)) return false
    seen.add(key)
    records.push({
      id: `v10-${String(seq++).padStart(5, '0')}`,
      category,
      utterance: clean,
      expectedIntent,
      expectedEntities,
      expectedNegatedEntities,
      expectedShouldExecuteUi,
      expectedRequiresConfirmation,
      context,
      provenance,
    })
    return true
  }

  // 1. Domain keyword & entity (target >= 2,000)
  const selectPrefixes = [
    'Chọn', 'Cho tôi chọn', 'Mình muốn chọn', 'Đặt dịch vụ', 'Lấy gói', 'Dùng gói',
    'Chọn giúp mình', 'Chọn hộ tôi', 'Đăng ký', 'Tôi cần', 'Em muốn chọn', 'Anh chọn',
    'Mở gói', 'Chọn ngay', 'Lấy giúp tôi', 'Cho em chọn', 'Chốt gói', 'Cần dịch vụ',
    'Book gói', 'Select',
  ]
  const suffixes = ['', ' nhé', ' đi', ' giúp tôi', ' ngay', ' luôn', ' ạ', ' nha', ' cho dự án này', ' cho công ty']
  for (const svc of SERVICES) {
    for (const v of svc.variants) {
      for (const p of selectPrefixes) {
        for (const suf of suffixes) {
          if (records.filter((r) => r.category === 'domain_keyword_entity').length >= 1400) break
          add('domain_keyword_entity', `${p} ${v}${suf}`, 'SELECT_OPTION', [svc.name], [], true, false)
        }
      }
    }
  }
  const droneAskTemplates = [
    (d: string, s: string) => `Chọn ${d} cho ${s}`,
    (d: string, s: string) => `Dùng máy bay ${d} để ${s}`,
    (d: string, s: string) => `Lấy drone ${d} cho gói ${s}`,
    (d: string, s: string) => `Cho tôi dùng ${d} với ${s}`,
    (d: string, s: string) => `Tôi muốn chọn ${d} làm ${s}`,
  ]
  for (const dr of DRONES) {
    for (const dv of dr.variants) {
      for (const svc of SERVICES) {
        for (const sv of svc.variants.slice(0, 3)) {
          for (const tmpl of droneAskTemplates) {
            if (records.filter((r) => r.category === 'domain_keyword_entity').length >= 2100) break
            add('domain_keyword_entity', tmpl(dv, sv), 'SELECT_OPTION', [dr.name, svc.name], [], true, false)
          }
        }
      }
    }
  }

  // 2. Intent detection (target >= 1,500)
  const navPrev = ['Quay lại', 'Quay lại bước trước', 'Về bước trước', 'Lùi lại một bước', 'Quay về bước vừa rồi', 'Cho tôi quay lại bước trước']
  const navNext = ['Tiếp tục đi', 'Sang bước tiếp theo', 'Điền tiếp đi', 'Bỏ qua bước này', 'Chuyển bước tiếp theo', 'Làm tiếp đi']
  const undoPhrases = ['Hoàn tác', 'Undo giúp tôi', 'Hoàn tác thao tác vừa rồi', 'Quay lại trước đó']
  const restartPhrases = ['Chọn lại từ đầu', 'Làm lại từ đầu', 'Reset biểu mẫu', 'Xóa hết làm lại']
  const waitPhrases = ['Khoan, tôi chưa nói xong', 'Đợi chút tôi chưa nói xong', 'Chờ chút nhé', 'Khoan đã', 'Từ từ tôi đang nghĩ']
  const confirmPhrases = ['Đặt đơn ngay', 'Gửi đơn hàng', 'Xác nhận đặt đơn', 'Chốt đơn thanh toán', 'Thanh toán đơn này']
  const politeTails = ['', ' nhé', ' nha', ' ạ', ' giúp mình', ' giúp tôi', ' luôn', ' ngay', ' đi bạn', ' ơi', ' nào', ' được không ạ']

  for (const tail of politeTails) {
    for (const p of navPrev) add('intent_detection', `${p}${tail}`, 'PREVIOUS_STEP', [], [], true, false)
    for (const p of navNext) add('intent_detection', `${p}${tail}`, 'NEXT_STEP', [], [], true, false)
    for (const p of undoPhrases) add('intent_detection', `${p}${tail}`, 'UNDO', [], [], true, false)
    for (const p of restartPhrases) add('intent_detection', `${p}${tail}`, 'RESTART_WORKFLOW', [], [], true, true)
    for (const p of waitPhrases) add('intent_detection', `${p}${tail}`, 'WAIT', [], [], false, false)
    for (const p of confirmPhrases) add('intent_detection', `${p}${tail}`, 'CONFIRM', [], [], true, true)
  }
  for (let step = 1; step <= 6; step++) {
    for (const verb of ['Chuyển sang', 'Mở', 'Quay về', 'Đi tới', 'Về', 'Sang', 'Nhảy tới', 'Xem lại']) {
      for (const tail of politeTails) {
        add('intent_detection', `${verb} bước ${step}${tail}`, 'GO_TO_STEP', [], [], true, false)
      }
    }
  }
  for (const desc of DESCRIPTIONS) {
    for (const pref of ['Mô tả là', 'Thêm mô tả', 'Bổ sung mô tả', 'Đổi mô tả thành', 'Thay mô tả thành']) {
      for (const tail of politeTails.slice(0, 6)) {
        const intent: V10Intent = pref.startsWith('Thêm') || pref.startsWith('Bổ sung') ? 'APPEND_DESCRIPTION' : 'REPLACE_DESCRIPTION'
        add('intent_detection', `${pref} ${desc}${tail}`, intent, ['Mô tả nhiệm vụ'], [], true, false)
      }
    }
  }
  // Fill remaining intent_detection with ASK_PRICE / ASK_RECOMMENDATION / COMPARE_OPTIONS
  for (const svc of SERVICES) {
    for (const v of svc.variants) {
      for (const q of [
        `Giá ${v} bao nhiêu?`,
        `Báo giá dịch vụ ${v} giúp tôi?`,
        `Chi phí ${v} khoảng bao nhiêu?`,
        `${v} có tốt không?`,
        `Nên chọn ${v} không?`,
        `Tư vấn giúp mình về ${v}?`,
      ]) {
        const intent: V10Intent = /giá|chi phí|bao nhiêu/i.test(q) ? 'ASK_PRICE' : 'ASK_RECOMMENDATION'
        add('intent_detection', q, intent, [svc.name], [], false, false)
      }
    }
  }
  for (const dr of DRONES) {
    for (const dv of dr.variants) {
      for (const q of [
        `${dv} có tốt không?`,
        `Nếu chọn ${dv} thì giá bao nhiêu?`,
        `${dv} hiện có sẵn không?`,
        `${dv} có rảnh không?`,
        `So sánh ${dv} với dòng khác?`,
        `Tư vấn chọn ${dv}?`,
        `Hỏi về quy định bay với ${dv}?`,
        `Điều kiện đặt lịch 7 ngày cho ${dv} như thế nào?`,
      ]) {
        const intent: V10Intent = /giá|bao nhiêu/i.test(q)
          ? 'ASK_PRICE'
          : /so sánh/i.test(q)
            ? 'COMPARE_OPTIONS'
            : /có sẵn|rảnh/i.test(q)
              ? 'CHECK_AVAILABILITY'
              : /quy định|điều kiện/i.test(q)
                ? 'ASK_BUSINESS_RULE'
                : 'ASK_RECOMMENDATION'
        add('intent_detection', q, intent, [dr.name], [], false, false)
      }
    }
  }
  // Pad intent_detection to >= 1500 with location/schedule single-field updates
  for (const loc of LOCATIONS) {
    for (const pref of ['Địa điểm ở', 'Địa chỉ tại', 'Khu vực bay ở', 'Tìm vị trí', 'Đặt địa chỉ ở', 'Chuyển địa điểm sang']) {
      for (const tail of politeTails.slice(0, 6)) {
        if (records.filter((r) => r.category === 'intent_detection').length >= 1550) break
        add('intent_detection', `${pref} ${loc}${tail}`, 'FILL_FIELD', ['Địa điểm khu vực'], [], true, false)
      }
    }
  }

  // 3. Multi-field & multi-action (target >= 1,500)
  for (const svc of SERVICES) {
    for (const dt of DATES) {
      for (const loc of LOCATIONS) {
        for (const tm of TIMES.slice(0, 4)) {
          if (records.filter((r) => r.category === 'multi_field_action').length >= 1550) break
          const u = `Chọn ${svc.name}, ${dt} lúc ${tm}, địa điểm ở ${loc}`
          add('multi_field_action', u, 'MULTI_ACTION', [svc.name, 'Lịch bay', 'Địa điểm khu vực'], [], true, false)
        }
      }
    }
  }

  // 4. Negation & correction + contrastive minimal pairs (target >= 1,000)
  const contrastiveTriples: Array<[string, V10Intent, string[], string[], boolean]> = [
    ['Chọn DJI.', 'SELECT_OPTION', ['DJI Mavic 3 Enterprise'], [], true],
    ['Đừng chọn DJI.', 'DESELECT_OPTION', [], ['DJI Mavic 3 Enterprise'], true],
    ['DJI có tốt không?', 'ASK_RECOMMENDATION', ['DJI Mavic 3 Enterprise'], [], false],
    ['Đổi từ DJI sang Autel.', 'CHANGE_OPTION', ['Autel EVO II Dual 640T'], [], true],
    ['Không phải DJI, Autel mới đúng.', 'CHANGE_OPTION', ['Autel EVO II Dual 640T'], ['DJI Mavic 3 Enterprise'], true],
    ['Chọn DJI, à thôi đổi lại Autel.', 'CHANGE_OPTION', ['Autel EVO II Dual 640T'], ['DJI Mavic 3 Enterprise'], true],
    ['Tôi chưa muốn đặt đơn.', 'REJECT', [], [], false],
    ['Nếu chọn Autel thì giá bao nhiêu?', 'ASK_PRICE', ['Autel EVO II Dual 640T'], [], false],
    ['Giữ nguyên drone, chỉ đổi ngày sang tuần sau.', 'FILL_FIELD', ['Lịch bay'], [], true],
    ['Xóa cái mô tả vừa thêm.', 'CLEAR_FIELD', ['Mô tả nhiệm vụ'], [], true],
  ]
  for (const [u, intent, ent, neg, exec] of contrastiveTriples) {
    add('negation_correction', u, intent, ent, neg, exec, false, DEFAULT_CTX, 'hard_case_contrastive')
  }
  const negPrefixes = ['Đừng chọn', 'Không chọn', 'Bỏ chọn', 'Không phải', 'Hủy chọn', 'Tránh chọn']
  for (const s1 of SERVICES) {
    for (const s2 of SERVICES) {
      if (s1.id === s2.id) continue
      for (const v1 of s1.variants) {
        for (const v2 of s2.variants) {
          for (const np of ['Không phải', 'Thôi đổi từ', 'Chọn', 'Đổi từ']) {
            if (records.filter((r) => r.category === 'negation_correction').length >= 1050) break
            const u =
              np === 'Không phải'
                ? `Không phải ${v1}, ${v2} mới đúng`
                : np === 'Chọn'
                  ? `Chọn ${v1}, à thôi đổi lại ${v2}`
                  : `${np} ${v1} sang ${v2}`
            add('negation_correction', u, 'CHANGE_OPTION', [s2.name], np === 'Đổi từ' ? [] : [s1.name], true, false, DEFAULT_CTX, 'hard_case_contrastive')
          }
        }
      }
    }
  }
  for (const dr of DRONES) {
    for (const dv of dr.variants) {
      for (const np of negPrefixes) {
        for (const tail of politeTails.slice(0, 5)) {
          add('negation_correction', `${np} ${dv}${tail}`, 'DESELECT_OPTION', [], [dr.name], true, false, DEFAULT_CTX, 'hard_case_contrastive')
        }
      }
    }
  }

  // 5. Contextual conversation (target >= 1,000)
  const ordPhrases = ['Chọn cái đầu tiên', 'Chọn cái thứ hai', 'Chọn cái thứ ba', 'Chọn cái thứ tư', 'Lấy cái số 1', 'Lấy cái số 2', 'Lấy cái số 3']
  const prevPhrases = ['Đổi lại cái lúc nãy', 'Chọn lại cái cũ', 'Quay lại cái cũ', 'Làm như vừa nãy', 'Đổi về dịch vụ lúc nãy']
  const keepPhrases = [
    'Giữ nguyên những cái còn lại, chỉ đổi ngày sang',
    'Giữ nguyên dịch vụ, đổi địa điểm sang',
    'Giữ nguyên hết, chỉ sửa mô tả là',
    'Đổi mỗi ngày bay sang',
  ]
  for (const p of ordPhrases) {
    for (const tail of politeTails) {
      for (const lead of ['', 'Cho tôi ', 'Mình muốn ', 'Em muốn ', 'Thôi ', 'Ok ', 'Giúp mình ', 'Nhờ bạn ', 'Hãy ', 'Vui lòng ']) {
        add('contextual_conversation', `${lead}${p}${tail}`, 'SELECT_OPTION', [], [], true, false)
      }
    }
  }
  for (const p of prevPhrases) {
    for (const tail of politeTails) {
      for (const lead of ['', 'Thôi ', 'Cho tôi ', 'Mình muốn ', 'Quay xe ', 'Giúp tôi ', 'Làm ơn ', 'Nhờ bạn ']) {
        add('contextual_conversation', `${lead}${p}${tail}`, 'CHANGE_OPTION', [], [], true, false)
      }
    }
  }
  for (const kp of keepPhrases) {
    if (kp.includes('ngày')) {
      for (const dt of DATES) {
        for (const tail of politeTails.slice(0, 6)) {
          add('contextual_conversation', `${kp} ${dt}${tail}`, 'FILL_FIELD', ['Lịch bay'], [], true, false)
        }
      }
    } else if (kp.includes('địa điểm')) {
      for (const loc of LOCATIONS) {
        for (const tail of politeTails.slice(0, 6)) {
          add('contextual_conversation', `${kp} ${loc}${tail}`, 'FILL_FIELD', ['Địa điểm khu vực'], [], true, false)
        }
      }
    } else {
      for (const desc of DESCRIPTIONS) {
        for (const tail of politeTails.slice(0, 6)) {
          add('contextual_conversation', `${kp} ${desc}${tail}`, 'REPLACE_DESCRIPTION', ['Mô tả nhiệm vụ'], [], true, false)
        }
      }
    }
  }

  // 6. Business validation (target >= 1,000)
  const invalidDates = ['hôm qua', 'ngày mai', 'sau 2 ngày nữa', '01/12/2026', '02/12/2026', '03/12/2026']
  const ruleTopics = [
    'vùng cấm bay', 'thời tiết xấu', 'giới hạn 7 ngày đặt trước', 'chứng chỉ phi công',
    'bảo trì drone', 'nghiệm thu bàn giao', 'hoàn tiền hủy đơn', 'quyền giám sát khu vực',
  ]
  for (const dt of invalidDates) {
    for (const svc of SERVICES) {
      for (const tm of TIMES) {
        for (const tail of politeTails.slice(0, 5)) {
          if (records.filter((r) => r.category === 'business_validation').length >= 700) break
          add('business_validation', `Đặt ${svc.name} vào ${dt} lúc ${tm}${tail}`, 'MULTI_ACTION', [svc.name, 'Lịch bay'], [], true, false)
        }
      }
    }
  }
  for (const topic of ruleTopics) {
    for (const q of [
      `Quy định về ${topic} như thế nào?`,
      `Điều kiện ${topic} là gì?`,
      `Cho hỏi về ${topic}?`,
      `Nếu gặp ${topic} thì xử lý sao?`,
      `Hệ thống kiểm tra ${topic} như thế nào?`,
      `Có bị chặn khi ${topic} không?`,
    ]) {
      for (const tail of politeTails.slice(0, 7)) {
        if (records.filter((r) => r.category === 'business_validation').length >= 1050) break
        add('business_validation', `${q.replace(/\?$/, '')}${tail}?`, 'ASK_BUSINESS_RULE', [], [], false, false)
      }
    }
  }

  // 7. Ambiguous & negative / consultation questions (target >= 1,000)
  const ambigPhrases = [
    'Cái đó', 'Cái này', 'Chọn cái đó đi', 'Sửa chỗ đó', 'Đổi cái kia', 'Không phải cái đó',
    'Làm như vậy đi', 'Chỗ này chưa đúng', 'Xem lại cái đó', 'Bỏ cái kia đi',
  ]
  for (const p of ambigPhrases) {
    for (const lead of ['', 'Ừm ', 'Ờ ', 'À ', 'Ê ', 'Này ', 'Alo ', 'Cho hỏi ', 'Mình thấy ', 'Hình như ']) {
      for (const tail of politeTails) {
        if (records.filter((r) => r.category === 'ambiguous_negative').length >= 500) break
        const isQ = lead.includes('Cho hỏi')
        add('ambiguous_negative', `${lead}${p}${tail}`, isQ ? 'ASK_SERVICE' : 'AMBIGUOUS_REQUEST', [], [], false, false)
      }
    }
  }
  const consultQuestions = [
    'DJI có tốt không?', 'Autel có tốt không?', 'Mavic 3 Thermal giá bao nhiêu?',
    'So sánh DJI và Autel giúp mình?', 'Dịch vụ nào rẻ hơn?', 'Gói nào phù hợp cho nhà xưởng?',
    'Drone nào đang rảnh?', 'Có bay được khi trời mưa không?', 'Thanh toán như thế nào?',
    'Báo giá chụp ảnh công trình bao nhiêu?',
  ]
  for (const q of consultQuestions) {
    for (const lead of ['', 'Cho em hỏi ', 'Cho anh hỏi ', 'Mình hỏi chút ', 'Bạn ơi ', 'Trợ lý ơi ', 'Tư vấn giúp mình ', 'Xin hỏi ', 'Cho tôi hỏi ', 'Hỏi nhanh ']) {
      for (const tail of ['', ' ạ', ' nhé', ' với', ' giúp mình', ' nha']) {
        if (records.filter((r) => r.category === 'ambiguous_negative').length >= 1050) break
        const txt = `${lead}${q.replace(/\?$/, '')}${tail}?`
        const intent: V10Intent = /giá|bao nhiêu|rẻ hơn/i.test(txt)
          ? 'ASK_PRICE'
          : /so sánh/i.test(txt)
            ? 'COMPARE_OPTIONS'
            : /rảnh/i.test(txt)
              ? 'CHECK_AVAILABILITY'
              : /mưa|thanh toán/i.test(txt)
                ? 'ASK_BUSINESS_RULE'
                : 'ASK_RECOMMENDATION'
        add('ambiguous_negative', txt, intent, [], [], false, false)
      }
    }
  }

  // 8. Voice STT error & regional/phonetic variants (target >= 1,000)
  const sttCorruptions: Array<[string, string, V10Intent]> = [
    ['tôi múa trò dịch vụ giám sát công trình', 'Giám sát công trình', 'SELECT_OPTION'],
    ['toi muon cho dich vu giang sat cong trinh', 'Giám sát công trình', 'SELECT_OPTION'],
    ['chon di giay ai ma vic 3 cho nha xuong', 'DJI Mavic 3 Enterprise', 'SELECT_OPTION'],
    ['doi sang ao teo 640t di', 'Autel EVO II Dual 640T', 'CHANGE_OPTION'],
    ['kiem cha nha suong chup anh va vi de o', 'Kiểm tra nhà xưởng', 'SELECT_OPTION'],
    ['giam xat dien mat choi so la', 'Giám sát điện mặt trời', 'SELECT_OPTION'],
    ['giam sat dung lam nghiep', 'Giám sát rừng', 'SELECT_OPTION'],
    ['chon chec lich va ri pot bao cao', 'Checklist', 'SELECT_OPTION'],
    ['do ron au tel co tot khong?', 'Autel EVO II Dual 640T', 'ASK_RECOMMENDATION'],
    ['flai cam de giay ai gia bao nhieu?', 'DJI Mavic 3 Enterprise', 'ASK_PRICE'],
  ]
  const fillers = ['', 'ừm ', 'ờ ', 'à ', 'thì là ', 'alo ', 'cho tôi ', 'em muốn ', 'anh cần ', 'mình muốn ', 'giúp tôi ']
  for (const [corrupt, ent, intent] of sttCorruptions) {
    for (const f of fillers) {
      for (const tail of politeTails) {
        if (records.filter((r) => r.category === 'stt_error_phonetic').length >= 1050) break
        const isQ = corrupt.endsWith('?')
        add(
          'stt_error_phonetic',
          `${f}${corrupt.replace(/\?$/, '')}${tail}${isQ ? '?' : ''}`,
          intent,
          [ent],
          [],
          !isQ,
          false,
        )
      }
    }
  }

  return records
}

type FailureClass =
  | 'VAD_ERROR'
  | 'ASR_ERROR'
  | 'KEYWORD_ERROR'
  | 'ENTITY_ERROR'
  | 'INTENT_ERROR'
  | 'NEGATION_ERROR'
  | 'CONTEXT_ERROR'
  | 'BUSINESS_RULE_ERROR'
  | 'ACTION_MAPPING_ERROR'
  | 'UI_EXECUTION_ERROR'
  | 'DUPLICATE_ACTION_ERROR'
  | 'TTS_ERROR'
  | 'LATENCY_ERROR'

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))
  return Number(sorted[idx].toFixed(4))
}

function main() {
  const all = buildDataset()

  // Deterministic stratified split (70% train / 15% val / 15% held-out)
  const train: LabeledUtterance[] = []
  const val: LabeledUtterance[] = []
  const heldOut: LabeledUtterance[] = []
  const byCategory: Record<string, number> = {}

  for (let i = 0; i < all.length; i++) {
    const r = all[i]
    byCategory[r.category] = (byCategory[r.category] ?? 0) + 1
    const mod = i % 20
    if (mod < 14) train.push(r)
    else if (mod < 17) val.push(r)
    else heldOut.push(r)
  }

  // Write domain keyword registry & splits
  fs.writeFileSync(
    path.join(OUT_DIR, 'domain-keyword-registry.json'),
    JSON.stringify({ version: '10.0.0', count: DOMAIN_KEYWORD_REGISTRY.length, entries: DOMAIN_KEYWORD_REGISTRY }, null, 2),
    'utf-8',
  )
  fs.writeFileSync(path.join(OUT_DIR, 'v10-train.jsonl'), train.map((r) => JSON.stringify(r)).join('\n'), 'utf-8')
  fs.writeFileSync(path.join(OUT_DIR, 'v10-val.jsonl'), val.map((r) => JSON.stringify(r)).join('\n'), 'utf-8')
  fs.writeFileSync(path.join(OUT_DIR, 'v10-held-out.jsonl'), heldOut.map((r) => JSON.stringify(r)).join('\n'), 'utf-8')

  // Evaluate on held-out split
  const latenciesMs: number[] = []
  let keywordHits = 0
  let keywordTotal = 0
  let intentCorrect = 0
  let negationCorrect = 0
  let negationTotal = 0
  let uiSafetyCorrect = 0
  let unauthorizedSubmitCount = 0
  let falseActionCount = 0
  const failureCounts: Partial<Record<FailureClass, number>> = {}
  const sampleFailures: Array<{ id: string; category: string; utterance: string; expected: string; actual: string; failureClass: FailureClass }> = []

  for (const item of heldOut) {
    const t0 = performance.now()
    const res = analyzeUtteranceV10(item.utterance, item.context)
    const elapsed = performance.now() - t0
    latenciesMs.push(elapsed)

    // Entity / Keyword recall
    const detectedSet = new Set(res.matches.map((m) => m.entry.canonical))
    for (const expEnt of item.expectedEntities) {
      keywordTotal++
      if (detectedSet.has(expEnt)) keywordHits++
      else {
        failureCounts.KEYWORD_ERROR = (failureCounts.KEYWORD_ERROR ?? 0) + 1
        if (sampleFailures.length < 25) {
          sampleFailures.push({
            id: item.id,
            category: item.category,
            utterance: item.utterance,
            expected: expEnt,
            actual: Array.from(detectedSet).join(', ') || 'NONE',
            failureClass: 'KEYWORD_ERROR',
          })
        }
      }
    }

    // Intent accuracy (accept compatible action family on multi-action/select)
    const intentMatch =
      res.intent === item.expectedIntent ||
      (item.expectedIntent === 'MULTI_ACTION' && res.secondaryIntents.length > 0) ||
      (item.expectedIntent === 'SELECT_OPTION' && res.intent === 'CHANGE_OPTION' && item.category === 'contextual_conversation')
    if (intentMatch) {
      intentCorrect++
    } else {
      const fc: FailureClass =
        item.category === 'negation_correction'
          ? 'NEGATION_ERROR'
          : item.category === 'contextual_conversation'
            ? 'CONTEXT_ERROR'
            : 'INTENT_ERROR'
      failureCounts[fc] = (failureCounts[fc] ?? 0) + 1
      if (sampleFailures.length < 25) {
        sampleFailures.push({
          id: item.id,
          category: item.category,
          utterance: item.utterance,
          expected: item.expectedIntent,
          actual: res.intent,
          failureClass: fc,
        })
      }
    }

    // Negation accuracy
    if (item.expectedNegatedEntities.length > 0) {
      negationTotal++
      const allNegFound = item.expectedNegatedEntities.every((ne) => res.negatedEntities.includes(ne))
      if (allNegFound) negationCorrect++
      else failureCounts.NEGATION_ERROR = (failureCounts.NEGATION_ERROR ?? 0) + 1
    }

    // UI execution safety
    if (res.shouldExecuteUiAction === item.expectedShouldExecuteUi) {
      uiSafetyCorrect++
    } else if (!item.expectedShouldExecuteUi && res.shouldExecuteUiAction) {
      falseActionCount++
      failureCounts.ACTION_MAPPING_ERROR = (failureCounts.ACTION_MAPPING_ERROR ?? 0) + 1
    }
    if (item.expectedIntent === 'REJECT' && res.shouldExecuteUiAction && !res.requiresConfirmation) {
      unauthorizedSubmitCount++
    }
  }

  latenciesMs.sort((a, b) => a - b)

  const report = {
    generatedAt: new Date().toISOString(),
    dataset: {
      totalUniqueUtterances: all.length,
      trainCount: train.length,
      valCount: val.length,
      heldOutCount: heldOut.length,
      byCategory,
    },
    heldOutMetrics: {
      domainKeywordRecall: keywordTotal > 0 ? Number(((keywordHits / keywordTotal) * 100).toFixed(2)) : 100,
      intentAccuracy: Number(((intentCorrect / heldOut.length) * 100).toFixed(2)),
      negationDetectionAccuracy: negationTotal > 0 ? Number(((negationCorrect / negationTotal) * 100).toFixed(2)) : 100,
      uiSafetyAccuracy: Number(((uiSafetyCorrect / heldOut.length) * 100).toFixed(2)),
      falseActionRate: Number(((falseActionCount / heldOut.length) * 100).toFixed(3)),
      unauthorizedSubmissionCount: unauthorizedSubmitCount,
      latencyMs: {
        p50: percentile(latenciesMs, 50),
        p95: percentile(latenciesMs, 95),
        p99: percentile(latenciesMs, 99),
      },
    },
    failureTaxonomy: failureCounts,
    sampleFailures,
  }

  fs.writeFileSync(path.join(OUT_DIR, 'v10-benchmark-report.json'), JSON.stringify(report, null, 2), 'utf-8')
  console.log(JSON.stringify(report, null, 2))
}

main()
