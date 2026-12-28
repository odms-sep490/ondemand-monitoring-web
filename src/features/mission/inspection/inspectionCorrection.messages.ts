import { defineMessages } from '../../../shared/i18n'
export const inspectionCorrectionMessages = defineMessages({
  vi: {
    recheckFlight: 'Yêu cầu bay bổ sung',
    retainedAccepted: 'Đạt · Giữ nguyên',
    recheckHint: 'Giữ nguyên các mục đã đạt. Chọn hướng xử lý cho các mục còn không đạt.',
    selectedFailedTypes: (images: number, videos: number) => `Cần thay tối thiểu: ${images} ảnh mới · ${videos} video mới`,
    reviewTitle: 'Kiểm tra kết quả bổ sung',
    reviewHint:
      'Đối chiếu yêu cầu với bằng chứng mới, sau đó ghi nhận kết luận.',
    reviewDecision: 'Kết luận kiểm tra',
    receiveSupplement: 'Đồng bộ kết quả đã nghiệm thu',
    acceptedSupplementHint:
      'Nghiệm thu viên nhiệm vụ bổ sung đã nghiệm thu. Đồng bộ để ghi nhận yêu cầu đã xử lý và công bố khi đủ điều kiện bàn giao.',
    sourceRemainingTitle: 'Cần hoàn tất các hạng mục còn lại của nhiệm vụ gốc',
    sourceRemainingHint: (count: number) =>
      `Kết quả nhiệm vụ bổ sung đã được tổng hợp. Nhiệm vụ gốc còn ${count} hạng mục cần đánh giá đạt và chọn đủ bằng chứng gửi khách trước khi hoàn tất nghiệm thu.`,

    workflowOpen: 'Mở bổ sung hồ sơ',
    workflowReview: 'Kiểm tra lại hồ sơ',
    workflowTrack: 'Xem tiến độ xử lý',
    workflowStaffHint:
      'Xem yêu cầu, bổ sung tệp nếu cần và cập nhật bằng chứng trong không gian bổ sung hồ sơ.',
    workflowWaitingHint:
      'Yêu cầu đã gửi tới đội thực hiện. Bạn sẽ nhận lại hồ sơ để kiểm tra ngay khi đội thực hiện gửi lại.',
    workflowReviewHint:
      'Hồ sơ đã gửi lại. Kiểm tra các mục đã bổ sung trước khi tiếp tục nghiệm thu nhiệm vụ.',
    workflowReviewHereHint:
      'Hồ sơ đã gửi lại. Đánh giá lại các mục được bổ sung trong Danh mục công trình bên dưới.',
    activeOpenSubtitle: 'Đang chờ đội thực hiện cập nhật hồ sơ theo các mục đã yêu cầu.',
    activeSubmittedSubtitle: 'Hồ sơ bổ sung đã gửi lại và sẵn sàng để kiểm tra.',

    strategy: 'Hướng xử lý yêu cầu',
    requireFlight: 'Dữ liệu không đủ — yêu cầu bay bổ sung',
    dossier: 'Điều chỉnh hồ sơ bằng dữ liệu đã có',
    flight: 'Cần thực hiện chuyến bay bổ sung',
    dossierHint:
      'Chọn lại bằng chứng hoặc tải tệp gốc của chuyến bay này, cập nhật danh sách kiểm tra rồi gửi lại để nghiệm thu.',
    flightHint:
      'Hệ thống tạo nhiệm vụ nháp cho các mục chưa đạt. Quản lý bổ sung lịch bay, phân công và chốt kế hoạch.',
    openMedia: 'Bổ sung ảnh/video',
    openChecklist: 'Điều chỉnh bằng chứng',
    title: 'Yêu cầu bổ sung kết quả',
    subtitle:
      'Nghiệm thu viên nghiệm thu và công bố kết quả trực tiếp cho khách hàng.',
    composerSubtitle:
      'Chọn hướng xử lý và ghi rõ nội dung cần khắc phục cho các mục không đạt trước khi gửi.',
    failedBadge: 'Không đạt',
    unableBadge: 'Không thể thực hiện',
    unableReworkNotice:
      'Có hạng mục được đội bay báo cáo không thể thực hiện (chưa thu thập được dữ liệu). Hệ thống sẽ tạo trực tiếp nhiệm vụ bay bổ sung mà không cần bổ sung ảnh/video ở nhiệm vụ gốc.',
    createRework: 'Tạo nhiệm vụ bay bổ sung',
    composeSummary: (count: number, modeLabel: string) =>
      `${count} mục cần xử lý · ${modeLabel}`,
    inspectorRole: 'Nghiệm thu kết quả',
    dualRoleGuide:
      'Bạn có quyền thực hiện cả bổ sung và nghiệm thu trong nhiệm vụ này. Ghi nhận yêu cầu, bổ sung dữ liệu rồi gửi lại để kiểm tra; mỗi bước vẫn được lưu riêng.',
    reasonHint:
      'Mô tả phần còn thiếu, góc chụp cần bổ sung hoặc nội dung cần làm lại.',
    staffRole: 'Bổ sung kết quả',
    managerRole: 'Điều phối thực hiện',
    inspectorGuide:
      'Ghi nhận các mục cần bổ sung. Khi dữ liệu được cập nhật, kiểm tra lại và xác nhận đạt trước khi công bố cho khách hàng.',
    staffGuide:
      'Bổ sung ảnh/video và cập nhật đúng các mục bên dưới, sau đó gửi lại cho nghiệm thu viên kiểm tra.',
    managerGuide:
      'Theo dõi yêu cầu của nghiệm thu viên và lập kế hoạch bay bổ sung nếu cần. Nghiệm thu viên chịu trách nhiệm nghiệm thu; phản hồi sau bàn giao của khách hàng do Quản lý xử lý.',
    requestedStep: 'Yêu cầu bổ sung',
    submittedStep: 'Kiểm tra lại',
    resolvedStep: 'Xác nhận đạt',
    waitingStaff: 'Đang chờ bổ sung',
    waitingInspector: 'Sẵn sàng kiểm tra lại',
    resolvedHint:
      'Yêu cầu đã được nghiệm thu viên xác nhận. Kết quả được công bố khi hoàn tất nghiệm thu nhiệm vụ.',
    itemCount: (count: number) => `${count} mục cần bổ sung`,
    cancel: 'Hủy soạn yêu cầu',
    planHint: 'Chỉ tạo chuyến bay mới khi không thể bổ sung từ dữ liệu đã có.',
    refresh: 'Làm mới',
    loading: 'Đang tải yêu cầu…',
    loadFailed:
      'Không tải được yêu cầu bổ sung. Hãy thử lại trước khi xác nhận kết quả.',
    failed: 'Không thể thực hiện thao tác. Hãy làm mới và thử lại.',
    notReady: 'Danh sách kiểm tra hoặc nhiệm vụ bổ sung chưa được nghiệm thu đầy đủ.',
    forbidden: 'Bạn không có quyền thực hiện thao tác này.',
    resourceConflict:
      'Thiết bị hoặc nhân sự chưa sẵn sàng hoặc đang trùng lịch. Hãy kiểm tra lại phân công.',
    stale:
      'Dữ liệu đã thay đổi. Hãy làm mới, kiểm tra lại và gửi lại thao tác.',
    pending: 'Cần xử lý yêu cầu bổ sung trước khi xác nhận và công bố kết quả.',
    empty: 'Chưa có yêu cầu bổ sung.',
    newRequest: 'Tạo yêu cầu bổ sung',
    choose: 'Các hạng mục cần bổ sung',
    reason: 'Nội dung cần bổ sung',
    media: 'Tệp chưa đạt cần thay thế',
    selectFailed: 'Chọn ít nhất một tệp chưa đạt. Số ảnh/video đã chọn là số tệp mới tối thiểu phải thay thế.',
    noFilesToReplace: 'Mục này chưa có tệp để thay thế. Hãy chọn yêu cầu bay bổ sung nếu thiếu bằng chứng.',
    send: 'Ghi nhận yêu cầu bổ sung',
    note: 'Ghi chú xử lý',
    resubmit: 'Gửi lại để nghiệm thu',
    resolve: 'Xác nhận đã bổ sung đạt',
    return: 'Yêu cầu sửa tiếp',
    history: 'Lịch sử xử lý',
    create: 'Lập nhiệm vụ bổ sung nội bộ',
    scope: 'Phạm vi nhiệm vụ bổ sung',
    start: 'Bắt đầu — giờ Việt Nam',
    end: 'Kết thúc — giờ Việt Nam',
    plan: 'Lập kế hoạch bổ sung',
    openPlanning: 'Mở kế hoạch nhiệm vụ bổ sung',
    configure: 'Phân công thiết bị và nhân sự',
    finalize: 'Chốt kế hoạch nhiệm vụ bổ sung',
    supplement: 'Nhiệm vụ bổ sung',
    fieldNote:
      'Chỉ thực hiện lại các hạng mục trong yêu cầu. Nhiệm vụ gốc giữ nguyên lịch sử; nhiệm vụ bổ sung có lịch bay và phân công riêng.',
    confirmPlan: 'Tôi đã kiểm tra danh sách hạng mục, lịch bay, thiết bị và nhân sự.',
    status: {
      OPEN: 'Chờ bổ sung dữ liệu',
      SUBMITTED: 'Chờ nghiệm thu viên kiểm tra lại',
      RESOLVED: 'Đã xử lý',
    },
    action: {
      SUPPLEMENT_ACCEPTED: 'Đã nhận kết quả nhiệm vụ bổ sung',
      INTERNAL_MISSION_CREATED: 'Quản lý đã tạo nhiệm vụ bổ sung',
      INTERNAL_PLAN_FINALIZED: 'Quản lý đã chốt kế hoạch bổ sung',
      FLIGHT_REQUIRED: 'Người thực hiện xác nhận cần bay bổ sung',
      REQUESTED: 'Nghiệm thu viên yêu cầu bổ sung',
      RESUBMITTED: 'Đã gửi lại dữ liệu bổ sung',
      RETURNED: 'Nghiệm thu viên yêu cầu sửa tiếp',
      RESOLVED: 'Nghiệm thu viên xác nhận đạt',
    },
    findings:
      'Tất cả checklist không đạt được tổng hợp bên dưới. Kiểm tra nội dung và ghi nhận yêu cầu để bắt đầu bổ sung.',
    completedBy: 'Được bổ sung và nghiệm thu bởi nhiệm vụ',
    number: 'Yêu cầu',
  },
  en: {
    recheckFlight: 'Request supplemental flight',
    retainedAccepted: 'Passed · Retained',
    recheckHint: 'Accepted items remain unchanged. Choose how to address the remaining failed items.',
    selectedFailedTypes: (images: number, videos: number) => `Minimum replacements: ${images} new images · ${videos} new videos`,
    reviewTitle: 'Review supplemental results',
    reviewHint:
      'Compare the requested corrections with the new evidence, then record your decision.',
    reviewDecision: 'Review decision',
    receiveSupplement: 'Synchronize accepted results',
    acceptedSupplementHint:
      'The supplemental Inspector has accepted these results. Synchronize them to resolve the request and publish when delivery requirements are met.',
    sourceRemainingTitle: 'Complete the remaining original mission checklist items',
    sourceRemainingHint: (count: number) =>
      `Supplemental mission results have been aggregated. Complete the assessment and customer evidence selection for the remaining ${count} checklist ${count === 1 ? 'item' : 'items'} on this original mission to finish inspection.`,

    workflowOpen: 'Open correction workspace',
    workflowReview: 'Review corrected dossier',
    workflowTrack: 'View correction status',
    workflowStaffHint:
      'Review the request, add files if needed, update evidence, then resubmit in the dedicated workspace.',
    workflowWaitingHint:
      'Corrections have been requested from the crew. You can reinspect once the updated dossier is submitted.',
    workflowReviewHint:
      'The corrected dossier has been submitted. Review the updated items before continuing Mission inspection.',
    workflowReviewHereHint:
      'The corrected dossier has been submitted. Re-assess the updated items in the checklist section below.',
    activeOpenSubtitle: 'Waiting for the crew to update and resubmit the requested items.',
    activeSubmittedSubtitle: 'The updated dossier is ready for reinspection.',

    strategy: 'Correction strategy',
    requireFlight: 'Insufficient data — request a supplemental flight',
    dossier: 'Adjust the dossier using existing data',
    flight: 'Supplemental flight required',
    dossierHint:
      'Select other evidence or upload original files from this flight, update the checklist, then resubmit for inspection.',
    flightHint:
      'A draft mission is created for the failed items. The Manager sets its schedule, assigns resources and finalizes the plan.',
    openMedia: 'Add media',
    openChecklist: 'Adjust evidence',
    title: 'Result correction requests',
    subtitle:
      'The Inspector confirms and publishes results directly to the customer.',
    composerSubtitle:
      'Select a handling option and confirm the required fixes for failed checklist items before sending.',
    failedBadge: 'Failed',
    unableBadge: 'Unable to perform',
    unableReworkNotice:
      'One or more items were reported unable to perform (no captured data). A supplemental rework flight mission will be created directly without dossier media replacement.',
    createRework: 'Create rework flight mission',
    composeSummary: (count: number, modeLabel: string) =>
      `${count} ${count === 1 ? 'item' : 'items'} to correct · ${modeLabel}`,
    inspectorRole: 'Result inspection',
    dualRoleGuide:
      'You can both correct and inspect this Mission. Record the request, update the evidence, then submit it for review. Each step is recorded separately.',
    reasonHint:
      'Describe missing evidence, required camera angles or work that needs to be repeated.',
    staffRole: 'Result corrections',
    managerRole: 'Execution coordination',
    inspectorGuide:
      'Review the corrected items and evidence. Accept the corrections, then complete mission inspection to publish to the customer.',
    staffGuide:
      'Add media and update the requested items below, then resubmit to the Inspector.',
    managerGuide:
      'Track Inspector requests and plan supplemental flights when needed. The Inspector accepts results; the Manager handles customer feedback after publication.',
    requestedStep: 'Corrections requested',
    submittedStep: 'Reinspection',
    resolvedStep: 'Corrections accepted',
    waitingStaff: 'Awaiting corrections',
    waitingInspector: 'Ready for reinspection',
    resolvedHint:
      'The Inspector accepted this request. Results are published when mission inspection is complete.',
    itemCount: (count: number) =>
      `${count} ${count === 1 ? 'item' : 'items'} to correct`,
    cancel: 'Cancel request draft',
    planHint:
      'Create a new flight only when the existing data cannot resolve the request.',
    refresh: 'Refresh',
    loading: 'Loading requests…',
    loadFailed:
      'Unable to load correction requests. Retry before confirming the result.',
    failed: 'Unable to complete this action. Refresh and try again.',
    notReady:
      'The checklist or supplemental mission has not passed inspection yet.',
    forbidden: 'You do not have permission to perform this action.',
    resourceConflict:
      'Equipment or crew is unavailable or has a scheduling conflict. Review the assignments.',
    stale: 'The data changed. Refresh and review it before trying again.',
    pending:
      'Resolve the correction request before confirming and publishing the result.',
    empty: 'No correction requests.',
    newRequest: 'Request corrections',
    choose: 'Failed checklists requiring correction',
    reason: 'Required correction',
    selectFailed: 'Select at least one failed file. The selected image/video counts are the minimum new replacements required.',
    noFilesToReplace: 'This item has no files to replace. Choose a supplemental flight when evidence is missing.',
    media: 'Failed files requiring replacement',
    send: 'Record correction request',
    note: 'Remediation note',
    resubmit: 'Resubmit for inspection',
    resolve: 'Accept the corrections',
    return: 'Request further corrections',
    history: 'Review history',
    create: 'Plan an internal supplemental mission',
    scope: 'Supplemental mission scope',
    start: 'Start — Vietnam time',
    end: 'End — Vietnam time',
    plan: 'Plan supplemental mission',
    openPlanning: 'Open supplemental Mission plan',
    configure: 'Assign equipment and crew',
    finalize: 'Finalize supplemental mission plan',
    supplement: 'Supplemental mission',
    fieldNote:
      'Repeat only the requested checklist scope. The original history is retained; the supplemental mission has its own schedule and crew.',
    confirmPlan: 'I have reviewed the checklist, schedule, equipment and crew.',
    status: {
      OPEN: 'Awaiting corrections',
      SUBMITTED: 'Awaiting inspector review',
      RESOLVED: 'Resolved',
    },
    action: {
      SUPPLEMENT_ACCEPTED: 'Supplemental results received',
      INTERNAL_MISSION_CREATED: 'Manager created a supplemental mission',
      INTERNAL_PLAN_FINALIZED: 'Manager finalized the supplemental plan',
      FLIGHT_REQUIRED:
        'Flight crew confirmed a supplemental flight is required',
      REQUESTED: 'Inspector requested corrections',
      RESUBMITTED: 'Corrections resubmitted',
      RETURNED: 'Inspector requested further corrections',
      RESOLVED: 'Inspector accepted corrections',
    },
    findings:
      'All failed checklists are included below. Review and record the request to begin corrections.',
    completedBy: 'Corrected and inspected by mission',
    number: 'Request',
  },
})
