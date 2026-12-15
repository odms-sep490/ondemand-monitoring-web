import type { Language } from '../../../shared/i18n'

export const deliverySuggestionMessages = {
  en: {
    request: 'Get image suggestions',
    starting: 'Preparing quality checks…',
    apply: 'Apply suggested images to draft',
    applyHint:
      'Applying replaces the images in your draft and keeps the selected videos.',
    count: (suggested: number, required: number) =>
      `${suggested} of ${required} required images suggested`,
    qualityHint:
      'Image quality is checked automatically for this checklist. You can review the images and select eligible evidence manually.',
    error:
      'Could not load image suggestions. You can still select evidence manually.',
    stale:
      'The suggestion no longer matches this checklist. Get a new suggestion before applying.',
    unknownReason: 'Additional suggestion details are unavailable.',
    recommendations: {
      SUGGESTED: 'Suggested',
      RESERVE: 'Reserve',
      REVIEW: 'Review needed',
    },
    reasons: {
      HUMAN_QUALITY_PASS: 'Passed human quality review',
      TECHNICAL_CHECKS_PASS: 'Passed technical checks',
      SIMILAR_TO_SUGGESTED_IMAGE: 'Similar to a suggested image',
      SIMILAR_IMAGE_TO_MEET_MINIMUM:
        'Similar image included to meet the required count; review the shooting angle',
      QUALITY_REVIEW_REQUIRED: 'Quality review required',
      QUALITY_NOT_CHECKED: 'Quality not checked',
      QUALITY_CHECKS_PENDING: 'Checking image quality in the background. Suggestions update automatically when checks finish.',
      QUALITY_CHECK_RATE_LIMIT: 'The image check queue is busy. Try again later.',
      QUALITY_CHECK_IMAGE_TOO_LARGE: 'Some images exceed the quality check size limit. Review and select them manually.',
      QUALITY_CHECK_FAILED: 'Some image checks failed. Request suggestions again to retry, or select evidence manually.',
      QUALITY_CHECK_UNAVAILABLE: 'Image quality checking is unavailable. Check the worker configuration and try again.',
      INSUFFICIENT_RECOMMENDABLE_IMAGES:
        'Too few images qualify for a suggestion.',
    },
  },
  vi: {
    request: 'Lấy gợi ý ảnh',
    starting: 'Đang chuẩn bị kiểm tra ảnh…',
    apply: 'Áp dụng ảnh gợi ý vào bản nháp',
    applyHint: 'Áp dụng sẽ thay ảnh trong bản nháp và giữ các video đã chọn.',
    count: (suggested: number, required: number) =>
      `Đã gợi ý ${suggested}/${required} ảnh cần bàn giao`,
    qualityHint:
      'Hệ thống tự kiểm tra chất lượng ảnh của checklist này. Bạn có thể xem lại ảnh và tự chọn bằng chứng đủ điều kiện.',
    error: 'Không tải được gợi ý ảnh. Bạn vẫn có thể tự chọn bằng chứng.',
    stale:
      'Gợi ý không còn khớp với checklist. Hãy lấy gợi ý mới trước khi áp dụng.',
    unknownReason: 'Không có thông tin chi tiết bổ sung về gợi ý.',
    recommendations: {
      SUGGESTED: 'Gợi ý',
      RESERVE: 'Đề xuất dự phòng',
      REVIEW: 'Đề xuất xem xét',
    },
    reasons: {
      HUMAN_QUALITY_PASS: 'Đã đạt đánh giá chất lượng thủ công',
      TECHNICAL_CHECKS_PASS: 'Đã đạt kiểm tra kỹ thuật',
      SIMILAR_TO_SUGGESTED_IMAGE: 'Tương tự ảnh đã được gợi ý',
      SIMILAR_IMAGE_TO_MEET_MINIMUM:
        'Bổ sung ảnh tương tự để đủ số lượng; cần kiểm tra góc chụp',
      QUALITY_REVIEW_REQUIRED: 'Cần đánh giá chất lượng',
      QUALITY_NOT_CHECKED: 'Chưa kiểm tra chất lượng',
      QUALITY_CHECKS_PENDING: 'Đang kiểm tra chất lượng ảnh ngầm. Gợi ý sẽ tự cập nhật khi kiểm tra xong.',
      QUALITY_CHECK_RATE_LIMIT: 'Hàng đợi kiểm tra ảnh đang đầy. Vui lòng thử lại sau.',
      QUALITY_CHECK_IMAGE_TOO_LARGE: 'Một số ảnh vượt giới hạn dung lượng kiểm tra. Hãy xem và chọn thủ công.',
      QUALITY_CHECK_FAILED: 'Một số ảnh chưa kiểm tra được. Lấy gợi ý lại để thử lại hoặc tự chọn bằng chứng.',
      QUALITY_CHECK_UNAVAILABLE: 'Chưa kết nối được bộ kiểm tra chất lượng ảnh. Kiểm tra cấu hình worker rồi thử lại.',
      INSUFFICIENT_RECOMMENDABLE_IMAGES: 'Chưa đủ ảnh đáp ứng tiêu chí gợi ý.',
    },
  },
} as const

export function suggestionReason(lang: Language, code: string) {
  const messages = deliverySuggestionMessages[lang]
  return Object.hasOwn(messages.reasons, code)
    ? messages.reasons[code as keyof typeof messages.reasons]
    : messages.unknownReason
}
