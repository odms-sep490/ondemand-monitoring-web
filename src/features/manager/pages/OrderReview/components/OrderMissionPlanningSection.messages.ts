import { defineMessages } from '../../../../../shared/i18n'

export const orderMissionPlanningSectionMessages = defineMessages({
  vi: {
    restoreDraft: 'Tạo lại bản nháp',
    automaticDraftHint:
      'Nhiệm vụ nháp được tạo từ các mục cần thực hiện lại. Bổ sung lịch bay, phân công nhân sự và thiết bị trước khi chốt kế hoạch.',
    originalMissions: 'Nhiệm vụ gốc',
    reworkMissions: 'Nhiệm vụ thực hiện lại',
    derivedMissions: 'Nhiệm vụ phát sinh',
    derivedHint:
      'Theo dõi lịch, công việc và nguồn lực của từng nhiệm vụ. Mở lập kế hoạch để điều chỉnh đúng phạm vi yêu cầu.',
    openDerived: 'Mở kế hoạch riêng',
    openMissionPermit: 'Mở nhiệm vụ',
    backToPlanning: '← Quay lại lập kế hoạch',
    sectionAria: 'Kế hoạch nhiệm vụ của đơn hàng',
    reloadPlan: 'Tải lại kế hoạch',
    loadingPlan: 'Đang tải kế hoạch…',
    allAssigned: 'Tất cả nhiệm vụ đã được phân công đầy đủ.',
    backToOrders: 'Về danh sách đơn',
    unsavedPerMission:
      'Thay đổi chưa lưu được giữ riêng theo nhiệm vụ. Lưu phân công trước khi chốt hoặc điều chỉnh kế hoạch.',
    missionFallback: 'Nhiệm vụ',
    finalizeTitle: 'Chốt kế hoạch?',
    finalizeBody:
      'Sau khi chốt, kế hoạch được khóa và nhiệm vụ sẽ chuyển sang giai đoạn thực hiện. Hãy kiểm tra lịch, nhân sự và thiết bị trước khi tiếp tục.',
    finalizeAction: 'Chốt kế hoạch',
    finalizeBlockedHint:
      'Cần phân công toàn bộ công việc mới có thể chốt kế hoạch',
    noDeposit:
      'Khách hàng chưa chấp nhận báo giá nên chưa có khoản đặt cọc để kiểm tra.',
    paymentChecked:
      'Đã đối soát với VNPAY. Trạng thái đặt cọc đã được cập nhật.',
    awaitingFinalPayment: 'Đang chờ khách hàng thanh toán phần còn lại',
    awaitingFinalPaymentBody:
      'Các nhiệm vụ và phân công tài nguyên đã sẵn sàng; xác nhận tài nguyên sẽ mở sau khi thanh toán hoàn tất.',
    closeFormTitle: 'Đóng form tạo nhiệm vụ?',
    closeFormBody: 'Dữ liệu chưa gửi sẽ không được lưu.',
    closeFormAction: 'Đóng form',
    deleteDraft: 'Xóa nhiệm vụ',
    deleteDraftTitle: (code: string) => `Xóa nhiệm vụ ${code}?`,
    deleteDraftBody: 'Công việc sẽ trở về danh sách chưa phân công. Nhân sự và thiết bị đã gán sẽ được giải phóng.',
    closeFormLabel: 'Đóng form',
    createDialogAria: 'Tạo nhiệm vụ trong đơn hàng',
    createHeading: 'Tạo nhiệm vụ mới',
    createSubtitle: 'Nhập tên, chọn lịch bay và danh sách công việc.',
    closeCreateAria: 'Đóng form tạo nhiệm vụ',
    replaceCloseTitle: 'Đóng form tạo nhiệm vụ thay thế?',
    replaceDialogAria: (code: string) => `Tạo nhiệm vụ thay thế cho ${code}`,
    replaceHeading: (code: string) => `Tạo nhiệm vụ thay thế cho ${code}`,
    replaceSubtitle:
      'Thiết lập lại lịch bay, phạm vi và danh sách công việc thay thế cho nhiệm vụ đã hủy.',
    closeReplaceAria: 'Đóng form tạo nhiệm vụ thay thế',
    noMissions: 'Chưa có nhiệm vụ nào',
    permitEmptyHint:
      'Cần lập kế hoạch và khởi tạo nhiệm vụ trước khi quản lý giấy phép bay.',
    planEmptyHint:
      'Bấm nút “Thêm mới nhiệm vụ” ở trên để khởi tạo nhiệm vụ đầu tiên cho đơn hàng.',
    openChecklist: (uncovered: number) =>
      `Mở danh sách công việc (${uncovered} chưa gán)`,
    openChecklistTitle: 'Mở danh sách công việc',
    addMission: 'Thêm mới nhiệm vụ',
    uncoveredNote: (n: number) => `Còn ${n} công việc chưa được phân công`,
  },
  en: {
    restoreDraft: 'Recreate draft',
    automaticDraftHint:
      'Draft missions are created from the items requiring another flight. Set the flight schedule and assign staff and equipment before finalizing the plan.',
    originalMissions: 'Original missions',
    reworkMissions: 'Rework missions',
    derivedMissions: 'Follow-up missions',
    derivedHint:
      'Review each mission schedule, scope and resources. Open planning to edit within its request scope.',
    openDerived: 'Open scoped plan',
    openMissionPermit: 'Open mission',
    backToPlanning: '← Back to planning',
    sectionAria: 'Order mission planning',
    reloadPlan: 'Reload plan',
    loadingPlan: 'Loading plan…',
    allAssigned: 'All missions are fully assigned.',
    backToOrders: 'Back to order list',
    unsavedPerMission:
      'Unsaved changes are kept per mission. Save the assignment before finalizing or adjusting the plan.',
    missionFallback: 'Mission',
    finalizeTitle: 'Finalize the plan?',
    finalizeBody:
      'Finalizing locks the plan and moves the missions to execution. Check the schedule, crew and equipment before continuing.',
    finalizeAction: 'Finalize plan',
    finalizeBlockedHint:
      'Every task must be assigned before the plan can be finalized',
    noDeposit:
      'The customer has not accepted the quote yet, so there is no deposit to check.',
    paymentChecked:
      'Reconciled with VNPAY. The deposit status has been updated.',
    awaitingFinalPayment: 'Awaiting final payment',
    awaitingFinalPaymentBody:
      'Mission planning and resource assignments are complete. Resource confirmation will open after payment settles.',
    closeFormTitle: 'Close the mission form?',
    closeFormBody: 'Unsent data will not be saved.',
    closeFormAction: 'Close form',
    deleteDraft: 'Delete mission',
    deleteDraftTitle: (code: string) => `Delete mission ${code}?`,
    deleteDraftBody: 'Work items will return to the unassigned list. Assigned staff and equipment will be released.',
    closeFormLabel: 'Close form',
    createDialogAria: 'Create a mission for this order',
    createHeading: 'Create new mission',
    createSubtitle: 'Set the name, flight schedule, and tasks.',
    closeCreateAria: 'Close mission creation form',
    replaceCloseTitle: 'Close the replacement mission form?',
    replaceDialogAria: (code: string) =>
      `Create replacement mission for ${code}`,
    replaceHeading: (code: string) => `Create replacement mission for ${code}`,
    replaceSubtitle:
      'Set up the flight schedule, scope and task list again to replace the cancelled mission.',
    closeReplaceAria: 'Close replacement mission form',
    noMissions: 'No missions yet',
    permitEmptyHint: 'Plan and create missions before managing flight permits.',
    planEmptyHint:
      'Use the “Add mission” button above to create the first mission for this order.',
    openChecklist: (uncovered: number) =>
      `Open task list (${uncovered} unassigned)`,
    openChecklistTitle: 'Open task list',
    addMission: 'Add mission',
    uncoveredNote: (n: number) => `${n} task(s) are not assigned yet`,
  },
})
