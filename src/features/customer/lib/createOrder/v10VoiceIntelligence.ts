/**
 * V10 Voice Intelligence — Domain Keyword Registry + 9-Layer Detection Pipeline
 *
 * Implements:
 *   Layer 1: Exact keyword matching
 *   Layer 2: Vietnamese text normalization (diacritic-free + punctuation cleanup)
 *   Layer 3: Alias dictionary matching (VI/EN/abbreviations)
 *   Layer 4: Vietnamese phonetic normalization (regional N/C/S accents & EN-in-VI)
 *   Layer 5: Fuzzy string matching (bigram Dice similarity + edit distance)
 *   Layer 6: Semantic token-overlap scoring
 *   Layer 7: Context-aware entity & reference resolution ("cái thứ hai", "cái lúc nãy", "đổi lại")
 *   Layer 8: Negation, contrastive & business-rule guard ("Đừng chọn DJI", "DJI có tốt không?")
 *   Layer 9: Confidence-calibrated decisioning + partial-transcript & idempotency guard
 */

export type V10DomainCategory =
  | 'service'
  | 'drone'
  | 'form_field'
  | 'business_action'
  | 'navigation'
  | 'date_time'
  | 'location'
  | 'quantity'
  | 'pricing'
  | 'payment'
  | 'order_status'
  | 'validation'
  | 'confirmation'
  | 'cancellation'
  | 'correction'
  | 'technical'

export interface DomainKeywordEntry {
  canonical: string
  businessId: string
  category: V10DomainCategory
  viAliases: string[]
  enAliases: string[]
  abbreviations: string[]
  accentFreeVariants: string[]
  commonSttErrors: string[]
  phoneticVariants: string[]
  applicableWorkflow: 'create_order' | 'landing' | 'both'
  applicableField?: string
  supportedActions: string[]
  contextConstraints?: string[]
  sourceFile: string
}

export type V10Intent =
  | 'SELECT_OPTION'
  | 'CHANGE_OPTION'
  | 'DESELECT_OPTION'
  | 'SELECT_MULTIPLE'
  | 'FILL_FIELD'
  | 'UPDATE_FIELD'
  | 'CLEAR_FIELD'
  | 'APPEND_DESCRIPTION'
  | 'REPLACE_DESCRIPTION'
  | 'NEXT_STEP'
  | 'PREVIOUS_STEP'
  | 'GO_TO_STEP'
  | 'RESTART_WORKFLOW'
  | 'CONFIRM'
  | 'REJECT'
  | 'CANCEL'
  | 'UNDO'
  | 'REDO'
  | 'ASK_PRICE'
  | 'ASK_SERVICE'
  | 'ASK_RECOMMENDATION'
  | 'COMPARE_OPTIONS'
  | 'CHECK_AVAILABILITY'
  | 'ASK_BUSINESS_RULE'
  | 'MULTI_ACTION'
  | 'INTERRUPT'
  | 'WAIT'
  | 'CONTINUE'
  | 'CORRECT_TRANSCRIPTION'
  | 'OUT_OF_SCOPE'
  | 'AMBIGUOUS_REQUEST'

export interface V10KeywordMatch {
  entry: DomainKeywordEntry
  matchedText: string
  layer: 1 | 2 | 3 | 4 | 5 | 6
  confidence: number
  negated: boolean
  isQuestionContext: boolean
}

export interface V10ConversationContext {
  workflow: 'create_order' | 'landing'
  currentStep?: number
  activeSection?: string
  availableServices?: Array<{ id: string; name: string }>
  availableDrones?: Array<{ id: string; name: string }>
  selectedServiceId?: string
  selectedServiceName?: string
  previousServiceId?: string
  previousServiceName?: string
  selectedDroneName?: string
  previousDroneName?: string
  lastSuccessfulAction?: string
  lastAddedDescriptionSnippet?: string
  isPartialTranscript?: boolean
  utteranceId?: string
}

export interface V10AnalysisResult {
  originalText: string
  normalizedText: string
  phoneticNormalizedText: string
  intent: V10Intent
  secondaryIntents: V10Intent[]
  confidence: number
  matches: V10KeywordMatch[]
  negatedEntities: string[]
  resolvedReference?: {
    kind: 'ordinal' | 'previous' | 'current' | 'cheaper' | 'recommended'
    index?: number
    resolvedCanonical?: string
    resolvedBusinessId?: string
  }
  shouldExecuteUiAction: boolean
  shouldAskClarification: boolean
  clarificationPrompt?: string
  requiresConfirmation: boolean
  blockedReason?: string
  isInterruptOrWait: boolean
  preserveUnrelatedFields: boolean
  normalizedCommandForAgent: string
}

/**
 * Strip Vietnamese diacritics & normalize whitespace/punctuation while preserving original text separately.
 */
export function normalizeVietnamese(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (ch) => (ch === 'Đ' ? 'D' : 'd'))
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s/:-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Vietnamese phonetic & common ASR error normalization rules (domain-scoped, non-destructive).
 * Applied to a separate normalized copy — never mutates original transcript.
 */
export const PHONETIC_NORMALIZATION_RULES: Array<[RegExp, string]> = [
  [/\b(di giay ai|de giay ai|di gi ai|di zay ai|di jay ai|d j i)\b/g, 'dji'],
  [/\b(ao teo|au tel|o teo|ao ten|au ten|au teo)\b/g, 'autel'],
  [/\b(ma vic|ma vich|ma vit|ma vec)\b/g, 'mavic'],
  [/\b(i vo|e vo|evo 2|evo ii)\b/g, 'evo ii'],
  [/\b(tho mo|to mo|thoc mo|nhiet)\b/g, 'thermal'],
  [/\b(en to prai|en ter prai)\b/g, 'enterprise'],
  [/\b(dron|do ron|do rom|flycam|flai cam|phlai cam)\b/g, 'drone'],
  [/\b(check list|chec lich|chec lit|chich lit|shet lit)\b/g, 'checklist'],
  [/\b(ri pot|ri poot|bao cao ket qua)\b/g, 'bao cao'],
  [/\b(vi de o|vi deo|clip|quay phim)\b/g, 'video'],
  [/\b(mua tro|muon tro|muon cho|chon giup|chon ho)\b/g, 'chon'],
  [/\b(giang sat|giam xat|dam sat)\b/g, 'giam sat'],
  [/\b(cong trinh xay dung|cong truong)\b/g, 'cong trinh'],
  [/\b(nha may|nha xuong san xuat)\b/g, 'nha xuong'],
  [/\b(pin mat troi|nang luong mat troi|so la|solar)\b/g, 'dien mat troi'],
  [/\b(nghiem thu ban giao|kiem tra ban giao)\b/g, 'nghiem thu'],
  [/\b(u m|um|thi la|kieu nhu)\b/g, ' '],
]

