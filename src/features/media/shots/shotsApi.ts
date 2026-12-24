import { apiRequest } from '../../../shared/api/httpClient'
import type { ShotList } from './types'

export const shotsApi = {
  forOrder: (orderId: string, signal?: AbortSignal) =>
    apiRequest<ShotList>(`/api/orders/${encodeURIComponent(orderId)}/shots`, { signal }),
  forMission: (missionId: string, signal?: AbortSignal) =>
    apiRequest<ShotList>(`/api/operator/missions/${encodeURIComponent(missionId)}/shots`, { signal }),
  /** A null shotId removes the link between the media file and its shot. */
  attach: (missionId: string, mediaId: string, shotId: string | null) =>
    apiRequest<ShotList>(
      `/api/operator/missions/${encodeURIComponent(missionId)}/media/${encodeURIComponent(mediaId)}/shot`,
      { method: 'PUT', body: { shotId } },
    ),
}
