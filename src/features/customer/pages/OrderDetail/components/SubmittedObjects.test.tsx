import { it, expect, afterEach } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import {
  setHttpTransport,
  resetHttpTransport,
} from '../../../../../shared/api/httpClient'
import { setLanguage } from '../../../../../shared/i18n'
import { SubmittedObjects } from './SubmittedObjects'
afterEach(() => {
  cleanup()
  resetHttpTransport()
})
function show(scopeId = 'scope') {
  setLanguage('vi')
  const objects = ['a', 'b'].map((id) => ({
    id,
    name: 'Nhà A',
    typeCode: 'BUILDING',
  }))
  const scope = {
    entry: { id: 'scope' },
    body: {
      schemaVersion: 2,
      objects,
      serviceApplications: objects.map((o) => ({
        objectId: o.id,
        applicationId: o.id,
      })),
      customServiceRequests: [],
    },
    serviceSnapshot: {
      applications: {
        a: { service: { nameVi: 'Kiểm tra mái' } },
        b: { service: { nameVi: 'Khảo sát' } },
      },
    },
  }
  const checklist = {
    revision: 2,
    scopeId,
    items: [
      {
        id: 'i',
        objectId: 'a',
        title: 'Chụp mái',
        description: 'Chụp toàn bộ bề mặt mái từ trên cao.',
        expectedOutputs: ['Ảnh sắc nét toàn mái'],
        images: 3,
        sources: [{ applicationId: 'a' }],
      },
    ],
    requests: [
      {
        id: 'one',
        kind: 'WORK',
        name: 'Chụp cổng',
        description: 'Chụp cổng chính và lối vào.',
        angles: 'Nghiêng 45 độ',
        location: 'Phía trước cổng',
        expectedResult: 'Thấy rõ biển hiệu cổng',
        images: 2,
        targets: [{ objectId: 'b', level: 'OBJECT' }],
      },
      {
        id: 'both',
        name: 'Hai nhà',
        targets: objects.map((o) => ({ objectId: o.id, level: 'OBJECT' })),
      },
      { id: 'general', name: 'Tư vấn toàn đơn', targets: [{ level: 'ORDER' }] },
    ],
  }
  setHttpTransport(async (url) =>
    Response.json({
      success: true,
      data: url.endsWith('/scope') ? scope : checklist,
    }),
  )
  render(<SubmittedObjects order="order" scope="scope" revision={2} />)
}
it('groups by ID even for identical names and displays shared requests only at their targets', async () => {
  show()
  fireEvent.click(await screen.findByText('Mở tất cả'))
  const [a, b] = screen
    .getAllByText('Nhà A')
    .map((el) => within(el.closest('section')!))
  expect(a.getByText('Kiểm tra mái')).toBeTruthy()
  expect(a.getByText('Chụp mái')).toBeTruthy()
  expect(a.getByText('Chụp toàn bộ bề mặt mái từ trên cao.')).toBeTruthy()
  expect(a.getByText(/Ảnh sắc nét toàn mái/)).toBeTruthy()
  expect(a.queryByText('Chụp cổng')).toBeNull()
  expect(b.getByText('Khảo sát')).toBeTruthy()
  expect(b.getByText('Chụp cổng')).toBeTruthy()
  expect(b.getByText(/Nghiêng 45 độ/)).toBeTruthy()
  expect(b.getByText(/Thấy rõ biển hiệu cổng/)).toBeTruthy()
  expect(b.queryByText('Chụp mái')).toBeNull()
  expect(screen.getAllByText('Hai nhà')).toHaveLength(2)
  expect(screen.getAllByText('Tư vấn toàn đơn')).toHaveLength(1)
})
it('never mixes revisions', async () => {
  show('old')
  expect(await screen.findByText(/Chưa tải được nội dung/)).toBeTruthy()
  expect(screen.queryByText('Chụp mái')).toBeNull()
})
