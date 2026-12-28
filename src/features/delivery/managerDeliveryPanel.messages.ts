import { defineMessages } from '../../shared/i18n'

function formatChecklistMediaSummary(
  images: number,
  minImages: number,
  videos: number,
  minVideos: number,
  minTotal: number,
  labels: { image: string; video: string; file: string },
) {
  const parts: string[] = []
  if (minImages > 0 || images > 0) {
    parts.push(`${images}${minImages > 0 ? `/${minImages}` : ''} ${labels.image}`)
  }
  if (minVideos > 0 || videos > 0) {
    parts.push(`${videos}${minVideos > 0 ? `/${minVideos}` : ''} ${labels.video}`)
  }
  if (parts.length > 0) return parts.join(' · ')
  return `${images + videos}${minTotal > 0 ? `/${minTotal}` : ''} ${labels.file}`
}

export const managerDeliveryPanelMessages = defineMessages({
  vi: {
    customerFeedback: 'Phản hồi khách hàng',
    decisionHeading: 'Quyết định xử lý',
    decisionReasonPlaceholder: 'Nêu căn cứ xác định phạm vi và phương án xử lý…',
    decisionInstructionsPlaceholder: 'Mô tả nội dung cần chỉnh sửa hoặc thực hiện lại…',
    inspectorPublication:
      'Nghiệm thu viên chọn media và xác nhận nghiệm thu từng nhiệm vụ. Kết quả được tự gửi ngay cho từng nhiệm vụ đã nghiệm thu.',
    loadFailed: 'Không tải được thông tin bàn giao.',
    actionFailed: 'Thao tác thất bại.',
    eyebrow: 'Quy trình bàn giao',
    title: 'Bàn giao kết quả',
    intro: 'Khách xem kết quả, xác nhận và thanh toán để nhận tệp gốc.',
    revisionTitle: 'Khách hàng yêu cầu chỉnh sửa',
    processingTitle: 'Chưa thể gửi bản xem trước',
    processingText:
      'Hãy duyệt toàn bộ kết quả nhiệm vụ trước khi gửi cho khách hàng.',
    noMediaTitle: 'Chưa có media hợp lệ',
    noMediaText:
      'Media đã được Nghiệm thu kiểm tra và hợp lệ sẽ xuất hiện tại đây.',
    mediaHeading: 'Media gửi cho khách hàng',
    selectedCount: (selected: number, total: number) =>
      `${selected}/${total} tệp đang được chọn`,
    deselectAll: 'Bỏ chọn tất cả',
    selectAll: 'Chọn tất cả',
    video: 'Video',
    image: 'Hình ảnh',
    fileNumber: (n: number) => `Tệp #${n}`,
    notesLabel: 'Ghi chú bàn giao',
    notesPlaceholder: 'Ví dụ: Đã cân chỉnh màu và chọn các góc quay rõ nhất…',
    filesCount: (n: number) => `${n} tệp`,
    willBeSentAsPreview: 'sẽ được gửi dưới dạng bản xem trước',
    selectAtLeastOne: 'Hãy chọn ít nhất một media',
    sending: 'Đang gửi…',
    sendResults: (n: number) => `Gửi kết quả cho khách hàng (${n})`,
    sentTitle: 'Đã gửi kết quả cho khách hàng',
    sentText: 'Đang chờ khách hàng xem và phản hồi kết quả.',
    acceptedTitle: 'Khách hàng đã chấp nhận kết quả',
    acceptedText: 'Kiểm tra trạng thái hóa đơn trước khi bàn giao tệp gốc.',
    paymentConfirmed: 'Sẵn sàng bàn giao',
    originalsReady:
      'Tệp gốc thường được bàn giao tự động. Dùng thao tác khôi phục nếu lần bàn giao trước chưa hoàn tất.',
    delivering: 'Đang bàn giao…',
    deliverOriginals: 'Khôi phục bàn giao bản gốc',
    deliveredTitle: 'Bàn giao hoàn tất',
    deliveredText: (n: number) =>
      `${n} tệp gốc đã sẵn sàng cho khách hàng tải xuống.`,
    checklistHeading: 'Kết quả theo hạng mục',
    objectOtherGroup: 'Hạng mục khác',
    objectSummary: (count: number) => `${count} hạng mục`,
    checklistHelp:
      'Chọn media phù hợp trong từng hạng mục. Media dự phòng chỉ được gửi khi bạn xác nhận.',
    checklistReadOnlyHelp: 'Xem ảnh/video đã bàn giao trong từng hạng mục.',
    availableMedia: 'Media đã nghiệm thu',
    currentBundle: 'Ảnh/video đã bàn giao',
    noDeliveredMedia: 'Chưa có ảnh/video được bàn giao cho hạng mục này.',
    deliveredRequirements: (images: number, videos: number) =>
      `${images} ảnh · ${videos} video đã bàn giao`,
    addMedia: 'Bổ sung media',
    removeMedia: 'Gỡ khỏi đợt bàn giao',
    chooseReworkMedia: 'Chọn ảnh/video chụp lại',
    chooseReplacement: 'Chọn ảnh/video thay thế',
    replacementHelp:
      'Xem ảnh/video và chọn kết quả phù hợp để thay thế. Lựa chọn chỉ được áp dụng sau khi bạn xác nhận.',
    replacementSource: 'Ảnh/video đang thay',
    replacementSelected: 'Ảnh/video sẽ bàn giao',
    changeReplacement: 'Đổi lựa chọn',
    clearReplacement: 'Bỏ thay thế',
    confirmReplacement: 'Xác nhận lựa chọn',
    cancelReplacement: 'Hủy',
    selectReplacement: 'Chọn ảnh/video này',
    replacementPreviewUnavailable: 'Không có bản xem trước',
    reworkAvailableMedia: 'Ảnh/video mới từ nhiệm vụ thực hiện lại',
    reworkReferenceBundle: 'Ảnh/video cũ để đối chiếu',
    reworkMediaHelp:
      'Hạng mục này cần thực hiện lại. Chỉ chọn ảnh/video mới đã nghiệm thu từ nhiệm vụ được giao; ảnh cũ được giữ trong lịch sử.',
    minRequirement: (
      images: number,
      videos: number,
      total: number,
      type: string,
    ) =>
      images > 0 || videos > 0
        ? `Tối thiểu ${images} ảnh · ${videos} video`
        : `Tối thiểu ${total} ${type}`,
    selectedRequirements: (images: number, videos: number) =>
      `${images} ảnh · ${videos} video đã chọn`,
    checklistMediaSummary: (
      images: number,
      minImages: number,
      videos: number,
      minVideos: number,
      minTotal: number,
    ) =>
      formatChecklistMediaSummary(images, minImages, videos, minVideos, minTotal, {
        image: 'ảnh',
        video: 'video',
        file: 'tệp',
      }),
    missingImages: (count: number) => `Thiếu ${count} ảnh`,
    missingVideos: (count: number) => `Thiếu ${count} video`,
    selectChecklistMedia: 'Chọn media cho mọi hạng mục trước khi gửi.',
    publishChecklistResults: 'Gửi kết quả cho khách hàng',
    confirmingSurplus: 'Xác nhận gửi media vượt mức tối thiểu?',
    confirmingSurplusBody:
      'Một hoặc nhiều checklist có nhiều ảnh/video hơn số lượng tối thiểu. Xác nhận để gửi đúng lựa chọn hiện tại.',
    surplusRequired: 'Xác nhận media dư trước khi gửi.',
    revisionCase: 'Xử lý yêu cầu chỉnh sửa',
    revisionCaseHelp:
      'Xem phản hồi và tệp được đánh dấu, sau đó xác định phạm vi và cách xử lý cho từng hạng mục.',
    pendingRevisionChangesHint:
      'Hãy xử lý yêu cầu chỉnh sửa và chọn media thay thế/bổ sung ở các mục trên trước khi gửi lại.',
    caseOpen: 'Đang xử lý',
    caseClosed: 'Đã hoàn tất',
    ticket: (code: string) => `Phiếu ${code}`,
    scopePending: 'Chưa xác định phạm vi',
    inScope: 'Trong phạm vi đơn hàng',
    outOfScope: 'Ngoài phạm vi đơn hàng',
    chooseScope: 'Phạm vi xử lý',
    strategy: 'Cách xử lý',
    reserveStrategy: 'Bổ sung media dự phòng',
    reworkStrategy: 'Tạo nhiệm vụ thực hiện lại',
    undecidedStrategy: 'Chưa chọn',
    scopeReason: 'Lý do và căn cứ xử lý',
    managerInstructions: 'Hướng dẫn cho đội thực hiện',
    decide: 'Lưu quyết định',
    openReserveMediaEditor: 'Chọn media dự phòng cho hạng mục này',
    notifyCustomer: 'Thông báo khách hàng ngoài phạm vi',
    decisionSaved: 'Đã lưu quyết định xử lý.',
    outOfScopeNotified: 'Đã gửi thông báo cho khách hàng.',
    waitingForScopeAcknowledgement:
      'Đang chờ khách hàng xác nhận đã nhận phản hồi.',
    scopeAcknowledged: 'Khách hàng đã xác nhận phản hồi ngoài phạm vi.',
    reworkMission: 'Kế hoạch thực hiện lại',
    reworkWorkspace: 'Lập kế hoạch thực hiện lại',
    openReworkMission: 'Mở nhiệm vụ thực hiện lại',
    reworkScheduleHelp:
      'Nhiệm vụ nháp được tạo từ các mục đã chọn thực hiện lại. Thống nhất lịch mới với khách hàng, bổ sung lịch bay và nguồn lực trước khi chốt kế hoạch.',
    noRevisionCase: 'Không có yêu cầu chỉnh sửa đang mở.',
    feedbackNote: 'Ghi chú khách hàng',
    feedbackRound: (round: number) => `Đợt kết quả ${round}`,
    flaggedMedia: 'Ảnh/video khách hàng đã đánh dấu',
    customerFlaggedCount: (count: number) =>
      count > 0 ? `Khách đánh dấu ${count} tệp` : 'Khách yêu cầu chỉnh sửa',
    noFlaggedMedia:
      'Khách hàng phản ánh hạng mục, không đánh dấu ảnh/video cụ thể.',
    flaggedMediaExpired: 'Ảnh/video đã hết thời hạn lưu trữ.',
    reasonCode: 'Lý do',
    loadCaseFailed: 'Không tải được thông tin yêu cầu chỉnh sửa.',
    draftSaving: 'Đang lưu bản nháp bàn giao…',
    draftSaved: (at: string) => `Bản nháp đã lưu lúc ${at}.`,
    draftSaveFailed: 'Không lưu được bản nháp bàn giao. Hãy thử lại.',
    staleDraft:
      'Bản nháp được tạo từ phiên bản kết quả cũ. Hãy bỏ bản nháp cũ trước khi tiếp tục để tránh gửi nhầm media.',
    discardDraft: 'Bỏ bản nháp cũ',
    draftDiscarded: 'Đã bỏ bản nháp cũ.',
    draftConflict:
      'Bản nháp hoặc trạng thái bàn giao đã được thay đổi ở nơi khác. Tải lại để dùng phiên bản mới nhất.',
    reloadDraft: 'Tải lại bản mới nhất',
  },
  en: {
    customerFeedback: 'Customer feedback',
    decisionHeading: 'Resolution decision',
    decisionReasonPlaceholder: 'Explain the scope and the proposed resolution…',
    decisionInstructionsPlaceholder: 'Describe what needs to be corrected or repeated…',
    inspectorPublication:
      'The inspector selects media and confirms each mission. Results are sent automatically after each mission passes inspection.',
    loadFailed: 'Could not load delivery information.',
    actionFailed: 'Action failed.',
    eyebrow: 'Delivery workflow',
    title: 'Send results to the customer',
    intro:
      'Select accepted results and handle revision requests; release original files after customer acceptance, full payment, and completed revisions.',
    revisionTitle: 'The customer requested changes',
    processingTitle: 'Preview cannot be sent yet',
    processingText:
      'Approve all mission results before sending them to the customer.',
    noMediaTitle: 'No valid media yet',
    noMediaText: 'Media that has been checked and accepted will appear here.',
    mediaHeading: 'Media sent to the customer',
    selectedCount: (selected: number, total: number) =>
      `${selected}/${total} file(s) selected`,
    deselectAll: 'Deselect all',
    selectAll: 'Select all',
    video: 'Video',
    image: 'Image',
    fileNumber: (n: number) => `File #${n}`,
    notesLabel: 'Delivery notes',
    notesPlaceholder:
      'E.g. Colors were graded and the clearest angles were selected…',
    filesCount: (n: number) => `${n} file(s)`,
    willBeSentAsPreview: 'will be sent as a preview',
    selectAtLeastOne: 'Select at least one media file',
    sending: 'Sending…',
    sendResults: (n: number) => `Send results to the customer (${n})`,
    sentTitle: 'Results sent to the customer',
    sentText: 'Waiting for the customer to review and respond.',
    acceptedTitle: 'The customer accepted the results',
    acceptedText: 'Check the invoice status before delivering original files.',
    paymentConfirmed: 'Ready for delivery',
    originalsReady:
      'Originals are normally released automatically. Use recovery if the previous delivery did not complete.',
    delivering: 'Delivering…',
    deliverOriginals: 'Recover originals delivery',
    deliveredTitle: 'Delivery complete',
    deliveredText: (n: number) =>
      `${n} original file(s) are ready for the customer to download.`,
    checklistHeading: 'Results by item',
    objectOtherGroup: 'Other items',
    objectSummary: (count: number) => `${count} item${count === 1 ? '' : 's'}`,
    checklistHelp:
      'Choose suitable media for each item. Reserve media is sent only after confirmation.',
    checklistReadOnlyHelp:
      'View the photos/videos delivered for each checklist item.',
    availableMedia: 'Approved media',
    currentBundle: 'Delivered photos/videos',
    noDeliveredMedia: 'No photos/videos have been delivered for this item yet.',
    deliveredRequirements: (images: number, videos: number) =>
      `${images} images · ${videos} videos delivered`,
    addMedia: 'Add media',
    removeMedia: 'Remove from this delivery round',
    reworkAvailableMedia: 'New media from the rework mission',
    reworkReferenceBundle: 'Previous media for reference',
    reworkMediaHelp:
      'This item requires rework. Select newly accepted media from the assigned mission; previous media stays in history.',
    chooseReworkMedia: 'Select new rework media',
    chooseReplacement: 'Choose replacement media',
    replacementHelp:
      'Preview the media and choose a suitable replacement. Your selection is applied only after confirmation.',
    replacementSource: 'Media being replaced',
    replacementSelected: 'Media to deliver',
    changeReplacement: 'Change selection',
    clearReplacement: 'Remove replacement',
    confirmReplacement: 'Confirm selection',
    cancelReplacement: 'Cancel',
    selectReplacement: 'Select this file',
    replacementPreviewUnavailable: 'Preview unavailable',
    minRequirement: (
      images: number,
      videos: number,
      total: number,
      type: string,
    ) =>
      images > 0 || videos > 0
        ? `Minimum ${images} images · ${videos} videos`
        : `Minimum ${total} ${type}`,
    selectedRequirements: (images: number, videos: number) =>
      `${images} images · ${videos} videos selected`,
    checklistMediaSummary: (
      images: number,
      minImages: number,
      videos: number,
      minVideos: number,
      minTotal: number,
    ) =>
      formatChecklistMediaSummary(images, minImages, videos, minVideos, minTotal, {
        image: 'images',
        video: 'videos',
        file: 'files',
      }),
    missingImages: (count: number) => `${count} more image(s) required`,
    missingVideos: (count: number) => `${count} more video(s) required`,
    selectChecklistMedia: 'Select media for every checklist before publishing.',
    publishChecklistResults: 'Send results to customer',
    confirmingSurplus: 'Confirm surplus media?',
    confirmingSurplusBody:
      'One or more checklists include more media than the minimum. Confirm to publish this exact selection.',
    surplusRequired: 'Confirm surplus media before publishing.',
    revisionCase: 'Handle revision request',
    revisionCaseHelp:
      'Step 1: Expand each reported item to review customer feedback, decide scope, and choose a strategy before updating results below.',
    pendingRevisionChangesHint:
      'Resolve the revision items and select replacement or new media above before re-sending results.',
    caseOpen: 'In progress',
    caseClosed: 'Completed',
    ticket: (code: string) => `Ticket ${code}`,
    scopePending: 'Scope not decided',
    inScope: 'Within Order scope',
    outOfScope: 'Outside Order scope',
    chooseScope: 'Handling scope',
    strategy: 'Resolution',
    reserveStrategy: 'Add reserve media',
    reworkStrategy: 'Create a rework mission',
    undecidedStrategy: 'Choose a strategy',
    scopeReason: 'Reason and scope basis',
    managerInstructions: 'Instructions for the crew',
    decide: 'Save decision',
    openReserveMediaEditor: 'Select reserve media for this item',
    notifyCustomer: 'Notify customer about out-of-scope item',
    decisionSaved: 'Handling decision saved.',
    outOfScopeNotified: 'The customer has been notified.',
    waitingForScopeAcknowledgement:
      'Waiting for the customer to acknowledge the response.',
    scopeAcknowledged: 'The customer acknowledged the out-of-scope response.',
    reworkMission: 'Rework planning',
    reworkWorkspace: 'Plan rework',
    openReworkMission: 'Open rework mission',
    reworkScheduleHelp:
      'Draft missions are created from the items approved for rework. Agree on a new schedule with the customer, then set flight times and resources before finalizing the plan.',
    noRevisionCase: 'There is no open revision request.',
    feedbackNote: 'Customer note',
    feedbackRound: (round: number) => `Result round ${round}`,
    flaggedMedia: 'Media flagged by the customer',
    customerFlaggedCount: (count: number) =>
      count > 0 ? `Customer flagged ${count} file(s)` : 'Revision requested',
    noFlaggedMedia:
      'The customer reported this checklist without flagging specific media.',
    flaggedMediaExpired:
      'This media has reached the end of its retention period.',
    reasonCode: 'Reason',
    loadCaseFailed: 'Could not load revision request details.',
    draftSaving: 'Saving delivery draft…',
    draftSaved: (at: string) => `Draft saved at ${at}.`,
    draftSaveFailed: 'Could not save the delivery draft. Please try again.',
    staleDraft:
      'This draft was created from an older result version. Discard the old draft before continuing to avoid sending the wrong media.',
    discardDraft: 'Discard old draft',
    draftDiscarded: 'The old draft was discarded.',
    draftConflict:
      'The draft or delivery state changed elsewhere. Reload to use the latest version.',
    reloadDraft: 'Reload latest',
  },
})
