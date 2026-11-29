import { afterEach, describe, expect, it } from 'vitest'
import { ApiError } from '../../../shared/api/httpClient'
import { setLanguage } from '../../../shared/i18n'
import { planningError } from './planningErrors'

const message = 'The rework Mission must be scheduled in the future'
const error = new ApiError(message, {
  status: 400, code: 'INVALID_REQUEST', method: 'PUT', path: '/api/missions/rework',
})
afterEach(() => setLanguage('vi'))
describe('rework schedule error localization', () => {
  it('keeps the specific scheduling guidance in Vietnamese instead of exposing backend English', () => {
    setLanguage('vi')
    expect(planningError(error)).toBe('Giờ cất cánh của nhiệm vụ thực hiện lại phải sau thời điểm hiện tại. Vui lòng chọn lại lịch bay.')
    expect(planningError(new Error(message))).toBe(planningError(error))
  })
  it('retains the server guidance in the English interface', () => {
    setLanguage('en')
    expect(planningError(error)).toBe(message)
  })
})
