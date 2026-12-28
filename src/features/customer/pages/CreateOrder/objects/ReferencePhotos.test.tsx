import { afterEach, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { apiRequest } from '../../../../../shared/api/httpClient'
import { ReferencePhotos } from './ReferencePhotos'
import { normalizePhoto } from './normalizePhoto'
import type { Item } from './draft'

vi.mock('../../../../../shared/api/httpClient', () => ({
  apiRequest: vi.fn(),
  ApiError: class extends Error {},
}))
const item: Item = {
  id: 'a',
  shape: 'WHOLE_AREA',
  typeCode: 'WHOLE_AREA',
  geometry: null,
  answers: {},
  name: 'A',
  description: '',
}
const props = {
  draftId: 'd',
  item,
  objects: [item],
  limits: { photosPerObject: 5, photosPerOrder: 30, totalMb: 100, photoMb: 10 },
  disabled: false,
  tr: (v: string) => v,
  lock: vi.fn(),
  change: vi.fn(),
}
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})

it('normalizes WebP, retries with the same request ID and saves only the file ID', async () => {
  const close = vi.fn()
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn().mockResolvedValue({ width: 5120, height: 2400, close }),
  )
  const drawImage = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    fillRect: vi.fn(),
    drawImage,
  } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) =>
    cb(new Blob(['jpg'], { type: 'image/jpeg' })),
  )
  vi.mocked(apiRequest)
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce('r1')
  const { container } = render(<ReferencePhotos {...props} />)
  const file = new File(['RIFF0000WEBP'], 'photo.webp', { type: 'image/webp' })
  fireEvent.change(container.querySelector('input')!, {
    target: { files: [file] },
  })
  fireEvent.click(await screen.findByText('Thử lại'))
  await waitFor(() => expect(props.change).toHaveBeenCalledWith(['r1']))
  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 2560, 1200)
  expect(close).toHaveBeenCalledTimes(2)
  const forms = vi.mocked(apiRequest).mock.calls.map(([url, options]) => {
    expect(url).toBe('/api/order-drafts/d/references')
    return options?.body as FormData
  })
  expect(forms[0].get('requestId')).toEqual(forms[1].get('requestId'))
  expect(forms[0].get('objectId')).toBe('a')
  expect((forms[0].get('file') as File).type).toBe('image/jpeg')
})
it('rejects invalid content, oversize and too many files before transport', async () => {
  const file = new File(['abc'], 'x.jpg', { type: 'image/jpeg' })
  await expect(normalizePhoto(file, 10)).rejects.toThrow('format')
  await expect(normalizePhoto(file, 0)).rejects.toThrow('size')
  const { container } = render(<ReferencePhotos {...props} />)
  fireEvent.change(container.querySelector('input')!, {
    target: {
      files: Array.from(
        { length: 6 },
        () => new File(['x'], 'x.jpg', { type: 'image/jpeg' }),
      ),
    },
  })
  expect((await screen.findByRole('alert')).textContent).toContain('hạn mức')
  expect(apiRequest).not.toHaveBeenCalled()
})
it('rejects large V3 image headers before decoding', async () => {
  const bytes = new Uint8Array(24)
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10])
  const view = new DataView(bytes.buffer)
  view.setUint32(16, 8001)
  view.setUint32(20, 5000)
  const decode = vi.fn()
  vi.stubGlobal('createImageBitmap', decode)
  await expect(
    normalizePhoto(new File([bytes], 'huge.png'), 10, 40_000_000),
  ).rejects.toThrow('size')
  expect(decode).not.toHaveBeenCalled()
})
it('shows a private preview and unlinks without deleting storage', async () => {
  vi.mocked(apiRequest).mockResolvedValue(new Blob())
  const revoke = vi.fn()
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:test'
      static revokeObjectURL = revoke
    },
  )
  const { unmount } = render(
    <ReferencePhotos {...props} item={{ ...item, referenceIds: ['r1'] }} />,
  )
  await screen.findByAltText('Ảnh tham khảo 1')
  fireEvent.click(screen.getByText('Gỡ ảnh'))
  expect(props.change).toHaveBeenCalledWith([])
  expect(apiRequest).toHaveBeenCalledTimes(1)
  unmount()
  expect(revoke).toHaveBeenCalledWith('blob:test')
})

it('scales order photo limit by item count (5 per item) without fixed 30-photo or 100MB cap text', () => {
  const { rerender } = render(<ReferencePhotos {...props} objects={[item]} />)
  expect(
    screen.getByText('Tối đa 5 ảnh cho mỗi đối tượng'),
  ).toBeInTheDocument()
  expect(screen.queryByText(/Tổng cả đơn/)).toBeNull()

  const manyObjects: Item[] = Array.from({ length: 8 }, (_, index) => ({
    ...item,
    id: `obj-${index}`,
  }))
  rerender(<ReferencePhotos {...props} objects={manyObjects} />)
  expect(
    screen.getByText('Tổng cả đơn: 0/40 ảnh (5 ảnh × 8 đối tượng)'),
  ).toBeInTheDocument()
  expect(screen.getByText('JPG, PNG, WebP · tối đa 10 MB/ảnh')).toBeInTheDocument()
  expect(screen.queryByText(/sau tối ưu/i)).toBeNull()
})
