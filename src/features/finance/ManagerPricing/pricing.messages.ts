import { defineMessages } from '../../../shared/i18n'

export const pricingMessages = defineMessages({
  vi: {
    reviewRejectionReason: 'Lý do từ chối',
    reviewCurrentRequest: 'Yêu cầu đang xem xét',
    reviewDuplicateIntro: 'Liên kết yêu cầu với checklist đã bao gồm nội dung này.',
    reviewRejectedIntro: 'Ghi rõ lý do không thể thực hiện yêu cầu này.',
    reviewOptional: 'Không bắt buộc',
    reviewCustomerVisibility: 'Hiển thị cho khách hàng trong báo giá.',
    reviewDuplicateReasonPlaceholder: 'Giải thích thêm về nội dung đã được bao gồm…',
    reviewRejectedReasonPlaceholder: 'Nhập lý do từ chối để khách hàng hiểu rõ…',
    reviewEdit: 'Chỉnh sửa phân loại',
    reviewOriginalUnknown: 'Chưa xác định checklist gốc',
    duplicateTargetInvalid: 'Chọn checklist gốc đã được chấp thuận trong cùng phiên bản đơn hàng.',
    duplicateOriginalReferenced: 'Checklist này đang được chọn làm mục gốc. Hãy phân loại lại các yêu cầu trùng lặp liên quan trước.',
    reviewReason: 'Lý do gửi khách hàng',
    reviewOriginal: 'Checklist gốc đã bao gồm yêu cầu này',
    reviewSelectOriginal: 'Chọn checklist gốc',
    reviewConfirm: 'Lưu phân loại',
    reviewCancel: 'Hủy',
    reviewExcluded: 'Không tính phí, không phân công riêng.',
    reviewDuplicateOf: (name: string) => `Trùng lặp với: ${name}`,
    reviewRejectedReason: (reason: string) => `Từ chối: ${reason}`,
    reviewDecisions: 'Yêu cầu không thực hiện riêng',
    reviewDuplicateHint: 'Chọn checklist có nội dung trùng với yêu cầu này. Không đối chiếu loại hoặc số lượng ảnh/video khi phân loại trùng lặp.',
    correctionRequested: 'Đã yêu cầu khách hàng chỉnh sửa hạng mục bị từ chối.',
    correctionRequired:
      'Có hạng mục bị từ chối. Khách hàng cần sửa hoặc bỏ hạng mục rồi gửi duyệt lại; nếu không đồng ý, khách có thể hủy đơn.',
    sendCorrectionRequest: 'Gửi yêu cầu khách chỉnh sửa',
    workDetails: 'Hướng dẫn',
    statusAdditional: 'Tính phí bổ sung',
    statusDuplicate: 'Trùng lặp',
    statusRejected: 'Từ chối',
    errReviewInvalid:
      'Danh sách yêu cầu chưa được xem xét đầy đủ. Hãy phân loại tất cả nội dung trước khi duyệt báo giá.',
    errStalePolicy:
      'Chính sách giá vừa được cập nhật. Giá trên màn hình đã được tải lại, vui lòng kiểm tra rồi duyệt lại.',
    errStaleRevision:
      'Báo giá đã được cập nhật ở nơi khác. Vui lòng tải lại dữ liệu.',
    errReasonRequired: (min: number) =>
      `Lý do điều chỉnh giá cần ít nhất ${min} ký tự.`,
    errSelfApproval: 'Người đề xuất không thể tự phê duyệt điều chỉnh giá.',
    errOverrideExceeds: 'Mức điều chỉnh vượt quá giới hạn cho phép.',
    errBelowMinimum: 'Giá sau điều chỉnh thấp hơn mức giá sàn cho phép.',
    errZeroPrice: 'Giá báo không được bằng 0.',
    errUnapprovedPricing: 'Điều chỉnh giá chưa được phê duyệt.',
    errQuoteNotCurrent: 'Báo giá này không còn là phiên bản hiện hành.',
    errConcurrent: 'Dữ liệu vừa được cập nhật. Vui lòng tải lại và thử lại.',
    errReviewIncomplete: (detail: string) =>
      `Đơn chưa đủ điều kiện duyệt${detail ? `: ${detail}` : '.'}`,
    errPricingInvalid: (detail: string) =>
      `Dữ liệu giá không hợp lệ${detail ? `: ${detail}` : '.'}`,
    errGeneric: (detail: string, code: string) =>
      `Không thể xử lý yêu cầu định giá${
        detail ? `: ${detail}` : ''
      }${code ? ` (${code})` : ''}. Vui lòng thử lại.`,
    errFallback: 'Không thể xử lý yêu cầu. Vui lòng thử lại.',

    reasonMissing: 'Vui lòng nhập lý do điều chỉnh giá.',
    reasonTooShort: (min: number, length: number) =>
      `Lý do điều chỉnh cần ít nhất ${min} ký tự (hiện có ${length}).`,
    outOfRangeReasonMissing: (n: number) =>
      `Còn ${n} mục có giá ngoài khoảng đề nghị chưa có lý do đủ rõ.`,
    pendingCustom: (n: number) =>
      `Còn ${n} hạng mục của khách hàng chưa được phân loại.`,
    zeroTotalBlocked:
      'Tổng báo giá phải lớn hơn 0 đ. Hãy kiểm tra lại đơn giá hoặc từ chối đơn nếu tất cả hạng mục đều không thực hiện được.',
    approveSuccess:
      'Duyệt báo giá thành công. Báo giá đã sẵn sàng để khách hàng chấp nhận.',
    filterAll: 'Tất cả',
    filterPending: 'Chưa xem xét',
    filterReviewed: 'Đã xem xét',
    filterAdditional: 'Có phụ phí',

    summaryAria: 'Tóm tắt báo giá',
    summaryTitle: 'Tóm tắt báo giá',
    systemPriceSourceHint:
      'Giá Base Checklist được Backend tính từ giá gốc và diện tích tiêu chuẩn do ADMIN cấu hình.',
    policyVersion: 'Chính sách giá v',
    systemPrice: 'Giá hệ thống',
    adjustment: 'Điều chỉnh',
    quoteTotal: 'Tổng báo giá',
    remainingToReview: (n: number) =>
      `Còn ${n} nội dung cần xem xét trước khi duyệt.`,
    adjustmentReasonLabel: 'Lý do điều chỉnh giá',
    adjustmentReasonHint: (min: number) => ` (bắt buộc, ít nhất ${min} ký tự)`,
    adjustmentReasonOptionalHint: ' (không bắt buộc)',
    reasonCounter: (length: number, min: number) =>
      `${length}/${min} ký tự tối thiểu`,
    quoteNoteLabel: 'Ghi chú báo giá (tùy chọn)',
    quoteNotePlaceholder: 'Thêm ghi chú cho báo giá...',
    approveTitlePending:
      'Phân loại các hạng mục trước khi duyệt báo giá',
    approveTitleOutOfRange: 'Ghi lý do cho giá ngoài khoảng đề nghị',
    approved: 'Đã duyệt thành công',
    approve: 'Gửi báo giá',

    reviewTitle: 'Xem xét hạng mục & báo giá',
    reviewSubtitle: 'Phân loại hạng mục theo từng đối tượng để chốt báo giá.',
    reviewedProgress: (reviewed: number, total: number) =>
      `${reviewed}/${total} nội dung đã xem xét`,
    filterGroupAria: 'Lọc nội dung',
    colContent: 'Hạng mục',
    colPricing: 'Cách tính giá',
    colSurcharge: 'Phụ phí',
    colStatus: 'Trạng thái',
    colNote: 'Ghi chú',
    objectGroupFallback: 'Hạng mục chung',
    objectGroupSummary: (count: number, reviewed: number) =>
      `${count} hạng mục · ${reviewed}/${count} đã xem xét`,
    emptyFilter: 'Không có hạng mục nào khớp bộ lọc hiện tại.',

    differenceLabel: 'Chênh lệch: ',
    outsideRange: 'Ngoài khoảng đề nghị: ',
    allowedRange: 'Khoảng đề nghị: ',

    loadingPricing: 'Đang tải thông tin giá...',
    loadingQuote: 'Đang tải báo giá...',

    breakdownAria: 'Chi tiết giá hệ thống',
    breakdownTitle: (count: number) => `Chi tiết giá hệ thống · ${count} dòng`,
    breakdownFallbackName: 'Nội dung',
    breakdownOrderLevel: 'Theo đơn hàng',

    sourceSuggested: 'Từ gợi ý',
    sourceCustom: 'Hạng mục tự tạo',
    customerRequestLabel: 'Yêu cầu khách',
    customerExpectedLabel: 'Tiêu chí đạt',
    requestDetailsShow: 'Chi tiết',
    requestDetailsHide: 'Thu gọn',
    customerRequested: (images: number, videos: number) =>
      [images > 0 ? `${images} ảnh` : '', videos > 0 ? `${videos} video` : '']
        .filter(Boolean)
        .join(' · ') || '0 ảnh',
    includedInPackage: 'Trong gói',
    classify: 'Phân loại',
    pending: 'Chưa xem xét',
    systemPriceInline: 'Giá hệ thống: ',
    approvedPriceLabel: 'Giá duyệt',
    moneyRoundingHint: 'Giá nhập hoặc chỉnh sửa sẽ làm tròn đến 1.000 VND.',
    priceRangeReasonLabel: (min: number) =>
      `Lý do không theo khoảng giá hệ thống đề nghị (ít nhất ${min} ký tự)`,
    priceRangeReasonPlaceholder:
      'Giải thích vì sao giá này cần nằm ngoài khoảng hệ thống đề nghị…',
    badgeAuto: 'Tự tính',
    badgeAwaitingPrice: 'Chờ duyệt giá',
    badgeReviewed: 'Đã xem xét',
    noteAria: (content: string) => `Ghi chú: ${content}`,
    managerNote: 'Ghi chú của quản lý',
    notePlaceholderPending: 'Phân loại nội dung trước',
    notePlaceholderReason: 'Lý do hoặc phạm vi xử lý',
    rejectionReason: 'Lý do từ chối',
    rejectionReasonRequired:
      'Vui lòng nhập lý do từ chối trước khi lưu quyết định.',
  },
  en: {
    reviewRejectionReason: 'Rejection reason',
    reviewCurrentRequest: 'Request under review',
    reviewDuplicateIntro: 'Link this request to the checklist that already covers it.',
    reviewRejectedIntro: 'Explain why this request cannot be fulfilled.',
    reviewOptional: 'Optional',
    reviewCustomerVisibility: 'Shown to the customer in the quote.',
    reviewDuplicateReasonPlaceholder: 'Explain what is already covered…',
    reviewRejectedReasonPlaceholder: 'Enter a clear reason for the customer…',
    reviewEdit: 'Edit classification',
    reviewOriginalUnknown: 'Original checklist not specified',
    duplicateTargetInvalid: 'Choose an accepted original checklist in the same order revision.',
    duplicateOriginalReferenced: 'Other duplicate requests reference this checklist. Reclassify those requests first.',
    reviewReason: 'Reason shown to the customer',
    reviewOriginal: 'Original checklist covering this request',
    reviewSelectOriginal: 'Select original checklist',
    reviewConfirm: 'Save classification',
    reviewCancel: 'Cancel',
    reviewExcluded: 'No separate charge or mission assignment.',
    reviewDuplicateOf: (name: string) => `Duplicate of: ${name}`,
    reviewRejectedReason: (reason: string) => `Rejected: ${reason}`,
    reviewDecisions: 'Requests not performed separately',
    reviewDuplicateHint: 'Select the checklist with duplicated content. Media types and quantities do not determine duplication.',
    correctionRequested:
      'The customer has been asked to revise the rejected checklist.',
    correctionRequired:
      'Some checklist items were rejected. The customer must revise or remove them and resubmit, or cancel the order if they disagree.',
    sendCorrectionRequest: 'Request customer correction',
    workDetails: 'Guidance',
    statusAdditional: 'Charge as extra',
    statusDuplicate: 'Duplicate',
    statusRejected: 'Rejected',
    errReviewInvalid:
      'The request list has not been fully reviewed. Classify every item before approving the quote.',
    errStalePolicy:
      'The pricing policy was just updated. The prices on screen have been reloaded; please check them and approve again.',
    errStaleRevision:
      'The quote was updated elsewhere. Please reload the data.',
    errReasonRequired: (min: number) =>
      `The price adjustment reason must be at least ${min} characters.`,
    errSelfApproval: 'The proposer cannot approve their own price adjustment.',
    errOverrideExceeds: 'The adjustment exceeds the allowed limit.',
    errBelowMinimum: 'The adjusted price is below the allowed minimum.',
    errZeroPrice: 'The quoted price cannot be 0.',
    errUnapprovedPricing: 'The price adjustment has not been approved.',
    errQuoteNotCurrent: 'This quote is no longer the current version.',
    errConcurrent: 'The data was just updated. Please reload and try again.',
    errReviewIncomplete: (detail: string) =>
      `The order is not ready for approval${detail ? `: ${detail}` : '.'}`,
    errPricingInvalid: (detail: string) =>
      `Invalid pricing data${detail ? `: ${detail}` : '.'}`,
    errGeneric: (detail: string, code: string) =>
      `Could not process the pricing request${
        detail ? `: ${detail}` : ''
      }${code ? ` (${code})` : ''}. Please try again.`,
    errFallback: 'Could not process the request. Please try again.',

    reasonMissing: 'Please enter the price adjustment reason.',
    reasonTooShort: (min: number, length: number) =>
      `The adjustment reason must be at least ${min} characters (currently ${length}).`,
    outOfRangeReasonMissing: (n: number) =>
      `${n} item(s) outside the suggested range still need a reason.`,
    pendingCustom: (n: number) =>
      `${n} additional customer request(s) have not been classified yet.`,
    zeroTotalBlocked:
      'Quote total must be greater than 0 VND. Review item prices or reject the order if all items are excluded.',
    approveSuccess:
      'Quote approved successfully. It is ready for the customer to accept.',
    filterAll: 'All',
    filterPending: 'Not reviewed',
    filterReviewed: 'Reviewed',
    filterAdditional: 'Surcharged',

    summaryAria: 'Quote summary',
    summaryTitle: 'Quote summary',
    systemPriceSourceHint:
      'System prices use the Base Checklist price and standard area configured by ADMIN.',
    policyVersion: 'Pricing policy v',
    systemPrice: 'System price',
    adjustment: 'Adjustment',
    quoteTotal: 'Quote total',
    remainingToReview: (n: number) =>
      `${n} item(s) still need review before approval.`,
    adjustmentReasonLabel: 'Price adjustment reason',
    adjustmentReasonHint: (min: number) =>
      `(required, at least ${min} characters)`,
    adjustmentReasonOptionalHint: ' (optional)',
    reasonCounter: (length: number, min: number) =>
      `${length}/${min} minimum characters`,
    quoteNoteLabel: 'Quote note (optional)',
    quoteNotePlaceholder: 'Add a note to the quote...',
    approveTitlePending:
      'Classify the additional requests before approving the quote',
    approveTitleOutOfRange: 'Explain prices outside the suggested range',
    approved: 'Approved successfully',
    approve: 'Send quote',

    reviewTitle: 'Review items & quote',
    reviewSubtitle: 'Classify items by monitoring object to finalize the quote.',
    reviewedProgress: (reviewed: number, total: number) =>
      `${reviewed}/${total} items reviewed`,
    filterGroupAria: 'Filter items',
    colContent: 'Item',
    colPricing: 'Pricing method',
    colSurcharge: 'Surcharge',
    colStatus: 'Status',
    colNote: 'Note',
    objectGroupFallback: 'General items',
    objectGroupSummary: (count: number, reviewed: number) =>
      `${count} items · ${reviewed}/${count} reviewed`,
    emptyFilter: 'No items match the current filter.',

    differenceLabel: 'Difference: ',
    outsideRange: 'Outside suggested range: ',
    allowedRange: 'Suggested range: ',

    loadingPricing: 'Loading pricing information...',
    loadingQuote: 'Loading quote...',

    breakdownAria: 'System price breakdown',
    breakdownTitle: (count: number) => `System price details · ${count} lines`,
    breakdownFallbackName: 'Item',
    breakdownOrderLevel: 'Order level',

    sourceSuggested: 'From service',
    sourceCustom: 'Customer custom',
    customerRequestLabel: 'Customer request',
    customerExpectedLabel: 'Acceptance',
    requestDetailsShow: 'Details',
    requestDetailsHide: 'Collapse',
    customerRequested: (images: number, videos: number) =>
      [
        images > 0 ? `${images} photo(s)` : '',
        videos > 0 ? `${videos} video(s)` : '',
      ]
        .filter(Boolean)
        .join(' · ') || '0 photo(s)',
    includedInPackage: 'Included',
    classify: 'Classify',
    pending: 'Not reviewed',
    systemPriceInline: 'System price: ',
    approvedPriceLabel: 'Approved price',
    moneyRoundingHint:
      'Entered or edited prices round to the nearest 1,000 VND.',
    priceRangeReasonLabel: (min: number) =>
      `Reason for going outside the system range (at least ${min} characters)`,
    priceRangeReasonPlaceholder:
      'Explain why this price needs to be outside the system suggested range…',
    badgeAuto: 'Auto',
    badgeAwaitingPrice: 'Awaiting price approval',
    badgeReviewed: 'Reviewed',
    noteAria: (content: string) => `Note: ${content}`,
    managerNote: 'Manager note',
    notePlaceholderPending: 'Classify the item first',
    notePlaceholderReason: 'Reason or handling scope',
    rejectionReason: 'Rejection reason',
    rejectionReasonRequired:
      'Enter a rejection reason before saving this decision.',
  },
})