export function applyPhoneticNormalization(text: string): string {
  let out = normalizeVietnamese(text)
  for (const [pattern, replacement] of PHONETIC_NORMALIZATION_RULES) {
    out = out.replace(pattern, replacement)
  }
  return out.replace(/\s+/g, ' ').trim()
}

/**
 * Built-in synchronized Domain Keyword Registry extracted from actual `doan` source code:
 * - Services: `drone-monitoring-domain.ts`, `OrderConversation.tsx`, `businessKnowledge.ts`
 * - Drones: `OverviewTab.tsx` / backend seed devices (`Autel EVO II Dual 640T`, `DJI Mavic 3 Enterprise`, `DJI Mavic 3 Thermal`)
 * - Workflow steps, actions, dates, confirmation/cancellation, technical terms
 */
export const DOMAIN_KEYWORD_REGISTRY: DomainKeywordEntry[] = [
  // Services
  {
    canonical: 'Giám sát công trình',
    businessId: 'svc-build',
    category: 'service',
    viAliases: ['giám sát công trình', 'giám sát xây dựng', 'theo dõi tiến độ công trình', 'công trường'],
    enAliases: ['construction monitoring', 'building monitoring', 'site progress'],
    abbreviations: ['gsct', 'ct'],
    accentFreeVariants: ['giam sat cong trinh', 'giam sat xay dung', 'tien do cong trinh', 'cong truong'],
    commonSttErrors: ['giang sat cong trinh', 'giam xat cong trinh', 'dam sat cong trinh'],
    phoneticVariants: ['cong trinh', 'xay dung', 'tien do thi cong'],
    applicableWorkflow: 'both',
    applicableField: 'serviceId',
    supportedActions: ['select_service', 'ask_service', 'compare_options'],
    sourceFile: 'ondemand-monitoring-web/ai-training/domain/drone-monitoring-domain.ts',
  },
  {
    canonical: 'Kiểm tra nhà xưởng',
    businessId: 'svc-factory',
    category: 'service',
    viAliases: ['kiểm tra nhà xưởng', 'giám sát nhà xưởng', 'kiểm tra nhà máy', 'mái nhà xưởng'],
    enAliases: ['factory inspection', 'industrial inspection', 'warehouse inspection'],
    abbreviations: ['ktnx', 'nx'],
    accentFreeVariants: ['kiem tra nha xuong', 'giam sat nha xuong', 'nha may', 'nha xuong'],
    commonSttErrors: ['kiem cha nha xuong', 'nha suong', 'nha truong'],
    phoneticVariants: ['nha xuong', 'nha may', 'cong nghiep'],
    applicableWorkflow: 'both',
    applicableField: 'serviceId',
    supportedActions: ['select_service', 'ask_service', 'compare_options'],
    sourceFile: 'ondemand-monitoring-web/ai-training/domain/drone-monitoring-domain.ts',
  },
  {
    canonical: 'Giám sát điện mặt trời',
    businessId: 'svc-solar',
    category: 'service',
    viAliases: ['giám sát điện mặt trời', 'kiểm tra pin mặt trời', 'năng lượng mặt trời', 'tấm pin'],
    enAliases: ['solar monitoring', 'solar panel inspection', 'pv inspection'],
    abbreviations: ['dmt', 'solar', 'pv'],
    accentFreeVariants: ['giam sat dien mat troi', 'dien mat troi', 'pin mat troi', 'nang luong mat troi'],
    commonSttErrors: ['dien mat choi', 'pin mat choi', 'so la'],
    phoneticVariants: ['dien mat troi', 'so la', 'tam pin'],
    applicableWorkflow: 'both',
    applicableField: 'serviceId',
    supportedActions: ['select_service', 'ask_service', 'compare_options'],
    sourceFile: 'ondemand-monitoring-web/ai-training/domain/drone-monitoring-domain.ts',
  },
  {
    canonical: 'Giám sát rừng',
    businessId: 'svc-forest',
    category: 'service',
    viAliases: ['giám sát rừng', 'kiểm tra rừng', 'lâm nghiệp', 'cây xanh', 'phòng cháy rừng'],
    enAliases: ['forest monitoring', 'forestry survey', 'canopy inspection'],
    abbreviations: ['gsr'],
    accentFreeVariants: ['giam sat rung', 'kiem tra rung', 'lam nghiep', 'cay xanh'],
    commonSttErrors: ['giam sat dung', 'giam xat rung'],
    phoneticVariants: ['rung', 'lam nghiep'],
    applicableWorkflow: 'both',
    applicableField: 'serviceId',
    supportedActions: ['select_service', 'ask_service', 'compare_options'],
    sourceFile: 'ondemand-monitoring-web/ai-training/domain/drone-monitoring-domain.ts',
  },
  // Drones (actual fleet models from OverviewTab / backend seed)
  {
    canonical: 'DJI Mavic 3 Enterprise',
    businessId: 'drone-dji-m3e',
    category: 'drone',
    viAliases: ['dji mavic 3 enterprise', 'mavic 3 enterprise', 'dji', 'mavic 3', 'dji khảo sát'],
    enAliases: ['dji mavic 3 enterprise', 'm3e', 'dji enterprise'],
    abbreviations: ['dji', 'm3e'],
    accentFreeVariants: ['dji mavic 3 enterprise', 'mavic 3 enterprise', 'dji'],
    commonSttErrors: ['di giay ai', 'de giay ai', 'ma vic 3', 'ma vit 3'],
    phoneticVariants: ['di giay ai', 'de giay ai', 'ma vic'],
    applicableWorkflow: 'both',
    supportedActions: ['ask_recommendation', 'compare_options', 'check_availability'],
    sourceFile: 'ondemand-monitoring-web/src/features/resource-lifecycle/components/OverviewTab.tsx',
  },
  {
    canonical: 'DJI Mavic 3 Thermal',
    businessId: 'drone-dji-m3t',
    category: 'drone',
    viAliases: ['dji mavic 3 thermal', 'mavic 3 thermal', 'dji nhiệt', 'camera nhiệt dji'],
    enAliases: ['dji mavic 3 thermal', 'm3t', 'thermal drone'],
    abbreviations: ['m3t', 'dji thermal'],
    accentFreeVariants: ['dji mavic 3 thermal', 'mavic 3 thermal', 'dji nhiet'],
    commonSttErrors: ['di giay ai tho mo', 'ma vic 3 to mo'],
    phoneticVariants: ['di giay ai nhiet', 'mavic thermal'],
    applicableWorkflow: 'both',
    supportedActions: ['ask_recommendation', 'compare_options', 'check_availability'],
    sourceFile: 'ondemand-monitoring-web/src/features/resource-lifecycle/components/OverviewTab.tsx',
  },
  {
    canonical: 'Autel EVO II Dual 640T',
    businessId: 'drone-autel-640t',
    category: 'drone',
    viAliases: ['autel evo ii dual 640t', 'autel evo 2', 'autel', 'autel 640t', 'autel nhiệt'],
    enAliases: ['autel evo ii dual 640t', 'autel evo 2', 'autel'],
    abbreviations: ['autel', '640t', 'evo2'],
    accentFreeVariants: ['autel evo ii dual 640t', 'autel evo 2', 'autel', '640t'],
    commonSttErrors: ['ao teo', 'au tel', 'o teo', 'ao ten', 'i vo 2'],
    phoneticVariants: ['ao teo', 'au tel', 'evo ii'],
    applicableWorkflow: 'both',
    supportedActions: ['ask_recommendation', 'compare_options', 'check_availability'],
    sourceFile: 'ondemand-monitoring-web/src/features/resource-lifecycle/components/OverviewTab.tsx',
  },
  // Form fields & workflow steps
  {
    canonical: 'Mô tả nhiệm vụ',
    businessId: 'field-description',
    category: 'form_field',
    viAliases: ['mô tả', 'mô tả nhiệm vụ', 'yêu cầu chi tiết', 'ghi chú nhiệm vụ'],
    enAliases: ['description', 'mission description', 'notes'],
    abbreviations: ['mt'],
    accentFreeVariants: ['mo ta', 'mo ta nhiem vu', 'yeu cau chi tiet'],
    commonSttErrors: ['mo ta la', 'mua ta'],
    phoneticVariants: ['mo ta'],
    applicableWorkflow: 'create_order',
    applicableField: 'description',
    supportedActions: ['set_description', 'append_description', 'clear_description'],
    sourceFile: 'ondemand-monitoring-web/src/features/customer/lib/createOrder/orderActionAgent.ts',
  },
  {
    canonical: 'Địa điểm khu vực',
    businessId: 'field-location',
    category: 'location',
    viAliases: ['địa điểm', 'địa chỉ', 'vị trí', 'khu vực bay', 'bản đồ'],
    enAliases: ['location', 'address', 'map', 'area'],
    abbreviations: ['dc', 'kv'],
    accentFreeVariants: ['dia diem', 'dia chi', 'vi tri', 'khu vuc', 'ban do'],
    commonSttErrors: ['dia diem o', 'vi chi'],
    phoneticVariants: ['dia chi', 'khu vuc'],
    applicableWorkflow: 'create_order',
    applicableField: 'address',
    supportedActions: ['search_location', 'open_map', 'clear_monitoring_area'],
    sourceFile: 'ondemand-monitoring-web/src/features/customer/lib/createOrder/orderActionAgent.ts',
  },
  {
    canonical: 'Lịch bay',
    businessId: 'field-schedule',
    category: 'date_time',
    viAliases: ['lịch bay', 'ngày bay', 'ngày mai', 'tuần sau', 'buổi sáng', 'buổi chiều', 'khung giờ'],
    enAliases: ['schedule', 'flight date', 'tomorrow', 'next week', 'morning', 'afternoon'],
    abbreviations: ['ngay', 'gio'],
    accentFreeVariants: ['lich bay', 'ngay bay', 'ngay mai', 'tuan sau', 'buoi sang', 'buoi chieu'],
    commonSttErrors: ['lich vay', 'buoi san'],
    phoneticVariants: ['lich bay', 'ngay mai', 'tuan sau'],
    applicableWorkflow: 'create_order',
    applicableField: 'preferredDateFrom',
    supportedActions: ['set_schedule', 'set_time_slot'],
    sourceFile: 'ondemand-monitoring-web/src/features/customer/lib/createOrder/autonomousAgentV3.ts',
  },
  {
    canonical: 'Checklist',
    businessId: 'field-checklist',
    category: 'technical',
    viAliases: ['checklist', 'hạng mục kiểm tra', 'danh mục bay', 'ảnh', 'video'],
    enAliases: ['checklist', 'deliverables', 'photos', 'video', 'report'],
    abbreviations: ['cl'],
    accentFreeVariants: ['checklist', 'hang muc kiem tra', 'anh', 'video', 'bao cao'],
    commonSttErrors: ['chec lich', 'check list', 'vi de o', 'ri pot'],
    phoneticVariants: ['checklist', 'video', 'bao cao'],
    applicableWorkflow: 'create_order',
    applicableField: 'checklistItems',
    supportedActions: ['checklist_select_all', 'checklist_clear_all', 'checklist_toggle_item', 'checklist_set_images', 'checklist_set_videos'],
    sourceFile: 'ondemand-monitoring-web/src/features/customer/lib/createOrder/orderActionAgent.ts',
  },
  {
    canonical: 'Báo giá & Chi phí',
    businessId: 'topic-pricing',
    category: 'pricing',
    viAliases: ['giá bao nhiêu', 'báo giá', 'chi phí', 'phí dịch vụ', 'đắt không', 'rẻ hơn'],
    enAliases: ['price', 'pricing', 'cost', 'quote', 'budget'],
    abbreviations: ['gia'],
    accentFreeVariants: ['gia bao nhieu', 'bao gia', 'chi phi', 'phi dich vu', 're hon'],
    commonSttErrors: ['gia bao nhiu', 'bao da'],
    phoneticVariants: ['gia', 'bao gia', 'chi phi'],
    applicableWorkflow: 'both',
    supportedActions: ['ask_price'],
    sourceFile: 'ondemand-monitoring-web/src/features/customer/lib/createOrder/businessKnowledge.ts',
  },
  {
    canonical: 'Thanh toán & Đặt đơn',
    businessId: 'action-submit',
    category: 'payment',
    viAliases: ['đặt đơn', 'gửi đơn', 'xác nhận đặt', 'thanh toán', 'chốt đơn'],
    enAliases: ['submit', 'confirm order', 'checkout', 'payment'],
    abbreviations: ['tt'],
    accentFreeVariants: ['dat don', 'gui don', 'xac nhan dat', 'thanh toan', 'chot don'],
    commonSttErrors: ['dat don hang', 'gui yeu cau'],
    phoneticVariants: ['dat don', 'thanh toan'],
    applicableWorkflow: 'create_order',
    supportedActions: ['submit', 'confirm_submit'],
    contextConstraints: ['requires_explicit_confirmation'],
    sourceFile: 'ondemand-monitoring-web/src/features/customer/pages/CreateOrder/components/OrderConversation.tsx',
  },
  {
    canonical: 'Điều hướng bước',
    businessId: 'action-navigate',
    category: 'navigation',
    viAliases: ['quay lại', 'bước trước', 'bước tiếp theo', 'tiếp tục', 'chuyển sang bước', 'bỏ qua bước này'],
    enAliases: ['go back', 'previous step', 'next step', 'continue', 'skip step'],
    abbreviations: ['back', 'next'],
    accentFreeVariants: ['quay lai', 'buoc truoc', 'buoc tiep theo', 'tiep tuc', 'bo qua buoc nay'],
    commonSttErrors: ['quay ve', 'buoc sau'],
    phoneticVariants: ['quay lai', 'buoc truoc', 'tiep tuc'],
    applicableWorkflow: 'create_order',
    supportedActions: ['go_back', 'navigate_step', 'continue_workflow'],
    sourceFile: 'ondemand-monitoring-web/src/features/customer/lib/createOrder/orderActionAgent.ts',
  },
  {
    canonical: 'Hoàn tác & Chọn lại',
    businessId: 'action-correction',
    category: 'correction',
    viAliases: ['chọn lại', 'đổi lại', 'đổi sang', 'hoàn tác', 'làm lại', 'chọn lại từ đầu', 'bỏ cái vừa chọn'],
    enAliases: ['reselect', 'change', 'undo', 'redo', 'reset', 'start over'],
    abbreviations: ['undo', 'redo'],
    accentFreeVariants: ['chon lai', 'doi lai', 'doi sang', 'hoan tac', 'lam lai', 'chon lai tu dau', 'bo cai vua chon'],
    commonSttErrors: ['chon lai dich vu', 'doi cai khac'],
    phoneticVariants: ['chon lai', 'doi lai', 'hoan tac'],
    applicableWorkflow: 'create_order',
    supportedActions: ['reopen_selection', 'undo', 'redo', 'reset'],
    sourceFile: 'ondemand-monitoring-web/src/features/customer/lib/createOrder/orderActionAgent.ts',
  },
  {
    canonical: 'Nghiệm thu & Trạng thái',
    businessId: 'topic-status',
    category: 'order_status',
    viAliases: ['nghiệm thu', 'trạng thái đơn', 'tiến độ nhiệm vụ', 'bàn giao'],
    enAliases: ['acceptance', 'order status', 'mission progress', 'handover'],
    abbreviations: ['nt'],
    accentFreeVariants: ['nghiem thu', 'trang thai don', 'tien do nhiem vu', 'ban giao'],
    commonSttErrors: ['nghiem tu', 'kiem tra ban giao'],
    phoneticVariants: ['nghiem thu', 'ban giao'],
    applicableWorkflow: 'both',
    supportedActions: ['ask_business_rule'],
    sourceFile: 'on-demand-monitoring-system/Python/voice-order/consultation_engine/drone_knowledge_base.py',
  },
]

