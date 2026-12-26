import { renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { beginSocketBatch, useSocketRead } from './useSocketRead'

afterEach(() => { vi.unstubAllEnvs() })

it('shares only socket reads in one delivery and aborts when the last view leaves', async () => {
  vi.stubEnv('VITE_REALTIME_PLANNING', 'true')
  const a = renderHook(useSocketRead).result.current
  const b = renderHook(useSocketRead).result.current
  const first = new AbortController()
  const second = new AbortController()
  const fetch = vi.fn(async (signal: AbortSignal) => signal)
  const read = (view: typeof a, signal: AbortSignal) => view.read('mine', signal, fetch)
  const manual = read(a, first.signal)
  a.reload(() => {})
  b.reload(() => {})
  const one = read(a, first.signal)
  const two = read(b, second.signal)
  expect(fetch).toHaveBeenCalledTimes(2)
  beginSocketBatch()
  a.reload(() => {})
  const next = read(a, second.signal)
  expect(fetch).toHaveBeenCalledTimes(3)
  first.abort()
  expect(fetch.mock.calls[1][0].aborted).toBe(false)
  second.abort()
  expect(fetch.mock.calls[1][0].aborted).toBe(true)
  await Promise.all([manual, one, two, next])
})
