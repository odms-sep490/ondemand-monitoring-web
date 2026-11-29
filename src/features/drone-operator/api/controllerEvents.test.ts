import { afterEach, expect, it, vi } from 'vitest'
import { subscribeControllerEvents } from './controllerEvents'

class Stream {
  static instances: Stream[] = []
  onmessage: ((event: MessageEvent) => void) | null = null
  onerror: (() => void) | null = null
  close = vi.fn()
  readonly url: string
  constructor(url: string) { this.url = url; Stream.instances.push(this) }
  emit(data: unknown) { this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent) }
}
afterEach(() => { vi.unstubAllGlobals(); Stream.instances = [] })
it('shares a persistent stream, delivers telemetry and preflight events, and closes only after the last subscriber', () => {
  vi.stubGlobal('EventSource', Stream)
  const first = vi.fn(), second = vi.fn()
  const stopFirst = subscribeControllerEvents(first)
  const stopSecond = subscribeControllerEvents(second)
  const stream = Stream.instances[0]
  expect(Stream.instances).toHaveLength(1)
  expect(stream.url).toMatch(/\/api\/events$/)
  const frame = { status: { online: true, missionId: 'm1', altitudeM: 12 }, preflight: { checkId: 'c1', status: 'READY', checks: [], progress: 100 } }
  stream.emit(frame)
  expect(first).toHaveBeenCalledWith(frame)
  expect(second).toHaveBeenCalledWith(frame)
  stopFirst()
  expect(stream.close).not.toHaveBeenCalled()
  stream.emit(frame)
  expect(first).toHaveBeenCalledTimes(1)
  expect(second).toHaveBeenCalledTimes(2)
  stopSecond()
  expect(stream.close).toHaveBeenCalledOnce()
})
it('reports disconnection, accepts a recovered stream, and ignores malformed frames without polling GETs', () => {
  vi.stubGlobal('EventSource', Stream)
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
  const next = vi.fn(), failed = vi.fn()
  const stop = subscribeControllerEvents(next, failed)
  const stream = Stream.instances[0]
  stream.emit({ status: { online: true } })
  stream.onerror?.()
  expect(failed).toHaveBeenCalledOnce()
  stream.emit({ status: { online: true } })
  stream.emit({ status: { online: 'invalid' } })
  stream.onmessage?.({ data: '{broken' } as MessageEvent)
  expect(next).toHaveBeenCalledTimes(2)
  expect(fetch).not.toHaveBeenCalled()
  stop()
})
it('fails closed when streams are unavailable and does not start an HTTP polling fallback', async () => {
  vi.stubGlobal('EventSource', undefined)
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
  const failed = vi.fn(), next = vi.fn()
  const stop = subscribeControllerEvents(next, failed)
  await Promise.resolve()
  expect(failed).toHaveBeenCalledOnce()
  expect(next).not.toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalled()
  stop()
})