/** Bigram Dice similarity for Layer 5 fuzzy matching */
export function diceSimilarity(a: string, b: string): number {
  if (!a || !b) return 0
  if (a === b) return 1
  if (a.length < 2 || b.length < 2) return 0
  const bigramsA = new Map<string, number>()
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2)
    bigramsA.set(bg, (bigramsA.get(bg) ?? 0) + 1)
  }
  let overlap = 0
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2)
    const count = bigramsA.get(bg) ?? 0
    if (count > 0) {
      overlap++
      bigramsA.set(bg, count - 1)
    }
  }
  return (2 * overlap) / (a.length - 1 + (b.length - 1))
}

/** Layer 6 lightweight semantic token overlap (Jaccard over content tokens) */
function tokenOverlapScore(queryTokens: string[], targetTokens: string[]): number {
  if (queryTokens.length === 0 || targetTokens.length === 0) return 0
  const setA = new Set(queryTokens)
  let hits = 0
  for (const t of targetTokens) {
    if (setA.has(t)) hits++
  }
  return hits / targetTokens.length
}

const QUESTION_RE =
  /(\?|\b(co tot khong|tot khong|bao nhieu|gia bao nhieu|bao gia|nhu the nao|la gi|khac nhau|so sanh|nen chon|goi y|tu van|co san khong|ranh khong|neu chon|thi sao|hoi ve|cho hoi)\b)/i

