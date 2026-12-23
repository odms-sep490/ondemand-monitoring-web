import { renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useRealtimeReload } from './useRealtimeReload'

it('queues one trailing read only for the current resource', () => {
  const reload = vi.fn()
  const { result, rerender } = renderHook(
    ({ id, loading }) => useRealtimeReload(id, loading, reload),
    { initialProps: { id: 'a', loading: true } },
  )
  result.current()
  result.current()
  expect(reload).not.toHaveBeenCalled()
  rerender({ id: 'a', loading: false })
  expect(reload).toHaveBeenCalledTimes(1)
  rerender({ id: 'a', loading: true })
  result.current()
  rerender({ id: 'b', loading: false })
  expect(reload).toHaveBeenCalledTimes(1)
})
