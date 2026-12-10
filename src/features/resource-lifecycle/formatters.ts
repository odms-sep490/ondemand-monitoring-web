export function formatDateTimeOrUnknown(
  iso: string | null | undefined,
  unknownLabel = 'Chưa xác định',
): string {
  if (!iso) return unknownLabel
  const parsed = Date.parse(iso)
  if (!Number.isFinite(parsed)) return unknownLabel
  return new Date(parsed).toLocaleString('vi-VN')
}

const AUDIT_ACTOR_VI: Record<string, string> = {
  SYSTEM_MISSION_COMPLETION: 'Hệ thống (Hoàn thành nhiệm vụ)',
  SYSTEM: 'Hệ thống',
  SYSTEM_SCHEDULER: 'Hệ thống (Tự động)',
  SYSTEM_SEED: 'Dữ liệu khởi tạo',
  SEED: 'Dữ liệu khởi tạo',
}

export function auditActorVi(actorId: string | null | undefined): string {
  if (!actorId) return 'Hệ thống'
  return AUDIT_ACTOR_VI[actorId] ?? actorId
}

const REASON_VI: Record<string, string> = {
  MAINTENANCE_REQUIRED: 'Cần bảo trì định kỳ',
  MAINTENANCE_DUE_SOON: 'Sắp đến ngưỡng bảo trì',
  OPEN_MAINTENANCE_WORKFLOW: 'Đang trong quy trình bảo trì',
  DAILY_LIMIT_EXCEEDED: 'Vượt giới hạn giờ trong ngày',
  WEEKLY_LIMIT_EXCEEDED: 'Vượt giới hạn giờ trong tuần',
  MONTHLY_LIMIT_EXCEEDED: 'Vượt giới hạn giờ trong tháng',
  DAILY_WORKLOAD_LIMIT_EXCEEDED: 'Vượt giới hạn giờ làm trong ngày',
  DAILY_WORKLOAD_NEAR_LIMIT: 'Gần chạm ngưỡng giờ làm trong ngày',
  WEEKLY_WORKLOAD_LIMIT_EXCEEDED: 'Vượt giới hạn giờ làm trong tuần',
  WEEKLY_WORKLOAD_NEAR_LIMIT: 'Gần chạm ngưỡng giờ làm trong tuần',
  MONTHLY_WORKLOAD_LIMIT_EXCEEDED: 'Vượt giới hạn giờ làm trong tháng',
  MONTHLY_WORKLOAD_NEAR_LIMIT: 'Gần chạm ngưỡng giờ làm trong tháng',
  DEVICE_IN_MAINTENANCE: 'Thiết bị đang bảo trì',
  VERIFIED_USAGE_OR_POLICY_MISSING: 'Chưa có giờ bay để tính bảo trì',
  DEVICE_NOT_FOUND: 'Không tìm thấy thiết bị',
  STAFF_NOT_FOUND: 'Không tìm thấy nhân sự',
  PROJECTED_MISSION_EXCEEDS_REMAINING_MAINTENANCE_BUDGET:
    'Thời lượng nhiệm vụ vượt quỹ giờ bảo trì còn lại',
  TELEMETRY_GAP: 'Thiếu dữ liệu telemetry giữa chuyến bay',
  INCONSISTENT_FLIGHT_STATE: 'Trạng thái bay không nhất quán',
  GPS_JUMP: 'Tín hiệu GPS nhảy bất thường',
  AIRBORNE_DURATION_UNVERIFIED: 'Thời lượng bay chưa được xác thực',
  CONFLICTING_TELEMETRY: 'Dữ liệu telemetry xung đột',
}

const DEVICE_STATUS_VI: Record<string, string> = {
  MAINTENANCE: 'Drone đang bảo trì',
  OUT_OF_SERVICE: 'Drone đã ngừng dùng',
  OFFLINE: 'Drone mất kết nối',
  RESERVED: 'Drone đã được đặt trước',
  PREFLIGHT: 'Drone đang kiểm tra trước bay',
  IN_MISSION: 'Drone đang bay',
  ACTIVE_MISSION: 'Drone đang bay',
  RETURNING: 'Drone đang trở về',
  CHARGING: 'Drone đang sạc',
  IDLE_CHARGING: 'Drone đang sạc',
}

export function reasonVi(reason: string): string {
  if (REASON_VI[reason]) return REASON_VI[reason]
  if (reason.startsWith('DEVICE_STATUS_')) {
    const status = reason.slice('DEVICE_STATUS_'.length)
    return DEVICE_STATUS_VI[status] ?? 'Drone chưa sẵn sàng'
  }
  return reason
}
