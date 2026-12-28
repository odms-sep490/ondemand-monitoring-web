import { afterEach, expect, it, vi } from 'vitest'
import {
  cleanup,
  render,
  screen,
  waitFor,
  fireEvent,
} from '@testing-library/react'
import { setLanguage } from '../i18n'
import { resetHttpTransport, setHttpTransport } from '../api/httpClient'
import { fileType, uploadOrderFile } from '../api/orderFiles'
import { OrderFileUploader } from './OrderFileUploader'

afterEach(() => {
  cleanup()
  resetHttpTransport()
  vi.unstubAllGlobals()
})
const ready = {
  id: 'f',
  metadata: {
    filename: 'one.png',
    mime: 'image/png',
    size: 1,
    sha256: '1'.repeat(64),
  },
  state: 'READY',
  parts: [],
}
const partial = { ...ready, state: 'UPLOADING', parts: [0] }
const ok = (data: unknown) => Response.json({ success: true, data })

it('blocks a required slot and clears previous readiness on context switch', async () => {
  setLanguage('vi')
  const onReadyChange = vi.fn()
  setHttpTransport(async (url) =>
    ok(url.includes('/one/') ? [ready] : [partial]),
  )
  const view = (round: string) => (
    <form>
      <OrderFileUploader
        round={round}
        item="photo"
        required
        onReadyChange={onReadyChange}
      />
    </form>
  )
  const { rerender, container } = render(view('one'))
  await screen.findByText('Xem trước')
  await waitFor(() => expect(onReadyChange).toHaveBeenLastCalledWith(true))
  expect(container.querySelector('form')?.checkValidity()).toBe(true)
  rerender(view('two'))
  await screen.findByText(/Chọn lại cùng tệp/)
  expect(onReadyChange).toHaveBeenLastCalledWith(false)
  expect(container.querySelector('form')?.checkValidity()).toBe(false)
  expect(screen.queryByText('Xem trước')).toBeNull()
})

it('only transfers missing parts and retries completion without duplicate bytes', async () => {
  vi.stubGlobal('crypto', {
    subtle: { digest: async () => new Uint8Array(32).buffer },
  })
  const file = new File([new Uint8Array(524289)], 'test.png', {
    type: 'image/png',
  })
  Object.defineProperty(file, 'arrayBuffer', {
    value: async () => new ArrayBuffer(file.size),
  })
  const paths: string[] = []
  let failed = false
  setHttpTransport(async (url, options) => {
    const path = new URL(url, 'http://localhost').pathname
    paths.push(path)
    if (path.endsWith('/complete')) {
      if (!failed) {
        failed = true
        return new Response(null, { status: 503 })
      }
      return ok(ready)
    }
    if (path.includes('/parts/')) {
      expect(options?.body).toBeInstanceOf(FormData)
      return new Response(null, { status: 204 })
    }
    return ok({ ...partial, parts: failed ? [0, 1] : [0] })
  })
  const send = () =>
    uploadOrderFile(
      '/api/order-files/r/items/p',
      file,
      new AbortController().signal,
      vi.fn(),
    )
  await expect(send()).rejects.toThrow()
  expect(await send()).toEqual(ready)
  expect(paths.filter((p) => p.includes('/parts/'))).toEqual([
    '/api/order-files/r/items/p/f/parts/1',
  ])
})

it('rejects oversized images and mismatched content types before upload', () => {
  expect(fileType(new File(['x'], 'a.jpg', { type: 'image/png' }))).toBeNull()
  expect(
    fileType({ name: 'a.png', type: 'image/png', size: 10485761 } as File),
  ).toBeNull()
  expect(fileType(new File(['x'], 'a.PDF'))).toBe('application/pdf')
})

it('fails closed on listing error and permits retry', async () => {
  setLanguage('vi')
  const cb = vi.fn()
  let failed = true
  setHttpTransport(async () =>
    failed ? new Response(null, { status: 403 }) : ok([]),
  )
  render(
    <OrderFileUploader
      round="r"
      item="i"
      required={false}
      onReadyChange={cb}
    />,
  )
  const retry = await screen.findByText('Tải lại')
  expect(cb).toHaveBeenLastCalledWith(false)
  failed = false
  fireEvent.click(retry)
  await waitFor(() => expect(cb).toHaveBeenLastCalledWith(true))
})

it('cancels a pending upload and retries with the original file', async () => {
  setLanguage('vi')
  vi.stubGlobal('crypto', {
    subtle: { digest: async () => new ArrayBuffer(32) },
  })
  const cb = vi.fn()
  const file = new File(['x'], 'one.png', { type: 'image/png' })
  Object.defineProperty(file, 'arrayBuffer', {
    value: async () => new ArrayBuffer(1),
  })
  let attempts = 0
  let complete = false
  setHttpTransport(async (url, options) => {
    if (options?.method !== 'POST') return ok(complete ? [ready] : [])
    if (url.endsWith('/complete')) {
      complete = true
      return ok(ready)
    }
    if (url.includes('/parts/')) return new Response(null, { status: 204 })
    if (++attempts === 1)
      return new Promise<Response>((_, reject) => {
        options.signal?.addEventListener(
          'abort',
          () => reject(new Error('abort')),
          { once: true },
        )
      })
    return ok({ ...partial, parts: [] })
  })
  const view = render(
    <OrderFileUploader round="r" item="i" required onReadyChange={cb} />,
  )
  await screen.findByText('Hãy hoàn tất tệp đính kèm trước khi gửi.')
  fireEvent.change(view.container.querySelector('input')!, {
    target: { files: [file] },
  })
  await waitFor(() => expect(attempts).toBe(1))
  fireEvent.click(await screen.findByText('Hủy'))
  await screen.findByText('Đã hủy')
  expect(cb).toHaveBeenLastCalledWith(false)
  fireEvent.click(screen.getByText('Thử lại'))
  await screen.findByText('Xem trước')
  await waitFor(() => expect(cb).toHaveBeenLastCalledWith(true))
  expect(attempts).toBe(2)
})
