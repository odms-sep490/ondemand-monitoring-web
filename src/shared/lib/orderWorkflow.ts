export const workflowStages = {
  SUBMITTED: ['Đã gửi đơn', 'Submitted'],
  INITIAL_REVIEW: ['Kiểm tra sơ bộ', 'Initial review'],
  FEASIBILITY_REVIEW: ['Đánh giá khả thi', 'Feasibility review'],
  SURVEY: ['Khảo sát hiện trường', 'Site survey'],
  SCOPE_PREPARATION: ['Chuẩn bị phạm vi', 'Scope preparation'],
  WAITING_CUSTOMER_RESPONSE: [
    'Chờ khách hàng phản hồi',
    'Waiting for customer',
  ],
  SCOPE_CONFIRMATION: ['Xác nhận phạm vi', 'Scope confirmation'],
  READY_FOR_QUOTATION: ['Sẵn sàng báo giá', 'Ready for quotation'],
  FINISHED: ['Đã kết thúc', 'Closed'],
} as const

export const workflowActions = {
  CLAIM: ['Tiếp nhận đơn', 'Claim order'],
  ASSIGN: ['Phân công', 'Assign manager'],
  COMPLETE_INITIAL: ['Hoàn tất kiểm tra sơ bộ', 'Complete initial review'],
  REQUIRE_SURVEY: ['Yêu cầu khảo sát', 'Request a survey'],
  WAIVE_SURVEY: ['Miễn khảo sát', 'Waive survey'],
  REUSE_SURVEY: ['Dùng kết quả khảo sát cũ', 'Reuse survey'],
  COMPLETE_SURVEY: ['Hoàn tất khảo sát', 'Complete survey'],
  SEND_PROPOSAL: ['Gửi đề xuất', 'Send proposal'],
  WITHDRAW_PROPOSAL: ['Rút đề xuất','Withdraw proposal'],
  INHERIT_CONFIRMATION: ['Giữ phạm vi đã xác nhận', 'Keep confirmed scope'],
  REQUEST_INFO: ['Yêu cầu bổ sung', 'Request information'],
  RESPOND: ['Bổ sung thông tin', 'Provide information'],
  WITHDRAW_INFO: ['Thu hồi yêu cầu bổ sung','Withdraw request'],
  ACCEPT_PROPOSAL: ['Đồng ý đề xuất', 'Accept proposal'],
  REQUEST_CHANGES: ['Yêu cầu chỉnh sửa', 'Request changes'],
  COMPLETE_REVIEW: ['Hoàn tất xem xét', 'Complete review'],
  REASSESS: ['Đánh giá lại', 'Reassess'],
  REJECT: ['Từ chối đơn', 'Reject order'],
  CANCEL: ['Hủy đơn', 'Cancel order'],
} as const

export const workflowMessages = {
  MODULE_DISABLED: ['Bước này đang tạm đóng.', 'This step is disabled.'],
  ACTIONS_UNAVAILABLE: [
    'Chưa tải được thao tác. Hãy tải lại đơn.',
    'Actions unavailable. Reload the order.',
  ],
  ACCESS_DENIED: [
    'Bạn không có quyền thực hiện bước này.',
    'You cannot perform this step.',
  ],
  RESOURCE_NOT_FOUND: [
    'Không tìm thấy đơn được phép xem.',
    'Order unavailable.',
  ],
  INVALID_REQUEST: [
    'Thao tác không phù hợp với bước hiện tại.',
    'Action unavailable at this stage.',
  ],
  CONCURRENT_UPDATE: [
    'Đơn đã thay đổi. Hãy tải lại trước khi tiếp tục.',
    'Order changed. Reload before continuing.',
  ],
  WAITING_MANAGER: ['Đang chờ quản lý xử lý.', 'Waiting for the manager.'],
  WAITING_CUSTOMER: [
    'Đang chờ khách hàng phản hồi.',
    'Waiting for the customer.',
  ],
  READY: [
    'Đã hoàn tất xem xét trước báo giá.',
    'Pre-quotation review completed.',
  ],
  FINISHED: ['Đơn đã kết thúc xử lý.', 'This order is closed.'],
} as const

export type WorkflowAction = keyof typeof workflowActions
export type WorkflowStage = keyof typeof workflowStages
export type WorkflowError = keyof typeof workflowMessages
export type OrderWorkflow = {
  stage: WorkflowStage
  status: 'PENDING' | 'UNDER_REVIEW' | 'NEEDS_INFO' | 'REJECTED' | 'CANCELLED'
  responsibleRole?: 'MANAGER' | 'CUSTOMER' | null
  dueAt?: string | null
  orderVersion: number
  workflowVersion: number
  primaryAction?: WorkflowAction | null
  availableActions: WorkflowAction[]
  blockedReason?: WorkflowError | null
}
