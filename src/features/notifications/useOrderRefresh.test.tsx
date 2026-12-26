import { act, renderHook, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useOrderRefresh } from './useOrderRefresh'

it('coalesces hints until the editor closes and drops them on navigation', async () => {
  const reload = vi.fn()
  const { result, rerender } = renderHook(
    (id) => useOrderRefresh(id, false, reload), { initialProps: 'a' },
  )
  const editor = document.createElement('div')
  editor.className = 'od-inline-editor'
  document.body.append(editor)
  act(() => {
    result.current.refresh()
    result.current.refresh()
  })
  expect(reload).not.toHaveBeenCalled()
  editor.remove()
  await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
  document.body.append(editor)
  act(() => result.current.refresh())
  rerender('b')
  editor.remove()
  await Promise.resolve()
  expect(reload).toHaveBeenCalledTimes(1)
})
