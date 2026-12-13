import { ConfigProvider } from 'antd'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { setLanguage } from '../../shared/i18n/languageStore'
import {
  contractTemplateApi as api,
  type ContractTemplate,
} from './contractTemplateApi'
import { ContractTemplateDownload } from './ContractTemplateDownload'
import { ContractTemplateTab } from '../admin/pages/OperatingConfig/components/ContractTemplateTab'
import * as http from '../../shared/api/httpClient'

const first: ContractTemplate = {
  id: 't1',
  version: 1,
  versionNumber: 1,
  name: 'Hợp đồng dịch vụ',
  status: 'ACTIVE',
  fileSize: 1024,
  originalFileName: 'contract.docx',
  createdBy: 'Admin',
  updatedBy: 'Admin',
  createdAt: '2026-12-12T00:00:00Z',
  updatedAt: '2026-12-12T00:00:00Z',
}
afterEach(() => vi.restoreAllMocks())

it('keeps the order usable without a published template and retries', async () => {
  const current = vi
    .spyOn(api, 'current')
    .mockResolvedValueOnce(null)
    .mockResolvedValue(first)
  render(<ContractTemplateDownload orderId="o" />)
  expect(await screen.findByText(/Chưa có mẫu hợp đồng/)).toBeVisible()
  expect(screen.queryByRole('button', { name: /Tải mẫu hợp đồng/ })).toBeNull()
  fireEvent.click(screen.getByText('Tải lại'))
  expect(await screen.findByText(/V1 · Hợp đồng/)).toBeVisible()
  expect(current).toHaveBeenCalledTimes(2)
})

it('requests the displayed version and reloads on conflict without silently downloading a new version', async () => {
  vi.spyOn(api, 'current')
    .mockResolvedValueOnce(first)
    .mockResolvedValue({ ...first, id: 't2', versionNumber: 2 })
  const download = vi
    .spyOn(api, 'downloadForOrder')
    .mockRejectedValue({ status: 409 })
  render(<ContractTemplateDownload orderId="o" />)
  fireEvent.click(
    await screen.findByRole('button', { name: /Tải mẫu hợp đồng/ }),
  )
  expect(await screen.findByText(/V2 · Hợp đồng/)).toBeVisible()
  expect(screen.getByRole('alert')).toHaveTextContent('Mẫu đã thay đổi')
  expect(download).toHaveBeenCalledWith('o', 't1')
  expect(download).toHaveBeenCalledTimes(1)
})

it('only offers edit and publication for a draft and supports English', async () => {
  setLanguage('en')
  vi.spyOn(api, 'list').mockResolvedValue([
    first,
    { ...first, id: 't2', status: 'DRAFT', versionNumber: 2 },
    { ...first, id: 't3', status: 'ARCHIVED', versionNumber: 3 },
  ])
  render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <ContractTemplateTab />
    </ConfigProvider>,
  )
  expect(await screen.findByText('Edit draft')).toBeVisible()
  expect(screen.getAllByText('Activate')).toHaveLength(1)
  expect(screen.getAllByText('Download')).toHaveLength(3)
  expect(screen.getAllByText('Deactivate')).toHaveLength(1)
  fireEvent.click(screen.getByText('Edit draft'))
  await waitFor(() =>
    expect(screen.getByDisplayValue(first.name)).toBeVisible(),
  )
  expect(screen.queryByLabelText(/Word file/)).toBeNull()
})

it('validates files before upload and sends an opt-in activation', async () => {
  vi.spyOn(api, 'list').mockResolvedValue([])
  const upload = vi.spyOn(api, 'upload').mockResolvedValue(first)
  render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <ContractTemplateTab />
    </ConfigProvider>,
  )
  await screen.findByText('Chưa có phiên bản nào.')
  fireEvent.click(screen.getByRole('button', { name: /Tải mẫu mới lên/ }))
  fireEvent.change(await screen.findByLabelText(/Tên mẫu hợp đồng/), {
    target: { value: first.name },
  })
  const input = screen.getByLabelText(/Tệp Word/)
  fireEvent.change(input, {
    target: { files: [new File(['data'], 'bad.pdf')] },
  })
  fireEvent.click(screen.getByText('Lưu'))
  await waitFor(() =>
    expect(screen.getByText(/Chọn tệp DOCX hợp lệ/)).toBeVisible(),
  )
  expect(upload).not.toHaveBeenCalled()
  const file = new File(['data'], 'new.docx')
  fireEvent.change(input, { target: { files: [file] } })
  expect(screen.getByText(file.name)).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Bỏ tệp' }))
  expect(screen.queryByText(file.name)).toBeNull()
  fireEvent.change(input, { target: { files: [file] } })
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByText('Lưu'))
  await waitFor(() =>
    expect(upload).toHaveBeenCalledWith(
      expect.objectContaining({ name: first.name }),
      file,
      true,
    ),
  )
})

it('sends versioned template endpoints and multipart metadata without calling contract issue', async () => {
  const request = vi.spyOn(http, 'apiRequest').mockResolvedValue(first)
  await api.upload({ name: 'Test' }, new File(['data'], 'sample.docx'), false)
  const body = request.mock.calls[0][1]?.body as FormData
  expect(body.get('activate')).toBe('false')
  expect((body.get('file') as File).name).toBe('sample.docx')
  await api.change(first, 'archive')
  expect(request).toHaveBeenLastCalledWith(
    '/api/admin/contract-templates/t1/archive',
    { method: 'POST', query: { version: 1 } },
  )
  request.mockResolvedValue({
    url: 'javascript:invalid',
    fileName: 'test.docx',
  })
  await expect(api.downloadForOrder('order/1', 't1')).rejects.toThrow(
    'Invalid download link',
  )
  expect(request).toHaveBeenLastCalledWith(
    '/api/orders/order%2F1/contract-template/download',
    { method: 'POST', query: { templateId: 't1' } },
  )
})
