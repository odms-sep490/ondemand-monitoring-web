import { it, expect, afterEach } from 'vitest'
import {
  render,
  screen,
  fireEvent,
  cleanup,
  within,
} from '@testing-library/react'
import { setHttpTransport, resetHttpTransport } from '../api/httpClient'
import { setLanguage } from '../i18n'
import { ScopeHistory } from './ScopeHistory'
afterEach(() => {
  cleanup()
  resetHttpTransport()
})
it('compares service selections against the chosen revision using only frozen labels', async () => {
  setLanguage('vi')
  const paths: string[] = []
  const entries = ['r2', 'r1'].map((id, i) => ({
    id,
    revision: 2 - i,
    createdAt: '2026-12-10',
  }))
  const delta = { added: [], removed: [], modified: ['a'] }
  setHttpTransport(async (input) => {
    const path = new URL(input, 'http://localhost').pathname
    paths.push(path)
    if (path.endsWith('/review-issues'))
      return Response.json({
        success: true,
        data: {
          revision: 'r2',
          groups: 1,
          open: 1,
          issues: [
            {
              type: 'SPECIAL',
              severity: 'REVIEW',
              status: 'OPEN',
              groupId: 'x',
              objectId: 'a',
              applicationId: 'x',
              internalNote: 'Manager only',
              previousRevision: 'r1',
              suggestReuse: true,
            },
          ],
        },
      })
    const entry = entries.find((e) => path.endsWith('/' + e.id))
    const old = entry?.id === 'r1'
    const common = { objectId: 'a', referenceIds: [], focusPoints: [] }
    const data = path.endsWith('/compare/r1')
      ? { ...delta, applications: { ...delta, modified: ['x'] } }
      : entry
        ? {
            entry,
            body: {
              schemaVersion: 2,
              area: {
                address: 'Site',
                coverageArea: {
                  coordinates: [
                    [
                      [1, 2],
                      [2, 3],
                      [3, 2],
                      [1, 2],
                    ],
                  ],
                },
              },
              objects: [
                {
                  id: 'a',
                  name: 'Site',
                  typeCode: 'WHOLE_AREA',
                  geometry: null,
                  answers: {},
                },
              ],
              serviceApplications: [
                {
                  ...common,
                  applicationId: 'x',
                  sourceType: 'CATALOG',
                  serviceId: 's',
                  notes: old ? 'Old notes' : 'New notes',
                  focusPoints: [
                    {
                      id: 'p',
                      latitude: 10,
                      longitude: 106,
                      description: 'Gate',
                      position: 0,
                    },
                  ],
                },
                {
                  ...common,
                  applicationId: 'y',
                  sourceType: 'CUSTOM',
                  customRequestId: 'q',
                },
              ],
              customServiceRequests: [
                {
                  requestId: 'q',
                  name: 'Roof survey',
                  description: 'Inspect roof',
                  referenceIds: [],
                },
              ],
              pairReasons: [],
            },
            serviceSnapshot: {
              applications: {
                x: {
                  service: { nameVi: old ? 'Tên cũ' : 'Tên mới' },
                  outputs: [{ id: 'o', name: 'Ảnh gốc' }],
                },
              },
            },
            catalog: { types: [], fields: [] },
            assessment: { warnings: [], areaM2: 100 },
            report: { zones: [] },
          }
        : entries
    return Response.json({ success: true, data })
  })
  render(<ScopeHistory order="order" current="r2" />)
  fireEvent.click(screen.getByRole('button'))
  expect(await screen.findByText('Tên mới')).toBeTruthy()
  expect(screen.getByText('Roof survey')).toBeTruthy()
  fireEvent.mouseDown(
    screen
      .getByRole('combobox', { name: 'So sánh với' })
      .closest('.ant-select-selector')!,
  )
  fireEvent.click(await screen.findByText(/^V1 ·/))
  expect(await screen.findByText('Tên cũ')).toBeTruthy()
  expect(screen.getByText(/Old notes/)).toBeTruthy()
  expect(screen.getByText(/New notes/)).toBeTruthy()
  expect(screen.getAllByText(/Ảnh gốc/)).toHaveLength(2)
  expect(screen.getAllByText(/Gate/)).toHaveLength(2)
  expect(screen.getByText(/Lượt dịch vụ.*Sửa 1/)).toBeTruthy()
  expect(
    paths.every((p) => p.startsWith('/api/orders/order/scope-revisions')),
  ).toBe(true)
  expect(paths.some((p) => p.endsWith('/review-issues'))).toBe(false)
  cleanup()
  render(<ScopeHistory order="order" current="r2" review />)
  expect(await screen.findByText(/Manager only/)).toBeTruthy()
  expect(paths.at(-1)).toBe(
    '/api/orders/order/scope-revisions/r2/review-issues',
  )
  fireEvent.click(screen.getByRole('button', { name: /Ghi chú riêng/ }))
  const dialog = within(await screen.findByRole('dialog'))
  expect(dialog.getByText('Tên mới')).toBeTruthy()
  expect(dialog.queryByText('Roof survey')).toBeNull()
  expect(document.querySelector('path[aria-pressed="true"]')).toBeTruthy()
})
it('loads only on demand and reads the submitted labels, warnings and unknown values', async () => {
  setLanguage('vi')
  const paths: string[] = []
  const entry = { id: 'r', revision: 1, createdAt: '2026-12-10' }
  setHttpTransport(async (input) => {
    const path = new URL(input, 'http://localhost').pathname
    paths.push(path)
    return Response.json({
      success: true,
      data: path.endsWith('/r')
        ? {
            entry,
            body: {
              area: {
                address: 'FPT',
                coverageArea: {
                  type: 'Polygon',
                  coordinates: [
                    [
                      [1, 2],
                      [2, 3],
                      [3, 2],
                      [1, 2],
                    ],
                  ],
                },
              },
              objects: [
                {
                  id: 'a',
                  name: 'Sân A',
                  typeCode: 'YARD',
                  geometry: null,
                  shape: 'WHOLE_AREA',
                  answers: { HEIGHT: { unknown: true } },
                },
              ],
            },
            assessment: { warnings: ['Cảnh báo đã lưu'], areaM2: 100 },
            catalog: {
              types: [{ code: 'YARD', nameVi: 'Nhãn ban đầu' }],
              fields: [{ code: 'HEIGHT', nameVi: 'Cao', options: [] }],
            },
            report: { zones: [] },
          }
        : [entry],
    })
  })
  render(<ScopeHistory order="O1" current="r" />)
  expect(paths).toHaveLength(0)
  fireEvent.click(screen.getByRole('button'))
  expect(await screen.findByText('Cảnh báo đã lưu')).toBeTruthy()
  expect(screen.getByText(/Nhãn ban đầu/)).toBeTruthy()
  expect(screen.getByText(/Không rõ/)).toBeTruthy()
  expect(paths).toEqual([
    '/api/orders/O1/scope-revisions',
    '/api/orders/O1/scope-revisions/r',
  ])
})
