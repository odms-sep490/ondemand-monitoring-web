import { apiRequest } from '../../../shared/api/httpClient'
import { managerHref } from '../routes'

export type ManagerMissionAction = {
  id: string
  kind: 'CUSTOMER_REVISION' | 'REWORK_PLANNING' | 'INSPECTION_FLIGHT_PLANNING'
  missionId: string
  orderId: string
  reference: string
  sourceMissionId: string
  revisionCaseId?: string | null
  correctionId?: string | null
  occurredAt: string
}
export const missionActionsApi = {
  list: (signal?: AbortSignal) => apiRequest<ManagerMissionAction[]>('/api/manager/mission-actions', { signal }),
}
export function managerMissionActionHref(action: ManagerMissionAction): string {
  if (action.kind === 'INSPECTION_FLIGHT_PLANNING' && action.correctionId)
    return managerHref({ screen: 'inspectionPlanning', orderId: action.orderId, sourceMissionId: action.sourceMissionId, correctionId: action.correctionId })
  if (action.kind === 'REWORK_PLANNING' && action.revisionCaseId)
    return managerHref({ screen: 'missionCreate', orderId: action.orderId, reworkCaseId: action.revisionCaseId })
  return managerHref({ screen: 'missionDetail', missionId: action.sourceMissionId }) + '?tab=result' + (action.revisionCaseId ? `&revision=${encodeURIComponent(action.revisionCaseId)}` : '')
}
