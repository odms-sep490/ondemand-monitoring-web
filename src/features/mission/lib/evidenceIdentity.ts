import type {
  MissionChecklistEvidence,
} from '../types/checklistExecution'
export const mediaIdentity = (link: MissionChecklistEvidence) =>
  link.deliveryIdentity ?? `id:${link.mediaId}`
