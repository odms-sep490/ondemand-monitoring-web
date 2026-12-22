import type { ManagerMissionAction } from '../manager/api/missionActionsApi'
import type { UserRole } from '../auth/types'

export type NotificationType =
  | 'MANAGER_MISSION_ACTION_REQUIRED'
  | 'ORDER_CONTRACT_ISSUED'
  | 'ORDER_CONTRACT_SUBMITTED'
  | 'ORDER_CONTRACT_CHANGES_REQUESTED'
  | 'ORDER_CONTRACT_CONFIRMED'
  | 'ORDER_CREATED'
  | 'ORDER_INFORMATION_SUBMITTED'
  | 'ORDER_UNDER_REVIEW'
  | 'ORDER_NEEDS_INFO'
  | 'ORDER_APPROVED'
  | 'ORDER_REJECTED'
  | 'ORDER_IN_PROGRESS'
  | 'ORDER_COMPLETED'
  | 'ORDER_CANCELLED'
  | 'ORDER_DEPOSIT_PAID'
  | 'ORDER_DEPOSIT_REQUIRED'
  | 'ORDER_RESULT_AVAILABLE'
  | 'ORDER_QUOTE_APPROVED'
  | 'ORDER_FINAL_PAYMENT_REQUIRED'
  | 'ORDER_SUPPLEMENTARY_QUOTE_REQUESTED'
  | 'ORDER_SUPPLEMENTARY_QUOTE_SENT'
  | 'ORDER_SUPPLEMENTARY_QUOTE_ACCEPTED'
  | 'ORDER_SUPPLEMENTARY_QUOTE_REJECTED'
  | 'ORDER_SUPPLEMENTARY_QUOTE_PAID'
  | 'MISSION_ASSIGNED'
  | 'MISSION_DRONE_REPLACED'
  | 'MISSION_STAFF_ACCEPTED'
  | 'MISSION_STAFF_REPLACEMENT_REQUIRED'
  | 'MISSION_DRONE_REPLACEMENT_REQUIRED'
  | 'MISSION_COMPLETED'
  | 'MISSION_REVIEW_REQUIRED'
  | 'MISSION_WARNING'
  | 'ORDER_FEEDBACK_REQUESTED'
  | 'ORDER_FEEDBACK_LOW_RATING'
  | 'MAINTENANCE_HANDOVER_SENT'
  | 'MAINTENANCE_RETURN_SUBMITTED'
  | 'MAINTENANCE_REWORK_REQUIRED'
  | 'MAINTENANCE_ACCEPTED'
  | 'MAINTENANCE_QUEUE_AVAILABLE'
  | 'MAINTENANCE_UNCLAIMED'
  | 'SYSTEM_UPDATE'

export type AppNotification = {
  action?: ManagerMissionAction | null
  id: string
  type: NotificationType
  entityId: string
  relatedEntityId?: string
  reference: string
  createdAt: string
  actorName?: string | null
  amount?: number | null
}

export type NotificationFeed = { items: AppNotification[] }

export type NotificationRole = Extract<
  UserRole,
  'CUSTOMER' | 'STAFF' | 'MANAGER' | 'ADMIN'
>
