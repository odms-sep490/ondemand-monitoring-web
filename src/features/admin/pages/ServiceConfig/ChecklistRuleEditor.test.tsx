import { afterEach, it, vi, expect } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { apiRequest } from '../../../../shared/api/httpClient'
import { ChecklistRuleEditor } from './ChecklistRuleEditor'
vi.mock('../../../../shared/api/httpClient', () => ({ apiRequest: vi.fn() }))
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})
const view = {
  version: 0,
  history: [],
  fields: [{ code: 'FLOORS', kind: 'INTEGER', nameVi: 'Số tầng' }],
}
async function open() {
  vi.mocked(apiRequest).mockResolvedValueOnce(view)
  render(
    <ChecklistRuleEditor
      profileId="svc"
      code="GEN01"
      typeCode="BUILDING"
      typeName="Tòa nhà"
      revision={1}
      video={false}
      deferred={false}
    />,
  )
  fireEvent.click(screen.getByText('Cấu hình quy tắc'))
  await screen.findByLabelText('Mức áp dụng')
}
it('checks bounds and sends typed conditions only after explicit confirmation', async () => {
  await open()
  fireEvent.change(screen.getByLabelText('Tối thiểu'), {
    target: { value: '3' },
  })
  expect(screen.getByText('Phát hành…').closest('button')).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Mặc định'), {
    target: { value: '4' },
  })
  fireEvent.change(screen.getByLabelText('Mức áp dụng'), {
    target: { value: 'CONDITIONAL' },
  })
  fireEvent.change(screen.getByLabelText('Giá trị'), { target: { value: '7' } })
  const next = {
    library: 'SERVICE_ONLY',
    allowException: false,
    mode: 'CONDITIONAL',
    count: { min: 3, standard: 4, max: 10 },
    condition: { field: 'FLOORS', op: 'EQ', value: 7 },
    seconds: null,
  }
  vi.mocked(apiRequest).mockResolvedValueOnce({
    next,
    affectedTypes: ['BUILDING'],
    warnings: ['CONFLICT:GEN01'],
    previewToken: 'valid',
  })
  fireEvent.click(screen.getByText('Phát hành…'))
  expect(await screen.findByText(/Giới hạn xung đột/)).toBeInTheDocument()
  expect(apiRequest).toHaveBeenCalledTimes(2)
  vi.mocked(apiRequest).mockResolvedValueOnce({
    ...view,
    version: 1,
    published: { policy: next },
  })
  fireEvent.click(screen.getByText('Xác nhận · Phát hành'))
  expect(await screen.findByText(/Thành công/)).toBeInTheDocument()
  expect(apiRequest).toHaveBeenLastCalledWith(
    expect.stringMatching(/checklist-rules$/),
    expect.objectContaining({
      method: 'PUT',
      body: expect.objectContaining({
        version: 0,
        policy: next,
        previewToken: 'valid',
      }),
    }),
  )
})
it('invalidates a preview on edit and resets when changing scope', async () => {
  await open()
  vi.mocked(apiRequest).mockResolvedValueOnce({
    affectedTypes: [],
    warnings: [],
    previewToken: 'old',
  })
  fireEvent.click(screen.getByText('Lưu nháp…'))
  await screen.findByText('Xác nhận · Lưu nháp')
  fireEvent.change(screen.getByLabelText('Tối đa'), { target: { value: '9' } })
  expect(screen.queryByText('Xác nhận · Lưu nháp')).toBeNull()
  vi.mocked(apiRequest).mockResolvedValueOnce({ ...view, fields: [] })
  fireEvent.change(screen.getByLabelText('Phạm vi'), {
    target: { value: 'all' },
  })
  expect(await screen.findByLabelText('Tối đa')).toHaveValue(10)
  expect(screen.getByText('Theo điều kiện')).toBeDisabled()
})
