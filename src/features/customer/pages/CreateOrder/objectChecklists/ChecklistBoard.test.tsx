import { taskGuide } from './taskExamples'
import { afterEach, expect, it, vi } from 'vitest'
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from '@testing-library/react'
import {
  ChecklistPreview,
  type Choice,
  type Result,
  type Source,
} from './ChecklistPreview'
import { ConfirmProvider } from '../../../../../shared/components/ui/ConfirmDialog'
import fixture from '../objectServices/draft-v2.fixture.json'
import type { BodyV2 } from '../objects/draft'
vi.mock('./contract', () => ({
  loadChecklistFeatures: async () => ({ enabled: true }),
}))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})
function setup(blocking: string[] = [], choices: Choice[] = []) {
  const change = vi.fn(),
    finish = vi.fn()
  const first: Source = {
    applicationId: 'a',
    serviceId: 'A',
    selected: true,
    intent: 'DEFAULT',
    outcome: 'REQUIRED',
    conditional: false,
    allowException: true,
  }
  const second: Source = {
    ...first,
    applicationId: 'b',
    serviceId: 'B',
    outcome: 'RECOMMENDED',
    allowException: false,
  }
  const task = {
    objectId: fixture.objects[0].id,
    titleVi: 'Tổng quan',
    titleEn: 'Overview',
    media: 'IMAGE' as const,
    similar: false,
    code: 'GEN01',
    sources: [first, second],
  }
  const result: Result = {
    tasks: [
      task,
      {
        ...task,
        titleVi: 'Chi tiết mái',
        code: 'GEN02',
        sources: [
          {
            ...second,
            library: 'REVIEW_REQUIRED',
            outcome: 'OPTIONAL',
            selected: false,
          },
        ],
      },
    ],
    uncovered: [],
    advice: [],
    blocking,
  }
  render(
    <ChecklistPreview
      id="d"
      version={5}
      tr={(v) => v}
      serviceName={(x) => x}
      body={fixture as unknown as BodyV2}
      editor={{ result, choices, pending: false, change, finish }}
    />,
  )
  return { change, finish }
}
it('names the filter, search and details and exposes active state', () => {
  setup()
  expect(screen.getByRole('navigation', { name: 'Lọc công việc' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Theo dịch vụ' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(
    screen.getByRole('button', { name: 'Chi tiết · Tổng quan' }),
  ).toBeTruthy()
  fireEvent.change(screen.getByRole('textbox', { name: 'Tìm công việc' }), {
    target: { value: 'missing' },
  })
  expect(screen.getByText('Không có hạng mục phù hợp.')).toBeTruthy()
})

it('preserves ten customer photos on deselection and locks required sources', () => {
  const choice: Choice = {
    applicationId: 'b',
    code: 'GEN01',
    intent: 'DEFAULT',
    evidence: [{ key: 'MAIN', images: 10 }],
  }
  const { change } = setup([], [choice])
  expect(screen.getByRole('checkbox', { name: /A · Bắt buộc/ })).toBeDisabled()
  fireEvent.click(screen.getByRole('checkbox', { name: /B · Đề xuất/ }))
  expect(change).toHaveBeenCalledWith([{ ...choice, intent: 'DESELECTED' }])
})
it('shows only allowed extras in library and selects by source', () => {
  const { change } = setup()
  expect(screen.queryByText('Chi tiết mái')).toBeNull()
  fireEvent.click(screen.getByText('Thêm công việc'))
  expect(screen.getByText('Chi tiết mái')).toBeTruthy()
  expect(screen.queryByText('Tổng quan')).toBeNull()
  fireEvent.click(screen.getByRole('checkbox', { name: /Cần duyệt/ }))
  expect(change).toHaveBeenCalledWith([
    expect.objectContaining({
      code: 'GEN02',
      applicationId: 'b',
      intent: 'SELECTED',
    }),
  ])
})
it('accepts defaults once and blocks missing angles', () => {
  const { finish } = setup()
  fireEvent.click(screen.getByText('Tiếp tục'))
  expect(finish).toHaveBeenCalledOnce()
  cleanup()
  setup(['ANGLE_MISSING'])
  expect(
    screen.getByText('Tiếp tục').closest('button'),
  ).toBeDisabled()
})
it('requires an exception reason and does not deselect', async () => {
  const { change } = setup()
  fireEvent.click(screen.getByText('Ngoại lệ'))
  const reason = await screen.findByPlaceholderText('Lý do xin ngoại lệ')
  expect(screen.getByText('Yêu cầu ngoại lệ').closest('button')).toBeDisabled()
  fireEvent.change(reason, { target: { value: 'Khu vực hạn chế' } })
  fireEvent.click(screen.getByText('Yêu cầu ngoại lệ'))
  expect(change).toHaveBeenCalledWith([
    expect.objectContaining({
      intent: 'DEFAULT',
      exceptionReason: 'Khu vực hạn chế',
    }),
  ])
})

it('shows one guide for a merged task and matches unaccented searches', () => {
  setup()
  expect(screen.getByText('Dùng chung cho 2 dịch vụ')).toBeTruthy()
  expect(screen.getByText(/Lấy trọn đối tượng/)).toBeTruthy()
  fireEvent.change(screen.getByRole('textbox', { name: 'Tìm công việc' }), {
    target: { value: 'tong quan' },
  })
  expect(screen.getByText('Tổng quan')).toBeTruthy()
})
it('covers every standard task family and leaves unknown codes to the catalog', () => {
  const families = {
    GEN: 8,
    EXT: 3,
    CON: 5,
    AGR: 3,
    FOR: 4,
    INF: 4,
    LAND: 4,
    ROOF: 4,
    WAT: 3,
  }
  for (const [prefix, max] of Object.entries(families)) {
    for (let i = 1; i <= max; i++) {
      const code = prefix + '0' + i
      expect(taskGuide(code, 'BUILDING', (vi) => vi)?.service).toBeTruthy()
      expect(taskGuide(code, 'BUILDING', (_, en) => en)?.example).toBeTruthy()
    }
  }
  expect(taskGuide('GEN01', 'SPORTS', (vi) => vi)?.example).toContain('mặt sân')
  expect(taskGuide('FUTURE', 'OTHER', (vi) => vi)).toBeNull()
})

it('selects a task from its details and returns to the same list', async () => {
  const { change } = setup()
  fireEvent.click(screen.getByText('Thêm công việc'))
  fireEvent.click(
    screen.getByRole('button', { name: 'Chi tiết · Chi tiết mái' }),
  )
  fireEvent.click(
    await screen.findByRole('checkbox', { name: /Chọn công việc này ·/ }),
  )
  expect(change).toHaveBeenCalledWith([
    expect.objectContaining({
      applicationId: 'b',
      code: 'GEN02',
      intent: 'SELECTED',
    }),
  ])
  fireEvent.click(screen.getByText('Quay lại danh sách'))
  expect(
    screen.getByRole('button', { name: 'Thêm công việc' }),
  ).toHaveAttribute('aria-pressed', 'true')
})

it('customizes prefilled suggestion with editable fields and adds new custom checklist', () => {
  const saveRequests = vi.fn()
  const change = vi.fn()
  const task = {
    objectId: fixture.objects[0].id,
    titleVi: 'Tổng quan',
    titleEn: 'Overview',
    descriptionVi: 'Bay tổng quan khu vực',
    acceptanceVi: 'Thấy rõ toàn bộ khu vực',
    media: 'IMAGE' as const,
    similar: false,
    code: 'GEN01',
    sources: [
      {
        applicationId: 'a',
        serviceId: 'A',
        selected: true,
        intent: 'DEFAULT' as const,
        outcome: 'REQUIRED' as const,
        conditional: false,
        allowException: false,
      },
    ],
  }
  render(
    <ChecklistPreview
      id="d"
      version={5}
      tr={(v) => v}
      serviceName={(x) => x}
      body={fixture as unknown as BodyV2}
      editor={{
        result: { tasks: [task], uncovered: [], advice: [] },
        choices: [],
        pending: false,
        change,
        requests: [],
        saveRequests,
      }}
    />,
  )
  expect(screen.queryByLabelText('Hạng mục thực hiện')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /Chỉnh sửa/ }))
  expect(screen.queryByRole('button', { name: /Khôi phục gợi ý/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Lưu hạng mục' }))
  expect(saveRequests).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: /Chỉnh sửa/ }))
  fireEvent.change(screen.getByLabelText('Hạng mục thực hiện'), {
    target: { value: 'Tổng quan mặt sân' },
  })
  expect(screen.getByRole('button', { name: /Khôi phục gợi ý/ })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Lưu hạng mục' }))
  expect(saveRequests).toHaveBeenCalledWith(
    [
      expect.objectContaining({
        kind: 'WORK',
        sourceCode: 'GEN01',
        name: 'Tổng quan mặt sân',
        description: 'Bay tổng quan khu vực',
        expectedResult: 'Thấy rõ toàn bộ khu vực',
      }),
    ],
    [
      {
        applicationId: 'a',
        code: 'GEN01',
        intent: 'DESELECTED',
      },
    ],
  )
})

it('reorders checklists up and down when move buttons are clicked', () => {
  const saveRequests = vi.fn()
  const change = vi.fn()
  const task1 = {
    objectId: fixture.objects[0].id,
    code: 'GEN01',
    titleVi: 'Chụp tổng quan',
    titleEn: 'Overview photo',
    media: 'IMAGE' as const,
    similar: false,
    sources: [
      {
        applicationId: 'a',
        serviceId: 'A',
        selected: true,
        intent: 'DEFAULT' as const,
        outcome: 'REQUIRED' as const,
        conditional: false,
        allowException: false,
      },
    ],
  }
  const task2 = {
    ...task1,
    code: 'GEN02',
    titleVi: 'Ghi nhận chi tiết',
    titleEn: 'Detail photo',
  }
  render(
    <ChecklistPreview
      id="d"
      version={5}
      tr={(v) => v}
      serviceName={(x) => x}
      body={fixture as unknown as BodyV2}
      editor={{
        result: { tasks: [task1, task2], uncovered: [], advice: [] },
        choices: [],
        pending: false,
        change,
        requests: [],
        saveRequests,
      }}
    />,
  )
  const downButtons = screen.getAllByLabelText('Di chuyển xuống')
  fireEvent.click(downButtons[0])
  expect(saveRequests).toHaveBeenCalledWith([], [], {
    [fixture.objects[0].id]: ['GEN02', 'GEN01'],
  })
})

it('resets object choices, custom items, and order directly without opening review modal', async () => {
  const saveRequests = vi.fn()
  const change = vi.fn()
  const review = vi.fn()
  const appId = fixture.serviceApplications[0].applicationId
  const task = {
    objectId: fixture.objects[0].id,
    code: 'GEN01',
    titleVi: 'Chụp tổng quan',
    titleEn: 'Overview photo',
    media: 'IMAGE' as const,
    similar: false,
    sources: [
      {
        applicationId: appId,
        serviceId: fixture.serviceApplications[0].serviceId,
        selected: true,
        intent: 'DEFAULT' as const,
        outcome: 'REQUIRED' as const,
        conditional: false,
        allowException: false,
      },
    ],
  }
  render(
    <ConfirmProvider>
      <ChecklistPreview
        id="d"
        version={5}
        tr={(v) => v}
        serviceName={(x) => x}
        body={fixture as unknown as BodyV2}
        editor={{
          result: { tasks: [task], uncovered: [], advice: [] },
          choices: [{ applicationId: appId, code: 'GEN01', intent: 'DESELECTED' }],
          pending: false,
          change,
          review,
          checklistOrder: { [fixture.objects[0].id]: ['GEN01'] },
          requests: [
            {
              original: {
                requestId: 'custom-1',
                kind: 'WORK',
                name: 'Mục thêm mới',
                description: 'Mô tả thêm',
                priority: 'NORMAL',
                images: 2,
                adviceFields: [],
                targets: [
                  {
                    level: 'SERVICE',
                    objectId: fixture.objects[0].id,
                    applicationId: appId,
                  },
                ],
              },
            },
          ],
          saveRequests,
        }}
      />
    </ConfirmProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Đặt lại lựa chọn' }))
  fireEvent.click(
    await screen.findByRole('button', { name: 'Đặt lại hạng mục đối tượng' }),
  )
  await waitFor(() =>
    expect(saveRequests).toHaveBeenCalledWith([], [], undefined),
  )
  expect(review).not.toHaveBeenCalled()
})
