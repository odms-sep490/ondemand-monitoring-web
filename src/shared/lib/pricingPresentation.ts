import { getLanguage } from '../i18n'

const descriptions: Record<string, string> = {
  'Default pricing policy': 'Chính sách giá mặc định',
  'Distance up to 5 km': 'Quãng đường đến 5 km',
  'Distance surcharge 5-20 km': 'Phụ phí quãng đường từ 5 đến 20 km',
  'Distance surcharge 20-50 km': 'Phụ phí quãng đường từ 20 đến 50 km',
  'Long-distance resource estimate': 'Chi phí nguồn lực cho quãng đường dài',
  'Distance above 100 km requires assessment':
    'Quãng đường trên 100 km cần đánh giá riêng',
  'Area up to 10 ha': 'Diện tích đến 10 ha',
  'Area surcharge per 10 ha': 'Phụ phí theo mỗi 10 ha',
  'Large-area surcharge per 10 ha': 'Phụ phí diện tích lớn theo mỗi 10 ha',
  'Area above 200 ha requires assessment':
    'Diện tích trên 200 ha cần đánh giá riêng',
  'Basic checklist': 'Hạng mục cơ bản',
  'Medium checklist': 'Hạng mục độ khó trung bình',
  'Hard checklist': 'Hạng mục khó',
  'Very hard checklist': 'Hạng mục rất khó',
  'Requested video output': 'Video bàn giao',
  'Video theo yêu cầu': 'Video bàn giao',
  'Requested PDF report': 'Báo cáo PDF theo yêu cầu',
  'Requested orthomosaic': 'Ảnh trực giao ghép theo yêu cầu',
  'Requested 3D model': 'Mô hình 3D theo yêu cầu',
  'High-resolution images per 10 requested': 'Mỗi 10 ảnh độ phân giải cao',
  '4K video per requested clip': 'Mỗi video 4K theo yêu cầu',
  'Thermal output': 'Dữ liệu ảnh nhiệt',
  'Multispectral output': 'Dữ liệu đa phổ',
  'Base custom operation assessment': 'Chi phí cơ sở cho công việc tùy chỉnh',
  'Round checklist total to nearest 1,000 VND': 'Làm tròn tổng giá checklist đến 1.000 VND',
  'Custom work assessment': 'Đánh giá công việc tùy chỉnh',
  'Pilot resource': 'Nhân sự điều khiển',
  'Drone resource': 'Thiết bị bay',
  'Battery resource': 'Pin thiết bị bay',
  'Flat terrain': 'Địa hình bằng phẳng',
  'Mountain terrain adjustment': 'Điều chỉnh do địa hình đồi núi',
  'High-rise terrain adjustment': 'Điều chỉnh do khu vực nhà cao tầng',
  'Dam/reservoir terrain adjustment': 'Điều chỉnh do khu vực đập hoặc hồ chứa',
  'Hard-to-access terrain adjustment': 'Điều chỉnh do khu vực khó tiếp cận',
  'Urgent operation': 'Yêu cầu thực hiện khẩn cấp',
  'Permit/special operation estimate':
    'Chi phí giấy phép hoặc vận hành đặc biệt',
}

