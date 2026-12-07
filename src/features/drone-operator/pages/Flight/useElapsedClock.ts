import { useEffect } from 'react'
import type { Dispatch, SetStateAction } from 'react'

export function useElapsedClock({
  setProgress,
}: {
  setProgress: Dispatch<SetStateAction<number>>
}) {
  useEffect(() => {
    const timer = window.setInterval(() => {
      setProgress((value) => Math.min(100, value + 0.04))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [])
}