const NEGATION_PREFIX_RE =
  /\b(khong|ko|khong phai|khong muon|chua muon|bo qua|huy|tranh|khong chon|dung chon|dung dat|chua dat)\b/i

const WAIT_INTERRUPT_RE =
  /\b(khoan|doi chut|cho chut|dung lai|im lang|ngung noi|toi chua noi xong|chua noi xong|tu tu|khoan da)\b/i

const CONTINUATION_RE = /\b(dien tiep|tiep tuc di|lam tiep|sang buoc tiep|di tiep)\b/i

const CONFIRM_RE = /^(co|vang|ok|okay|dong y|xac nhan|duoc|chot|dung roi|chuan|yes|confirm)\b/i
const REJECT_RE = /^(khong|ko|thoi|huy|khong dong y|de sau|chua|no|cancel)\b/i

const SELF_CORRECTION_SPLIT_RE =
  /\b(a thoi|thoi doi lai|nham|khong phai|y toi la|sua thanh|doi thanh|doi sang|chuyen sang|moi dung)\b/i

/**
 * Checks if a specific entity term is negated in the normalized utterance,
 * accounting for contrastive self-correction ("Không phải DJI, Autel mới đúng" -> DJI negated, Autel NOT negated).
 */
export function isEntityNegated(normText: string, entityTerm: string, originalLower = ''): boolean {
  const idx = normText.indexOf(entityTerm)
  if (idx < 0) return false
  const windowBefore = normText.slice(Math.max(0, idx - 34), idx).trim()
  const windowAfter = normText.slice(idx + entityTerm.length, idx + entityTerm.length + 28).trim()
  // Positive override right after ("Autel mới đúng")
  if (/^moi dung\b/.test(windowAfter)) return false
  // Distinguish "dùng gói X" (use package X) from "đừng chọn X" (don't select X)
  if (/(?:^|\s)dung\s+(goi|dich vu|drone|may bay)$/.test(windowBefore) && !originalLower.includes('đừng')) {
    return false
  }
  // Direct negation or replacement-source cue immediately before entity
  if (
    /(?:^|\s)(dung chon|dung dung|dung lay|dung dat|khong|ko|khong phai|khong muon|khong chon|bo chon|bo|huy chon|tranh chon|xoa|thoi doi tu|doi tu)\s*(?:chon|dung|lay|dat|them|dich vu|goi)?$/.test(
      windowBefore,
    )
  ) {
    return true
  }
  // Explicit accented "đừng" immediately before entity
  if (originalLower.includes('đừng') && /(?:^|\s)dung\s*(?:chon|lay|dat|them|dich vu|goi)?$/.test(windowBefore)) {
    return true
  }
  // Self-correction immediately after entity ("Chọn DJI, à thôi đổi lại Autel")
  if (/^(,?\s*)(a thoi|thoi doi|thoi|nham|khong phai)/.test(windowAfter)) {
    return true
  }
  return false
}

