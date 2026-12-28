import { ConfirmProvider } from '../../../../../shared/components/ui/ConfirmDialog'
import { afterEach, expect, it, vi } from 'vitest'
import {
  within,
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react'
import { PhotoPanel, replacePhoto, type Photo } from './PhotoPanel'
import type { PoiBody } from './PoiPanel'
import fixture from '../objectServices/draft-v2.fixture.json'
import { apiRequest } from '../../../../../shared/api/httpClient'
import { normalizePhoto } from '../objects/normalizePhoto'

vi.mock('../../../../../shared/api/httpClient', () => ({ apiRequest: vi.fn() }))
vi.mock('../objects/normalizePhoto', () => ({ normalizePhoto: vi.fn() }))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})
function setup() {
  const base = fixture as unknown as PoiBody
  const app = base.serviceApplications[0]
  const body: PoiBody = {
    ...base,
    preview: { tasks: [], advice: [], uncovered: [] },
    serviceNames: {},
    pois: [
      {
        id: 'target',
        kind: 'RELATIVE',
        objectId: app.objectId,
        vertices: [],
        description: 'Mái',
        links: [
          {
            applicationId: app.applicationId,
            role: 'PRIORITY',
            sharing: 'SHARED',
          },
        ],
      },
    ],
  }
  const p: Photo = {
    fileId: 'old',
    links: [{ objectId: app.objectId, poiId: 'target', purpose: 'ISSUE' }],
    marks: [],
  }
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:test'
      static revokeObjectURL = vi.fn()
    },
  )
  vi.mocked(apiRequest).mockImplementation(async (_url, params) =>
    params?.method === 'POST' ? 'new' : new Blob(),
  )
  vi.mocked(normalizePhoto).mockResolvedValue(new Blob(['test']))
  const save = vi.fn().mockResolvedValue(undefined)
  render(
    <ConfirmProvider>
      <PhotoPanel
        body={{ ...body, checklistPhotos: [p] }}
        disabled={false}
        tr={(vi) => vi}
        draftId="draft"
        save={save}
      />
    </ConfirmProvider>,
  )
  fireEvent.click(screen.getByText(/Thư viện ảnh/))
  fireEvent.click(screen.getByText(/Chọn ảnh 1/))
  return save
}
it('normalizes coordinates, undoes the last mark and keeps a single file', async () => {
  const save = setup()
  const svg = await screen.findByLabelText('Đánh dấu ảnh')
  vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
    left: 10,
    top: 20,
    width: 200,
    height: 100,
  } as DOMRect)
  fireEvent.click(svg, { clientX: 60, clientY: 70 })
  fireEvent.click(screen.getByText('Mũi tên'))
  fireEvent.click(svg, { clientX: 10, clientY: 20 })
  fireEvent.click(svg, { clientX: 110, clientY: 70 })
  expect(screen.getByText(/2\/10/)).toBeTruthy()
  fireEvent.click(screen.getByText('Hoàn tác'))
  fireEvent.click(screen.getByText('Lưu liên kết ảnh'))
  await waitFor(() => expect(save).toHaveBeenCalledOnce())
  expect(save.mock.calls[0][0]).toEqual([
    expect.objectContaining({
      fileId: 'old',
      marks: [{ kind: 'PIN', x: 0.25, y: 0.5, note: null }],
    }),
  ])
})
it('confirms replacement and keeps the destination but clears old marks', async () => {
  const save = setup()
  const svg = await screen.findByLabelText('Đánh dấu ảnh')
  vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 100,
    height: 100,
  } as DOMRect)
  fireEvent.click(svg, { clientX: 25, clientY: 25 })
  expect(screen.getByText(/1\/10/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Thay ảnh'), {
    target: { files: [new File(['a'], 'new.jpg')] },
  })
  const modal = await screen.findByRole('dialog', { name: 'Thay ảnh' })
  fireEvent.click(within(modal).getByRole('button', { name: 'Thay ảnh' }))
  await screen.findByText(/0\/10/)
  fireEvent.click(screen.getByText('Lưu liên kết ảnh'))
  await waitFor(() => expect(save).toHaveBeenCalledOnce())
  expect(save.mock.calls[0][0]).toEqual([
    expect.objectContaining({
      fileId: 'new',
      marks: [],
      links: [expect.objectContaining({ poiId: 'target' })],
    }),
  ])
})
it('removes only the final link to the selected file', () => {
  const row: Photo = {
    fileId: 'photo',
    links: [{ objectId: 'obj', poiId: 'poi', purpose: 'IDENTITY' }],
    marks: [],
  }
  const other = { ...row, fileId: 'other' }
  expect(replacePhoto([row, other], row.fileId, { ...row, links: [] })).toEqual(
    [other],
  )
})
