import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import './guidance.css'

const EVENT = 'co:guide'
const VISIBLE_MS = 6000
const HIGHLIGHT_MS = 2400

/**
 * Toast that says what is missing when a control is pressed too early, and points at the control to use.
 * Only the latest toast on the page stays visible.
 */
export function useGuide() {
  const [message, setMessage] = useState<{ text: string; seq: number } | null>(null)
  const owner = useRef({}).current
  const seq = useRef(0)

  useEffect(() => {
    const onOther = (event: Event) => {
      if ((event as CustomEvent<object>).detail !== owner) setMessage(null)
    }
    window.addEventListener(EVENT, onOther)
    return () => window.removeEventListener(EVENT, onOther)
  }, [owner])

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(null), VISIBLE_MS)
    return () => window.clearTimeout(timer)
  }, [message])

  const guide = useCallback(
    (text: string, target?: string) => {
      window.dispatchEvent(new CustomEvent(EVENT, { detail: owner }))
      seq.current += 1
      setMessage({ text, seq: seq.current })
      const element = target ? document.querySelector<HTMLElement>(target) : null
      if (!element) return
      if (!element.matches('button, input, select, textarea, a[href], [tabindex]')) element.tabIndex = -1
      element.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
      element.focus({ preventScroll: true })
      element.classList.add('co-guide-target')
      window.setTimeout(() => element.classList.remove('co-guide-target'), HIGHLIGHT_MS)
    },
    [owner],
  )

  const toast = message
    ? createPortal(
        <div key={message.seq} className="co-guide" role="alert">
          {message.text}
        </div>,
        document.body,
      )
    : null

  return { guide, toast }
}
