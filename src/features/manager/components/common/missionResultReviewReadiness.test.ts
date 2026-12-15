import { afterEach, expect, it } from 'vitest'
import { setLanguage } from '../../../../shared/i18n'
import { ApiError } from '../../../../shared/api/httpClient'
import { missionResultReviewReadiness, missionResultReviewErrorMessage } from './missionResultReviewReadiness'
import type { MissionChecklistResponse } from '../../../mission/types/checklistExecution'

afterEach(() => setLanguage('vi'))
it.each(['vi','en'] as const)('blocks manager approval and explains a duplicate delivery selection in %s', lang => {
  setLanguage(lang)
  const checklist: MissionChecklistResponse={missionId:'m',legacySnapshot:false,readyForSubmission:true,
    readyForFinalApproval:false,blockingReasons:['CUSTOMER_MEDIA_ALREADY_SELECTED'],executions:[]}
  const result=missionResultReviewReadiness({missionId:'m',missionStatus:'COMPLETED',checklist})
  expect(result.ready).toBe(false)
  expect(result.reason).toContain(lang==='vi'?'Lựa chọn bàn giao đã thay đổi':'delivery selection changed')
  expect(missionResultReviewErrorMessage(new ApiError('private server details',
    {code:'CUSTOMER_MEDIA_ALREADY_SELECTED',status:409,method:'PUT',path:'/'}))).toBe(result.reason)
})
