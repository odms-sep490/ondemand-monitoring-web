import { getLanguage } from '../../../../shared/i18n'
import { missionApi } from '../../../mission/api/missionApi'
import { checklistExecutionApi } from '../../../mission/api/checklistExecutionApi'

// Both the cockpit and the laptop workflow must recheck the live evidence before return.
export async function finishMissionFlight(missionId: string) {
  const checklist =
    await checklistExecutionApi.getMissionChecklistExecutions(missionId)
  if (checklist.executions.length === 0) {
    throw new Error(
      getLanguage() === 'en'
        ? 'A checklist must be assigned before the flight can be completed.'
        : 'Phải gắn checklist trước khi có thể hoàn thành chuyến bay.',
    )
  }
  if (checklist.evidenceQuantity?.ready === false || !checklist.readyForSubmission) {
    throw new Error(
      getLanguage() === 'en'
        ? 'Complete every checklist item and attach enough distinct validated images/videos before finishing the flight.'
        : 'Hãy hoàn thành checklist, tải lên và gắn đủ ảnh/video riêng biệt trước khi hoàn thành chuyến bay.',
    )
  }
  await missionApi.markReturning(missionId)
  await missionApi.startPostflight(missionId)
}
