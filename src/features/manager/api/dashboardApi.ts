import { apiRequest } from '../../../shared/api/httpClient'
import type { ManagerDashboardResponse } from '../types/dashboard'

/** Aggregate operational dashboard backed by the Spring Manager API. */
export const managerApi = {
  getDashboard(
    range = '30D',
    signal?: AbortSignal,
    dates?: { from: string; to: string },
  ): Promise<ManagerDashboardResponse> {
    const query = new URLSearchParams({ range })
    if (dates) {
      query.set('from', dates.from)
      query.set('to', dates.to)
    }
    return apiRequest<ManagerDashboardResponse>(
      `/api/manager/dashboard?${query}`,
      {
        signal,
      },
    )
  },
}