const labels: Record<string, string> = {
  PACKAGE: 'Gói dịch vụ',
  DISTANCE: 'Quãng đường',
  AREA: 'Diện tích',
  ALTITUDE: 'Độ cao',
  CHECKLIST: 'Hạng mục công việc',
  OUTPUT: 'Sản phẩm bàn giao',
  RESOURCE: 'Nguồn lực',
  TERRAIN: 'Địa hình',
  CONDITION: 'Điều kiện thực hiện',
  PERMIT: 'Giấy phép',
  DISCOUNT: 'Giảm giá',
  MANAGER_ADJUSTMENT: 'Điều chỉnh của quản lý',
  FIXED: 'Giá cố định',
  PERCENT_OF_BASE: 'Theo phần trăm',
  PER_UNIT: 'Theo đơn vị',
  PER_BLOCK: 'Theo khối',
  TIERED_BLOCK: 'Theo bậc',
  MULTIPLIER: 'Theo hệ số',
  RESOURCE_BASED: 'Theo nguồn lực',
  ACTUAL_COST: 'Theo chi phí thực tế',
  MANUAL_QUOTE: 'Báo giá thủ công',
  DRAFT: 'Bản nháp',
  ACTIVE: 'Đang áp dụng',
  INACTIVE: 'Ngừng áp dụng',
  SUPERSEDED: 'Đã được thay thế',
  PENDING_REVIEW: 'Chờ xem xét',
  APPROVED: 'Đã phê duyệt',
  REJECTED: 'Đã từ chối',
  ACCEPTED_BY_CUSTOMER: 'Khách hàng đã chấp nhận',
  EXPIRED: 'Đã hết hạn',
  ISSUED: 'Đã phát hành',
  PARTIALLY_PAID: 'Đã thanh toán một phần',
  PAID: 'Đã thanh toán',
  OVERDUE: 'Quá hạn',
  CANCELLED: 'Đã hủy',
  REFUNDED: 'Đã hoàn tiền',
  BASIC: 'Cơ bản',
  MEDIUM: 'Trung bình',
  HARD: 'Khó',
  VERY_HARD: 'Rất khó',
  ZERO_PRICE: 'Giá bằng 0',
  HIGH_DISCOUNT: 'Mức giảm giá cao',
  BELOW_MINIMUM_PRICE: 'Thấp hơn giá sàn',
  CUSTOM_WORK_OVERRIDE: 'Điều chỉnh công việc tùy chỉnh',
  LARGE_MARKUP: 'Mức tăng giá cao',
  REPEATED_OVERRIDE: 'Điều chỉnh lặp lại nhiều lần',
  UP_TO_5: 'Đến 5',
  UP_TO_10: 'Đến 10',
  UP_TO_20: 'Đến 20',
  UP_TO_50: 'Đến 50',
  UP_TO_100: 'Đến 100',
  UP_TO_200: 'Đến 200',
  OVER_100: 'Trên 100 km',
  OVER_200: 'Trên 200 ha',
  VIDEO: 'Video',
  PDF_REPORT: 'Báo cáo PDF',
  ORTHOMOSAIC: 'Ảnh trực giao ghép',
  MODEL_3D: 'Mô hình 3D',
  HIGH_RESOLUTION_IMAGE: 'Ảnh độ phân giải cao',
  '4K_VIDEO': 'Video 4K',
  THERMAL: 'Ảnh nhiệt',
  MULTISPECTRAL: 'Ảnh đa phổ',
  CUSTOM_BASE: 'Chi phí cơ sở',
  PILOT: 'Nhân sự điều khiển',
  DRONE: 'Thiết bị bay',
  BATTERY: 'Pin',
  FLAT: 'Bằng phẳng',
  MOUNTAIN: 'Đồi núi',
  HIGH_RISE: 'Nhà cao tầng',
  DAM_RESERVOIR: 'Đập hoặc hồ chứa',
  HARD_TO_ACCESS: 'Khó tiếp cận',
  URGENT: 'Khẩn cấp',
  REQUIRED: 'Bắt buộc',
}

export function pricingLabel(value: string | null | undefined) {
  if (!value) return '—'
  return labels[value] ?? value.replaceAll('_', ' ').toLocaleLowerCase('vi-VN')
}

/** English display text for engine descriptions; unknown English text passes through. */
const descriptionsEn: Record<string, string> = {
  'Video theo yêu cầu': 'Requested video output',
  'Làm tròn tổng giá checklist đến 1.000 VND': 'Round checklist total to nearest 1,000 VND',
}

export function pricingDescription(value: string | null | undefined) {
  if (getLanguage() === 'en') {
    if (!value) return 'Pricing item'
    return descriptionsEn[value] ?? value
  }
  if (!value) return 'Nội dung tính giá'
  return descriptions[value] ?? value
}

export function pricingPolicyName(value: string) {
  return descriptions[value] ?? value
}

const quoteTypeLabels: Record<'vi' | 'en', Record<string, string>> = {
  vi: {
    DEPLOYMENT: 'Phí triển khai',
    ITEM_BASE: 'Giá cơ bản hạng mục',
    DIFFICULTY: 'Phụ phí độ khó',
    AREA: 'Diện tích',
    ALTITUDE: 'Chiều cao',
    MEDIA: 'Ảnh / video',
  },
  en: {
    DEPLOYMENT: 'Deployment fee',
    ITEM_BASE: 'Item base price',
    DIFFICULTY: 'Difficulty surcharge',
    AREA: 'Area',
    ALTITUDE: 'Height',
    MEDIA: 'Photos / video',
  },
}

/** vi/en label of a quote line `type`; unknown types fall back to the generic label so a new BE type never renders blank. */
export function quoteLineTypeLabel(type: string | null | undefined) {
  if (!type) return ''
  const lang = getLanguage() === 'en' ? 'en' : 'vi'
  return quoteTypeLabels[lang][type] ?? pricingLabel(type)
}

const ITEM_PREFIX = /^Hạng mục #(\d+) · /

/**
 * Item-based quote lines carry no `orderChecklistItemId`; the backend prefixes their description with
 * "Hạng mục #N · ". Returns that item index (null for order-level lines) and the text without the prefix.
 */
export function splitQuoteItemPrefix(description: string | null | undefined) {
  const text = description ?? ''
  const match = ITEM_PREFIX.exec(text)
  if (!match) return { itemIndex: null as number | null, text }
  return { itemIndex: Number(match[1]), text: text.slice(match[0].length) }
}
