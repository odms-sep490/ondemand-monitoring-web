import { defineMessages } from '../../../../shared/i18n'

export const checklistMessages = defineMessages({
  vi: {
    duplicateOriginalLabel: 'Trùng lặp với',
    reviewReasonLabel: 'Giải thích từ quản lý',
    reviewNoCharge: 'Không tính phí',
    reviewNoAssignment: 'Không phân công riêng',
    title: 'Nội dung giám sát',
    hint: 'Danh sách mặc định của dịch vụ được hiển thị bên dưới. Bạn có thể chỉnh sửa, bỏ mục không cần thiết hoặc thêm nội dung riêng; danh sách được chốt khi gửi yêu cầu.',
    compactHint: 'Chọn hạng mục cần làm; số ảnh/video có thể chỉnh khi sửa.',
    pricingNotice: 'Thay đổi danh sách có thể làm thay đổi chi phí dự kiến.',
    choose: 'Chọn dịch vụ để xem nội dung giám sát.',
    loading: 'Đang tải nội dung giám sát…',
    empty:
      'Dịch vụ chưa có nội dung giám sát mặc định. Bạn có thể bổ sung bên dưới.',
    none: 'Vui lòng chọn ít nhất một hạng mục giám sát hoặc thêm yêu cầu bổ sung.',
    add: 'Thêm nội dung',
    edit: 'Sửa',
    detailsLabel: 'Chi tiết',
    selectAll: (n: number) => `Chọn tất cả (${n})`,
    deselectAll: 'Bỏ chọn',
    viewLabel: 'Kiểu hiển thị',
    viewList: 'Dạng danh sách',
    viewGroup: 'Dạng nhóm',
    groupSelected: (n: number) => `Đã chọn (${n})`,
    groupUnselected: (n: number) => `Chưa chọn (${n})`,
    searchLabel: 'Tìm nội dung giám sát',
    searchPlaceholder: 'Tìm nội dung giám sát…',
    noMatch: 'Không có nội dung nào khớp.',
    editRow: (content: string) => `Sửa: ${content}`,
    showDetails: (content: string) => `Mở chi tiết: ${content}`,
    hideDetails: (content: string) => `Đóng chi tiết: ${content}`,
    showDetailsTitle: 'Mở chi tiết thực hiện',
    hideDetailsTitle: 'Thu gọn chi tiết',
    done: 'Xong',
    emptyContent: 'Chưa có nội dung',
    onDemandService: 'Dịch vụ theo yêu cầu',
    onDemandHint:
      'Giá của dịch vụ này sẽ được xem xét và báo giá sau khi quản lý duyệt yêu cầu.',
    priceDuplicate:
      'Không tính phí — yêu cầu đã được bao gồm trong dịch vụ hiện tại.',
    priceRejected: 'Yêu cầu bị từ chối',
    rejectionReason: (reason: string) => `Lý do từ chối: ${reason}`,
    reviewAccepted: 'Được chấp nhận',
    priceAdditional: 'Dịch vụ bổ sung:',
    pricePending: 'Đang chờ quản lý xem xét giá.',
    showMore: (n: number) => `Xem thêm ${n} nội dung`,
    showLess: 'Thu gọn',
    remove: 'Xóa nội dung bổ sung',
    removeDefault: 'Bỏ khỏi yêu cầu',
    restoreDefault: 'Thêm lại',
    select: (content: string) => `Chọn ${content}`,
    content: (n: number) => `Nội dung giám sát ${n}`,
    deliverableRequirements: 'Yêu cầu ảnh / video bàn giao',
    requestedQuantityHint:
      'Nhập tổng số ảnh/video bạn muốn nhận, đã gồm số lượng trong dịch vụ.',
    includedQuantityTitle: 'Đã bao gồm trong dịch vụ',
    extraQuantityTitle: 'Bổ sung ngoài định mức',
    mediaQuantity: (images: number, videos: number) =>
      [
        images > 0 ? `${images} ảnh` : null,
        videos > 0 ? `${videos} video` : null,
      ]
        .filter(Boolean)
        .join(' · ') || 'Không có',
    acceptanceFor: (quantity: string) =>
      `Điều kiện về số lượng khi nghiệm thu: bàn giao đủ ${quantity}.`,
    evidenceCountLabel: 'Số bằng chứng tối thiểu',
    evidenceTypeLabel: 'Loại bằng chứng',
    evidenceCount: (n: number) => `Số bằng chứng tối thiểu cho mục ${n}`,
    evidenceType: (n: number) => `Loại bằng chứng cho mục ${n}`,
    image: 'Ảnh',
    video: 'Video',
    imageAndVideo: 'Ảnh và video',
    imageOrVideo: 'Ảnh hoặc video (cũ)',
    minimumImagesLabel: 'Số ảnh tối thiểu',
    minimumVideosLabel: 'Số video tối thiểu',
    imageAndVideoSummary: (images: number, videos: number) =>
      `${images} ảnh + ${videos} video`,
    bothMediaRequired: 'Loại "Ảnh và video" cần ít nhất một ảnh và một video.',
    custom: 'Bổ sung của bạn',
    awaitingManagerQuote: 'Chờ quản lý đánh giá',
    defaultItem: 'Mặc định của dịch vụ',
    catalogItem: 'Danh mục bổ sung',
    count: (n: number, total: number) => `${n}/${total} nội dung được chọn`,
    length: 'Mỗi nội dung cần từ 1 đến 500 ký tự sau khi bỏ khoảng trắng thừa.',
    duplicate: 'Các nội dung được chọn không được trùng nhau.',
    invalidEvidenceCount:
      'Số bằng chứng tối thiểu phải là số nguyên từ 1 đến 50.',
    invalidEvidenceType: 'Vui lòng chọn loại bằng chứng hợp lệ.',
    invalidMediaCount: 'Số ảnh và số video phải là số nguyên từ 0 đến 500.',
    mediaRequired: 'Mỗi nội dung cần ít nhất một ảnh hoặc một video.',
    requestedImages: 'Số ảnh yêu cầu',
    requestedVideos: 'Số video yêu cầu',
    includedMedia: (images: number, videos: number) =>
      `Đã bao gồm: ${images} ảnh · ${videos} video`,
    requiredMedia: (images: number, videos: number) => {
      const counts = [
        images > 0 ? `${images} ảnh` : null,
        videos > 0 ? `${videos} video` : null,
      ].filter(Boolean)
      return counts.length
        ? `Yêu cầu: ${counts.join(' · ')}`
        : 'Không yêu cầu ảnh/video'
    },
    extraMedia: (images: number, videos: number) =>
      `Bổ sung: ${images} ảnh · ${videos} video`,
    mediaAcceptanceNote: 'Nghiệm thu cần đủ số ảnh và đủ số video đã yêu cầu.',
    mandatory: 'Bắt buộc',
    mandatoryHint: 'Nội dung bắt buộc của dịch vụ, không thể bỏ khỏi đơn.',
    quoteTitle: 'Chi phí nội dung giám sát',
    basePriceLabel: 'Giá gốc',
    standardAreaLabel: 'Diện tích tiêu chuẩn',
    actualAreaLabel: 'Diện tích công trình',
    calculationLabel: 'Cách tính',
    excessAreaLabel: 'Giá cơ bản và phụ phí diện tích vượt',
    quoteHint:
      'Giá do hệ thống tính từ cấu hình hiện hành; quản lý vẫn xem xét và gửi báo giá cuối cùng.',
    quoteLoading: 'Đang tính giá…',
    quoteTotal: 'Tổng dự kiến',
    rowPriceVisits: (n: number) => `Giá cho ${n} lần thực hiện`,
    quoteOccurrences: (n: number) =>
      `Giá đã nhân cho ${n} lần thực hiện theo lịch định kỳ.`,
    quoteAddOns: 'Dịch vụ bổ sung',
    quoteAwaiting: 'Chờ quản lý báo giá',
    quoteNote:
      'Giá dự toán dùng diện tích thực tế và cấu hình Base Checklist hiện hành; quản lý sẽ xác nhận báo giá cuối cùng.',
    quoteFailed: 'Không thể tính chi phí lúc này.',
    limit: 'Chỉ được chọn tối đa 100 nội dung.',
    loadFailed:
      'Không thể tải nội dung giám sát. Vui lòng thử lại trước khi gửi.',
    stale:
      'Nội dung giám sát của dịch vụ đã thay đổi. Vui lòng tải lại và kiểm tra trước khi gửi.',
    discard: 'Tải lại sẽ bỏ toàn bộ chỉnh sửa và nội dung bổ sung hiện tại.',
    reload: 'Tải lại danh sách (bỏ chỉnh sửa)',
    retry: 'Thử lại',
    invalid: 'Vui lòng kiểm tra lại thông tin yêu cầu và nội dung giám sát.',
    session: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    forbidden: 'Bạn không có quyền thực hiện thao tác này.',
    missing: 'Dịch vụ hoặc yêu cầu không còn tồn tại. Vui lòng kiểm tra lại.',
    inactive: 'Dịch vụ không còn hoạt động. Vui lòng chọn dịch vụ khác.',
    failed: 'Không thể gửi yêu cầu. Vui lòng thử lại.',
    locked: 'Đã chốt khi gửi yêu cầu · Chỉ xem',
    itemCount: (count: number) => count + ' hạng mục',
    requiredImages: (count: number) => count + ' ảnh',
    requiredVideos: (count: number) => count + ' video',
    requiredEvidence: (count: number, type: string) =>
      'Tối thiểu ' + count + ' · ' + type,
    legacy: 'Yêu cầu này chưa lưu danh sách nội dung giám sát.',
    emptySnapshot: 'Yêu cầu được gửi không kèm nội dung giám sát.',
    editChecklist: 'Chỉnh sửa checklist',
    saveChecklist: 'Lưu thay đổi',
    savingChecklist: 'Đang lưu…',
    cancelChecklist: 'Hủy',
    editableHint:
      'Bạn có thể điều chỉnh danh sách nội dung giám sát và số lượng ảnh/video trước khi chấp nhận báo giá.',
    editSaved: 'Đã cập nhật danh sách nội dung giám sát.',
    approvedEditWarningTitle: 'Xác nhận cập nhật nội dung giám sát',
    approvedEditWarningBody:
      'Đơn hàng đã được duyệt. Nếu lưu thay đổi nội dung giám sát, đơn hàng sẽ quay về trạng thái Chờ duyệt để Quản lý xem xét và báo giá lại. Báo giá hiện tại (nếu có) sẽ bị thay thế.',
    approvedEditConfirm: 'Xác nhận và lưu',
    revisionConflict:
      'Nội dung giám sát đã được cập nhật từ phiên khác. Vui lòng tải lại dữ liệu mới nhất trước khi tiếp tục.',
    reloadLatest: 'Tải lại dữ liệu mới nhất',
    editLocked:
      'Không thể chỉnh sửa nội dung giám sát ở trạng thái hiện tại của đơn hàng.',
    blockedQuoteAccepted:
      'Đã chốt nội dung giám sát sau khi chấp nhận báo giá · Chỉ xem',
    blockedNeedsLocation:
      'Đơn hàng đang chờ cập nhật vị trí giám sát · Chỉ xem',
    blockedNeedsInfo:
      'Đơn hàng đang chờ bổ sung thông tin theo yêu cầu của Quản lý · Chỉ xem',
    blockedExecutionStarted:
      'Đã chốt nội dung giám sát khi triển khai · Chỉ xem',
    requiredMissing: 'Không thể bỏ nội dung giám sát bắt buộc của dịch vụ.',
  },
  en: {
    duplicateOriginalLabel: 'Duplicate of',
    reviewReasonLabel: 'Manager explanation',
    reviewNoCharge: 'No charge',
    reviewNoAssignment: 'No separate assignment',
    title: 'Monitoring requirements',
    hint: 'The service defaults are listed below. You can edit them, remove anything you do not need, or add your own; the list is locked when submitted.',
    compactHint:
      'Choose the requirements; adjust image/video counts when editing.',
    pricingNotice:
      'Changing this list may change the cost. A manager will review each requirement and send the final quote for your confirmation.',
    choose: 'Select a service to view monitoring requirements.',
    loading: 'Loading monitoring requirements…',
    empty:
      'This service has no default requirements. You can add your own below.',
    none: 'Select at least one monitoring item or add a custom requirement.',
    add: 'Add requirement',
    edit: 'Edit',
    detailsLabel: 'Details',
    selectAll: (n: number) => `Select all (${n})`,
    deselectAll: 'Clear',
    viewLabel: 'Display mode',
    viewList: 'List',
    viewGroup: 'Grouped',
    groupSelected: (n: number) => `Selected (${n})`,
    groupUnselected: (n: number) => `Not selected (${n})`,
    searchLabel: 'Search requirements',
    searchPlaceholder: 'Search requirements…',
    noMatch: 'No requirement matches.',
    editRow: (content: string) => `Edit: ${content}`,
    showDetails: (content: string) => `Show details: ${content}`,
    hideDetails: (content: string) => `Hide details: ${content}`,
    showDetailsTitle: 'Show work details',
    hideDetailsTitle: 'Collapse details',
    done: 'Done',
    emptyContent: 'No content yet',
    onDemandService: 'On-demand service',
    onDemandHint:
      'The price of this service is reviewed and quoted after the Manager approves the request.',
    priceDuplicate:
      'No charge — this request is already included in the current service.',
    priceRejected: 'Request rejected',
    rejectionReason: (reason: string) => `Reason for rejection: ${reason}`,
    reviewAccepted: 'Accepted',
    priceAdditional: 'Additional service:',
    pricePending: 'Waiting for the Manager to review the price.',
    showMore: (n: number) => `Show ${n} more`,
    showLess: 'Show less',
    remove: 'Remove custom requirement',
    removeDefault: 'Remove from request',
    restoreDefault: 'Add back',
    select: (content: string) => `Select ${content}`,
    content: (n: number) => `Monitoring requirement ${n}`,
    deliverableRequirements: 'Image / video deliverables',
    requestedQuantityHint:
      'Enter the total number of images/videos you want, including the service allowance.',
    includedQuantityTitle: 'Included in the service',
    extraQuantityTitle: 'Beyond the service allowance',
    mediaQuantity: (images: number, videos: number) =>
      [
        images > 0 ? `${images} images` : null,
        videos > 0 ? `${videos} videos` : null,
      ]
        .filter(Boolean)
        .join(' · ') || 'None',
    acceptanceFor: (quantity: string) =>
      `Quantity requirement for acceptance: deliver all ${quantity}.`,
    evidenceCountLabel: 'Minimum evidence count',
    evidenceTypeLabel: 'Evidence type',
    evidenceCount: (n: number) => `Minimum evidence count for requirement ${n}`,
    evidenceType: (n: number) => `Evidence type for requirement ${n}`,
    image: 'Image',
    video: 'Video',
    imageAndVideo: 'Image and video',
    imageOrVideo: 'Image or video (legacy)',
    minimumImagesLabel: 'Minimum images',
    minimumVideosLabel: 'Minimum videos',
    imageAndVideoSummary: (images: number, videos: number) =>
      `${images} images + ${videos} videos`,
    bothMediaRequired:
      '"Image and video" needs at least one image and one video.',
    custom: 'Your addition',
    awaitingManagerQuote: 'Awaiting manager assessment',
    defaultItem: 'Service default',
    catalogItem: 'Additional catalog item',
    count: (n: number, total: number) => `${n}/${total} requirements selected`,
    length:
      'Each requirement must contain 1–500 characters after whitespace normalization.',
    duplicate: 'Selected requirements must not have duplicate content.',
    invalidEvidenceCount:
      'Minimum evidence count must be a whole number from 1 to 50.',
    invalidMediaCount:
      'Image and video counts must be whole numbers from 0 to 500.',
    mediaRequired: 'Each requirement needs at least one image or video.',
    requestedImages: 'Requested images',
    requestedVideos: 'Requested videos',
    includedMedia: (images: number, videos: number) =>
      `Included: ${images} images · ${videos} videos`,
    requiredMedia: (images: number, videos: number) => {
      const counts = [
        images > 0 ? `${images} photos` : null,
        videos > 0 ? `${videos} videos` : null,
      ].filter(Boolean)
      return counts.length
        ? `Required: ${counts.join(' · ')}`
        : 'No photos or videos required'
    },
    extraMedia: (images: number, videos: number) =>
      `Extra: ${images} images · ${videos} videos`,
    mediaAcceptanceNote:
      'Acceptance requires both the requested images and the requested videos.',
    mandatory: 'Required',
    mandatoryHint: 'A required item of this service; it cannot be removed.',
    quoteTitle: 'Monitoring requirements cost',
    basePriceLabel: 'Base price',
    standardAreaLabel: 'Standard area',
    actualAreaLabel: 'Project area',
    calculationLabel: 'Calculation',
    excessAreaLabel: 'Base price and excess-area charge',
    quoteHint:
      'The price is calculated by the system from the current configuration; a manager still reviews it and sends the final quote.',
    quoteLoading: 'Calculating price…',
    quoteTotal: 'Estimated total',
    rowPriceVisits: (n: number) => `Price for ${n} visits`,
    quoteOccurrences: (n: number) =>
      `Prices already cover ${n} scheduled visits.`,
    quoteAddOns: 'Add-ons',
    quoteAwaiting: 'Awaiting manager quote',
    quoteNote:
      'This estimate uses the actual area and current Base Checklist settings; the manager confirms the final quote.',
    quoteFailed: 'Unable to calculate the cost right now.',
    invalidEvidenceType: 'Select a valid evidence type.',
    limit: 'Select at most 100 requirements.',
    loadFailed: 'Unable to load requirements. Please retry before submitting.',
    stale:
      'The service requirements have changed. Reload and review them before submitting.',
    discard: 'Reloading discards all current edits and custom requirements.',
    reload: 'Reload requirements (discard edits)',
    retry: 'Retry',
    invalid:
      'Please review the request information and monitoring requirements.',
    session: 'Your session has expired. Please sign in again.',
    forbidden: 'You are not allowed to perform this action.',
    missing:
      'The service or request no longer exists. Please review your selection.',
    inactive: 'The service is no longer active. Please select another service.',
    failed: 'Unable to submit the request. Please try again.',
    locked: 'Locked on submission · Read only',
    itemCount: (count: number) => count + (count === 1 ? ' item' : ' items'),
    requiredImages: (count: number) => count + ' photos',
    requiredVideos: (count: number) => count + ' videos',
    requiredEvidence: (count: number, type: string) =>
      'Minimum ' + count + ' · ' + type,
    legacy: 'This request has no saved monitoring requirements.',
    emptySnapshot:
      'This request was submitted with no monitoring requirements.',
    editChecklist: 'Edit checklist',
    saveChecklist: 'Save changes',
    savingChecklist: 'Saving…',
    cancelChecklist: 'Cancel',
    editableHint:
      'You can update the monitoring requirements and image/video counts before accepting the quote.',
    editSaved: 'Monitoring requirements updated.',
    approvedEditWarningTitle: 'Confirm monitoring requirements update',
    approvedEditWarningBody:
      'This order is already approved. Saving changes will return the order to Pending review so a Manager can review and re-quote it. Any current quote will be superseded.',
    approvedEditConfirm: 'Confirm and save',
    revisionConflict:
      'The monitoring requirements were updated in another session. Reload the latest data before continuing.',
    reloadLatest: 'Reload latest data',
    editLocked:
      'Monitoring requirements can no longer be edited in the current order state.',
    blockedQuoteAccepted: 'Locked after quote acceptance · Read only',
    blockedNeedsLocation: 'Waiting for monitoring location update · Read only',
    blockedNeedsInfo:
      'Waiting for requested additional information · Read only',
    blockedExecutionStarted:
      'Locked after mission planning started · Read only',
    requiredMissing: 'A required service requirement cannot be removed.',
  },
})
