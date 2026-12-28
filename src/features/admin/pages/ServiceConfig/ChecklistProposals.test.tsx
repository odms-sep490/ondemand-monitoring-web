import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { apiRequest } from '../../../../shared/api/httpClient'
import ChecklistProposals, { type Comparison } from './ChecklistProposals'

vi.mock('../../../../shared/api/httpClient', () => ({ apiRequest: vi.fn() }))
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

const data: Comparison = {
  types: [
    { code: 'BUILDING', nameVi: 'Tòa nhà', nameEn: 'Building', active: true },
  ],
  profiles: [
    {
      id: 'p',
      code: 'AREA_MONITORING',
      catalogServiceId: null,
      nameVi: 'Khảo sát',
      nameEn: 'Survey',
      descriptionVi: '',
      descriptionEn: '',
      active: false,
      pilot: true,
      version: 1,
      blockers: [],
    },
  ],
  cells: [],
  proposals: [
    {
      code: 'GEN08',
      titleVi: 'Video quanh công trình',
      titleEn: 'Video',
      revision: 1,
      stage: 'PROPOSED',
      mediaType: 'VIDEO',
      imageCriterionVi: null,
      acceptanceVi: 'Đủ thời lượng',
      acceptanceEn: 'Full duration',
      profileIds: ['p'],
      origins: [
        {
          seedCode: 'S4021',
          decision: 'REVISE',
          definitionId: 'v',
          content: 'Quay video cũ',
          active: true,
          imageAssessmentEnabled: true,
        },
      ],
    },
    {
      code: 'INF01',
      titleVi: 'Tuyến đường',
      titleEn: 'Route',
      revision: 1,
      stage: 'DEFERRED',
      mediaType: 'IMAGE',
      imageCriterionVi: 'Nhìn rõ đường',
      acceptanceVi: 'Trọn tuyến',
      acceptanceEn: 'Full route',
      profileIds: ['q'],
      origins: [],
    },
  ],
}

it('compares original and proposed media and filters without writing', async () => {
  vi.mocked(apiRequest).mockResolvedValueOnce(data)
  render(<ChecklistProposals onClose={() => {}} />)
  expect(await screen.findByText(/S4021/)).toBeInTheDocument()
  expect(screen.getByText(/Không dùng AI/)).toBeInTheDocument()
  expect(screen.getByText(/INF01/)).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Tìm checklist'), {
    target: { value: 's4021' },
  })
  expect(screen.queryByText(/INF01/)).toBeNull()
  fireEvent.click(
    screen.getByRole('button', { name: /Khảo sát · Tòa nhà · Cần xem xét/ }),
  )
  expect(screen.getByText(/Chưa cấu hình quan hệ/)).toBeInTheDocument()
  expect(screen.getByText('Dịch vụ chưa bật')).toBeInTheDocument()
  expect(screen.queryByText(/INF01/)).toBeNull()
  expect(apiRequest).toHaveBeenCalledTimes(1)
  expect(apiRequest).toHaveBeenCalledWith(
    '/api/admin/monitoring-objects/checklist-proposals',
    expect.objectContaining({ signal: expect.anything() }),
  )
})
it('can retry failed reads', async () => {
  vi.mocked(apiRequest)
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce(data)
  render(<ChecklistProposals onClose={() => {}} />)
  fireEvent.click(await screen.findByText('Thử lại'))
  expect(await screen.findByText(/GEN08/)).toBeInTheDocument()
})
