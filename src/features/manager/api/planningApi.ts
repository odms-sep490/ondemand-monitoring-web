import { apiRequest } from '../../../shared/api/httpClient'
import type { MissionResponse } from '../types/missions'
import type { ChecklistAssignmentSelection, ExecutionPlan, MissionCancellationResponse, RevisionReasonRequest } from '../types/planning'

const orderPath = (id: string) => `/api/orders/${encodeURIComponent(id)}`
const missionPath = (id: string) => `/api/missions/${encodeURIComponent(id)}`

export const planningApi = {
  cancelDraftMission: (id: string) =>
    apiRequest<void>(missionPath(id), { method: 'DELETE' }),
  getOrderMissions: (id: string, signal?: AbortSignal) => apiRequest<MissionResponse[]>(`${orderPath(id)}/missions`, { signal }),
  getExecutionPlan: (id: string, signal?: AbortSignal) => apiRequest<ExecutionPlan>(`${orderPath(id)}/execution-plan`, { signal }),
  getAssignments: (id: string, signal?: AbortSignal) => apiRequest<ChecklistAssignmentSelection>(`${missionPath(id)}/checklist-assignments`, { signal }),
  updateMissionChecklistAssignments: (id: string, expectedPlanRevision: number, itemIds: string[]) => apiRequest<ChecklistAssignmentSelection>(`${missionPath(id)}/checklist-assignments`, {
    method: 'PUT', body: { expectedPlanRevision, items: itemIds.map(orderChecklistItemId => ({ orderChecklistItemId })) },
  }),
  finalizeExecutionPlan: (
    id: string,
    expectedPlanRevision: number,
    reworkCaseId?: string,
  ) =>
    reworkCaseId
      ? apiRequest<void>(
          `/api/manager/result-revision-cases/${encodeURIComponent(reworkCaseId)}/rework-plan/finalize`,
          {
            method: 'POST',
            body: { expectedPlanRevision, decompositionConfirmed: true },
          },
        )
      : apiRequest<ExecutionPlan>(`${orderPath(id)}/execution-plan/finalize`, {
          method: 'POST',
          body: { expectedPlanRevision, decompositionConfirmed: true },
        }),
  amendExecutionPlan: (id: string, request: RevisionReasonRequest) => apiRequest<{ orderId: string; executionPlanStatus: 'DRAFT'; executionPlanRevision: number; amendedAt: string; amendmentReason: string }>(`${orderPath(id)}/execution-plan/amend`, { method: 'POST', body: request }),
  cancelMission: (id: string, request: RevisionReasonRequest) => apiRequest<MissionCancellationResponse>(`${missionPath(id)}/cancel`, { method: 'POST', body: request }),
}