/**
 * Run all 9 layers of V10 Voice Intelligence on a single utterance.
 */
export function analyzeUtteranceV10(
  rawText: string,
  context: V10ConversationContext = { workflow: 'create_order' },
  registry: DomainKeywordEntry[] = DOMAIN_KEYWORD_REGISTRY,
): V10AnalysisResult {
  const originalText = (rawText || '').trim()
  const normalizedText = normalizeVietnamese(originalText)
  const phoneticNormalizedText = applyPhoneticNormalization(originalText)

  // Guard: partial transcripts MUST NEVER trigger UI execution
  if (context.isPartialTranscript) {
    return {
      originalText,
      normalizedText,
      phoneticNormalizedText,
      intent: 'AMBIGUOUS_REQUEST',
      secondaryIntents: [],
      confidence: 0,
      matches: [],
      negatedEntities: [],
      shouldExecuteUiAction: false,
      shouldAskClarification: false,
      requiresConfirmation: false,
      blockedReason: 'PARTIAL_TRANSCRIPT_NO_EXECUTION',
      isInterruptOrWait: WAIT_INTERRUPT_RE.test(normalizedText),
      preserveUnrelatedFields: true,
      normalizedCommandForAgent: originalText,
    }
  }

  // Layer 0: Immediate interrupt / wait detection ("Khoan, tôi chưa nói xong")
  if (WAIT_INTERRUPT_RE.test(normalizedText)) {
    const isWait = /chua noi xong|doi chut|cho chut|khoan|tu tu/.test(normalizedText)
    return {
      originalText,
      normalizedText,
      phoneticNormalizedText,
      intent: isWait ? 'WAIT' : 'INTERRUPT',
      secondaryIntents: [],
      confidence: 0.96,
      matches: [],
      negatedEntities: [],
      shouldExecuteUiAction: false,
      shouldAskClarification: false,
      requiresConfirmation: false,
      isInterruptOrWait: true,
      preserveUnrelatedFields: true,
      normalizedCommandForAgent: originalText,
    }
  }

  const isQuestion = originalText.includes('?') || QUESTION_RE.test(normalizedText)
  const preserveUnrelatedFields =
    /\b(giu nguyen|chi doi|chi sua|khong doi|nhung cai con lai)\b/.test(normalizedText) || true

  // Dynamic registry merge with live availableServices/availableDrones if provided
  const effectiveRegistry: DomainKeywordEntry[] = [...registry]
  if (context.availableServices) {
    for (const svc of context.availableServices) {
      const normSvc = normalizeVietnamese(svc.name)
      if (!effectiveRegistry.some((e) => normalizeVietnamese(e.canonical) === normSvc)) {
        effectiveRegistry.push({
          canonical: svc.name,
          businessId: svc.id,
          category: 'service',
          viAliases: [svc.name.toLowerCase()],
          enAliases: [],
          abbreviations: [],
          accentFreeVariants: [normSvc],
          commonSttErrors: [],
          phoneticVariants: [],
          applicableWorkflow: 'both',
          applicableField: 'serviceId',
          supportedActions: ['select_service', 'ask_service'],
          sourceFile: 'runtime-catalog',
        })
      }
    }
  }

  // Layers 1-6: Multi-layer keyword & entity detection
  const matches: V10KeywordMatch[] = []
  const queryTokens = phoneticNormalizedText.split(' ').filter((t) => t.length >= 2)
  const isDescriptionEntry =
    context.activeSection === 'description' &&
    !/\b(chon lai|doi dich vu|quay lai|buoc truoc|dat don|thanh toan)\b/.test(normalizedText)

  for (const entry of effectiveRegistry) {
    // Contextual STT/keyword protection: on free-form description step, don't aggressively hijack unrelated keywords
    if (isDescriptionEntry && entry.category === 'drone') continue

    let bestLayer: 1 | 2 | 3 | 4 | 5 | 6 | null = null
    let bestConfidence = 0
    let matchedTerm = ''

    const lowerRaw = originalText.toLowerCase()
    const canonLower = entry.canonical.toLowerCase()
    const canonNorm = normalizeVietnamese(entry.canonical)

    // Layer 1: Exact match
    if (lowerRaw.includes(canonLower)) {
      bestLayer = 1
      bestConfidence = 0.99
      matchedTerm = canonNorm
    }

    // Layer 2: Diacritic-free Vietnamese normalization
    if (!bestLayer && normalizedText.includes(canonNorm)) {
      bestLayer = 2
      bestConfidence = 0.96
      matchedTerm = canonNorm
    }

    // Layer 3: Alias / abbreviation dictionary
    if (!bestLayer) {
      const aliases = [
        ...entry.viAliases,
        ...entry.enAliases,
        ...entry.accentFreeVariants,
        ...entry.abbreviations,
      ]
      for (const alias of aliases) {
        const normAlias = normalizeVietnamese(alias)
        if (!normAlias) continue
        const isShort = normAlias.length <= 3
        const hit = isShort
          ? new RegExp(`\\b${normAlias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(normalizedText)
          : normalizedText.includes(normAlias)
        if (hit) {
          bestLayer = 3
          bestConfidence = isShort ? 0.88 : 0.93
          matchedTerm = normAlias
          break
        }
      }
    }

    // Layer 4: Vietnamese phonetic & common STT error variants
    if (!bestLayer) {
      const phonetics = [...entry.commonSttErrors, ...entry.phoneticVariants]
      for (const ph of phonetics) {
        const normPh = normalizeVietnamese(ph)
        if (normPh && (normalizedText.includes(normPh) || phoneticNormalizedText.includes(normPh))) {
          bestLayer = 4
          bestConfidence = 0.89
          matchedTerm = normPh
          break
        }
      }
      if (!bestLayer && phoneticNormalizedText.includes(canonNorm)) {
        bestLayer = 4
        bestConfidence = 0.91
        matchedTerm = canonNorm
      }
    }

    // Layer 5: Fuzzy matching on sliding n-grams (for misspellings / fast speech)
    if (!bestLayer && canonNorm.length >= 5) {
      const canonWords = canonNorm.split(' ')
      const qWords = phoneticNormalizedText.split(' ')
      const winSize = canonWords.length
      if (qWords.length >= winSize) {
        for (let i = 0; i <= qWords.length - winSize; i++) {
          const slice = qWords.slice(i, i + winSize).join(' ')
          const sim = diceSimilarity(slice, canonNorm)
          if (sim >= 0.78 && sim > bestConfidence) {
            bestLayer = 5
            bestConfidence = Math.min(0.86, sim)
            matchedTerm = slice
          }
        }
      }
    }

    // Layer 6: Semantic token overlap
    if (!bestLayer && entry.category === 'service') {
      const targetTokens = canonNorm.split(' ').filter((t) => t.length >= 2)
      const overlap = tokenOverlapScore(queryTokens, targetTokens)
      if (overlap >= 0.75) {
        bestLayer = 6
        bestConfidence = 0.78
        matchedTerm = canonNorm
      }
    }

    if (bestLayer) {
      const negated =
        isEntityNegated(normalizedText, matchedTerm, lowerRaw) ||
        isEntityNegated(phoneticNormalizedText, matchedTerm, lowerRaw)
      matches.push({
        entry,
        matchedText: matchedTerm,
        layer: bestLayer,
        confidence: bestConfidence,
        negated,
        isQuestionContext: isQuestion,
      })
    }
  }

  const negatedEntities = matches.filter((m) => m.negated).map((m) => m.entry.canonical)
  const positiveMatches = matches.filter((m) => !m.negated)

  // Layer 7: Context-aware reference resolution ("cái thứ hai", "cái lúc nãy", "cái cũ")
  let resolvedReference: V10AnalysisResult['resolvedReference'] | undefined
  const ordinalMap: Array<[RegExp, number]> = [
    [/\b(cai dau tien|thu nhat|so 1|so mot|dau tien)\b/, 0],
    [/\b(cai thu hai|thu hai|so 2|so hai)\b/, 1],
    [/\b(cai thu ba|thu ba|so 3|so ba)\b/, 2],
    [/\b(cai thu tu|thu tu|so 4|so bon)\b/, 3],
  ]
  for (const [re, idx] of ordinalMap) {
    if (re.test(normalizedText)) {
      const list = context.availableServices ?? []
      const target = list[idx]
      resolvedReference = {
        kind: 'ordinal',
        index: idx,
        resolvedCanonical: target?.name,
        resolvedBusinessId: target?.id,
      }
      break
    }
  }
  if (!resolvedReference && /\b(cai luc nay|cai cu|nhu vua nay|quay lai cai cu)\b/.test(normalizedText)) {
    resolvedReference = {
      kind: 'previous',
      resolvedCanonical: context.previousServiceName ?? context.previousDroneName,
      resolvedBusinessId: context.previousServiceId,
    }
  } else if (!resolvedReference && /\b(cai re hon|re nhat)\b/.test(normalizedText)) {
    resolvedReference = { kind: 'cheaper' }
  } else if (!resolvedReference && /\b(cai phu hop hon|tot hon|phu hop nhat)\b/.test(normalizedText)) {
    resolvedReference = { kind: 'recommended' }
  }

  // Layer 8: Intent classification + Negation/Contrastive/Safety guard
  const detectedIntents: V10Intent[] = []
  const hasSubmitIntent = /\b(dat don|gui don|chot don|xac nhan dat|thanh toan)\b/.test(normalizedText)
  const hasNegatedSubmit = /\b(chua muon dat|dung dat|khong dat|khong muon dat|chua gui)\b/.test(normalizedText)

  if (/\b(hoan tac|undo|quay lai truoc do)\b/.test(normalizedText)) detectedIntents.push('UNDO')
  if (/\b(lam lai buoc vua huy|redo)\b/.test(normalizedText)) detectedIntents.push('REDO')
  if (/\b(chon lai tu dau|lam lai tu dau|reset|xoa het lam lai)\b/.test(normalizedText)) {
    detectedIntents.push('RESTART_WORKFLOW')
  }
  if (
    /\b(quay lai|buoc truoc|ve buoc truoc|lui lai|tro ve)\b/.test(normalizedText) &&
    !detectedIntents.includes('RESTART_WORKFLOW') &&
    resolvedReference?.kind !== 'previous'
  ) {
    detectedIntents.push('PREVIOUS_STEP')
  }
  if (/\b(buoc tiep|tiep theo|bo qua buoc nay)\b/.test(normalizedText) || CONTINUATION_RE.test(normalizedText)) {
    detectedIntents.push('NEXT_STEP')
  }
  if (/\b(buoc\s*[1-6]|sang buoc\s*[1-6]|ve buoc\s*[1-6])\b/.test(normalizedText)) {
    detectedIntents.push('GO_TO_STEP')
  }

  // Questions / Consultation MUST NOT trigger unintended selections
  if (isQuestion) {
    if (/\b(gia|bao nhieu|chi phi|bao gia|phi)\b/.test(normalizedText)) {
      detectedIntents.push('ASK_PRICE')
    } else if (/\b(so sanh|khac nhau|hay hon)\b/.test(normalizedText)) {
      detectedIntents.push('COMPARE_OPTIONS')
    } else if (/\b(ranh|co san|kha dung|con trong|lich trong)\b/.test(normalizedText)) {
      detectedIntents.push('CHECK_AVAILABILITY')
    } else if (/\b(nen chon|goi y|tu van|phu hop|tot khong)\b/.test(normalizedText)) {
      detectedIntents.push('ASK_RECOMMENDATION')
    } else if (/\b(quy dinh|dieu kien|7 ngay|phap ly|vung cam bay|thoi tiet)\b/.test(normalizedText)) {
      detectedIntents.push('ASK_BUSINESS_RULE')
    } else {
      detectedIntents.push('ASK_SERVICE')
    }
  } else {
    // Non-question actionable intents
    const hasChangeCue =
      SELF_CORRECTION_SPLIT_RE.test(normalizedText) ||
      /(?<!theo\s)\b(doi lai|doi sang|doi tu|doi ve|doi thanh|thay doi|chon lai)\b/.test(normalizedText)
    const hasClearCue = /\b(xoa|bo|huy chon|bo chon)\b/.test(normalizedText)
    const hasAppendDesc = /\b(them mo ta|bo sung mo ta)\b/.test(normalizedText)
    const hasReplaceDesc = /\b(mo ta la|mo ta:|thay mo ta|doi mo ta)\b/.test(normalizedText)
    const hasLocation =
      /\b(dia diem|dia chi|khu vuc bay|tim vi tri|vi tri|o quan|tai quan|o phuong|tai phuong|tp hcm|ho chi minh|ha noi|da nang|binh duong|dong nai)\b/.test(
        normalizedText,
      )
    const hasSchedule =
      !/\bhinh\s+chu\s+nhat\b/.test(normalizedText) &&
      /\b(ngay mai|ngay kia|tuan sau|thu [2-7]|chu nhat|buoi sang|buoi chieu|\d{1,2}\s*gio|\d{1,2}\/\d{1,2})\b/.test(normalizedText)
    const hasServiceOrDronePositive = positiveMatches.some(
      (m) => m.entry.category === 'service' || m.entry.category === 'drone',
    )

    if (hasNegatedSubmit) {
      detectedIntents.push('REJECT')
    } else if (hasSubmitIntent) {
      detectedIntents.push('CONFIRM')
    }

    if (hasAppendDesc) {
      detectedIntents.push('APPEND_DESCRIPTION')
    } else if (hasReplaceDesc) {
      detectedIntents.push('REPLACE_DESCRIPTION')
    } else {
      if (hasClearCue && /\b(mo ta)\b/.test(normalizedText)) {
        detectedIntents.push('CLEAR_FIELD')
      } else if (hasClearCue && (negatedEntities.length > 0 || /\b(bo cai vua chon|bo dich vu)\b/.test(normalizedText))) {
        detectedIntents.push('DESELECT_OPTION')
      }

      if (
        (hasChangeCue && (hasServiceOrDronePositive || resolvedReference)) ||
        resolvedReference?.kind === 'previous'
      ) {
        detectedIntents.push('CHANGE_OPTION')
      } else if (hasServiceOrDronePositive && !hasNegatedSubmit) {
        detectedIntents.push('SELECT_OPTION')
      } else if (resolvedReference && /\b(chon|lay|dung)\b/.test(normalizedText)) {
        detectedIntents.push('SELECT_OPTION')
      }

      if (hasLocation) detectedIntents.push('FILL_FIELD')
      if (hasSchedule) {
        if (!detectedIntents.includes('FILL_FIELD')) detectedIntents.push('FILL_FIELD')
        else detectedIntents.push('UPDATE_FIELD')
      }
    }

    if (detectedIntents.length === 0) {
      if (CONFIRM_RE.test(normalizedText)) detectedIntents.push('CONFIRM')
      else if (REJECT_RE.test(normalizedText) || (NEGATION_PREFIX_RE.test(normalizedText) && negatedEntities.length > 0)) {
        detectedIntents.push('DESELECT_OPTION')
      }
    }
  }

  // Determine primary intent (multi-action if >=2 distinct actionable intents)
  const uniqueIntents = Array.from(new Set(detectedIntents))
  let primaryIntent: V10Intent = uniqueIntents[0] ?? 'AMBIGUOUS_REQUEST'
  if (uniqueIntents.length >= 2 && !isQuestion) {
    primaryIntent = 'MULTI_ACTION'
  }

  // Layer 9: Calibrated confidence & safety decisioning
  const topMatchConfidence = positiveMatches.reduce((max, m) => Math.max(max, m.confidence), 0)
  const intentConfidence =
    primaryIntent === 'AMBIGUOUS_REQUEST'
      ? 0.35
      : topMatchConfidence > 0
        ? Math.max(0.84, topMatchConfidence)
        : 0.85

  const isConsultationOnly =
    isQuestion ||
    ['ASK_PRICE', 'ASK_SERVICE', 'ASK_RECOMMENDATION', 'COMPARE_OPTIONS', 'CHECK_AVAILABILITY', 'ASK_BUSINESS_RULE', 'OUT_OF_SCOPE'].includes(
      primaryIntent,
    )

  const requiresConfirmation =
    primaryIntent === 'CONFIRM' ||
    primaryIntent === 'RESTART_WORKFLOW' ||
    (hasSubmitIntent && !hasNegatedSubmit)

  // Ambiguous reference without resolvable target -> clarify instead of guessing
  const unresolvedAmbiguousRef =
    /\b(cai do|cai nay|cho do|cai kia)\b/.test(normalizedText) &&
    !resolvedReference?.resolvedCanonical &&
    positiveMatches.length === 0 &&
    !isQuestion

  const shouldAskClarification =
    unresolvedAmbiguousRef ||
    (primaryIntent === 'AMBIGUOUS_REQUEST' && originalText.length > 0) ||
    (intentConfidence < 0.72 && !isConsultationOnly)

  const shouldExecuteUiAction =
    !isConsultationOnly &&
    !shouldAskClarification &&
    !hasNegatedSubmit &&
    context.workflow === 'create_order' &&
    primaryIntent !== 'AMBIGUOUS_REQUEST' &&
    primaryIntent !== 'WAIT' &&
    primaryIntent !== 'INTERRUPT'

  let clarificationPrompt: string | undefined
  if (shouldAskClarification) {
    clarificationPrompt = unresolvedAmbiguousRef
      ? 'Bạn muốn chọn hoặc sửa mục nào cụ thể? (Ví dụ: dịch vụ, lịch bay, địa điểm hay mô tả)'
      : 'Mình chưa nghe rõ yêu cầu này, bạn nói rõ hơn giúp mình nhé?'
  }

  // Build normalized command for downstream V9/V3/V5 action agent
  let normalizedCommandForAgent = originalText
  if (resolvedReference?.resolvedCanonical && /\b(cai dau tien|cai thu hai|cai thu ba|cai thu tu|cai luc nay|cai cu)\b/.test(normalizedText)) {
    normalizedCommandForAgent = `Chọn ${resolvedReference.resolvedCanonical}`
  }

  return {
    originalText,
    normalizedText,
    phoneticNormalizedText,
    intent: primaryIntent,
    secondaryIntents: uniqueIntents.slice(1),
    confidence: intentConfidence,
    matches,
    negatedEntities,
    resolvedReference,
    shouldExecuteUiAction,
    shouldAskClarification,
    clarificationPrompt,
    requiresConfirmation,
    isInterruptOrWait: false,
    preserveUnrelatedFields,
    normalizedCommandForAgent,
  }
}

/**
 * Idempotency & deduplication guard for streaming partial/final transcripts.
 * Prevents duplicate execution from repeated WebSocket events or AI self-echo.
 */
export class VoiceActionIdempotencyGuard {
  private readonly executedIds = new Map<string, number>()
  private readonly executedTexts = new Map<string, number>()
  private readonly recentTts: Array<{ norm: string; ts: number }> = []
  private readonly ttlMs: number

  constructor(ttlMs = 6000) {
    this.ttlMs = ttlMs
  }

  recordAssistantSpeech(text: string): void {
    const norm = normalizeVietnamese(text)
    if (!norm) return
    const now = Date.now()
    this.recentTts.push({ norm, ts: now })
    while (this.recentTts.length > 10) this.recentTts.shift()
  }

  isSelfEcho(transcript: string): boolean {
    const norm = normalizeVietnamese(transcript)
    if (!norm || norm.length < 4) return false
    const wordCount = norm.split(/\s+/).filter(Boolean).length
    const now = Date.now()
    for (const item of this.recentTts) {
      if (now - item.ts > 12_000) continue
      // Short user answers/options (e.g. "Không cần", "Tiếp theo", "Giám sát công trình", "Hình chữ nhật")
      // frequently repeat words from MiMi's prompt — NEVER treat short replies (< 5 words or < 24 chars) as mic self-echo!
      const isLongSubstringEcho = wordCount >= 5 && norm.length >= 24 && item.norm.includes(norm)
      const isNearFullSentenceEcho = wordCount >= 4 && diceSimilarity(norm, item.norm) >= 0.78
      if (isLongSubstringEcho || isNearFullSentenceEcho) {
        return true
      }
    }
    return false
  }

  shouldAcceptFinalUtterance(utteranceId: string | undefined, transcript: string): boolean {
    const now = Date.now()
    this.prune(now)
    const isTypedInput = Boolean(utteranceId && utteranceId.startsWith('text-'))
    if (!isTypedInput && this.isSelfEcho(transcript)) return false
    if (utteranceId && this.executedIds.has(utteranceId)) return false
    const norm = normalizeVietnamese(transcript)
    if (!norm) return false
    const lastTs = this.executedTexts.get(norm)
    if (lastTs && now - lastTs < this.ttlMs) return false
    if (utteranceId) this.executedIds.set(utteranceId, now)
    this.executedTexts.set(norm, now)
    return true
  }

  private prune(now: number): void {
    for (const [k, ts] of this.executedIds) {
      if (now - ts > this.ttlMs * 2) this.executedIds.delete(k)
    }
    for (const [k, ts] of this.executedTexts) {
      if (now - ts > this.ttlMs * 2) this.executedTexts.delete(k)
    }
  }
}
