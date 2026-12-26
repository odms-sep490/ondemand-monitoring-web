import { useCallback, useLayoutEffect, useRef, type FormEvent } from 'react'
import { useRealtimeReload } from './useRealtimeReload'

// A socket hint must never discard an inline edit or an open dialog.
export function useOrderRefresh(id: string, busy: boolean, reload: () => void) {
  const edited = useRef(new Set<Element>())
  const waiting = useRef<MutationObserver | null>(null)
  const onChangeCapture = useCallback((event: FormEvent) => {
    const target = event.target
    if (target instanceof Element && target.matches('input:not([type=search]),textarea,select,[contenteditable=true]')) {
      edited.current.add(target.closest('form,.od-inline-editor,[role=dialog]') ?? target)
    }
  }, [])
  useLayoutEffect(() => {
    const fields = edited.current
    return () => {
      fields.clear()
      waiting.current?.disconnect()
      waiting.current = null
    }
  }, [id])
  const attempt = useRealtimeReload(id, busy, () => {
    for (const field of edited.current) {
      if (!field.isConnected || field.closest('[hidden],[aria-hidden=true]')) edited.current.delete(field)
    }
    if (edited.current.size || document.querySelector('.od-inline-editor,[role=dialog]:not([aria-hidden=true])')) {
      if (!waiting.current) {
        waiting.current = new MutationObserver(() => attempt())
        waiting.current.observe(document.body, {
          subtree: true, childList: true, attributeFilter: ['hidden', 'aria-hidden'],
        })
      }
      return
    }
    waiting.current?.disconnect()
    waiting.current = null
    reload()
  })
  return { refresh: attempt, onChangeCapture }
}
