import { useEffect } from 'react'
import { subscribeControllerEvents } from '../../api/controllerEvents'
import type { Dispatch, SetStateAction } from 'react'
import type { ControlStatus } from './inFlightTypes'

export function useControlStatus({ setControlStatus, setIsOnline, setStreamRevision }: {
  setControlStatus: Dispatch<SetStateAction<ControlStatus | null>>
  setIsOnline: Dispatch<SetStateAction<boolean>>
  setStreamRevision: Dispatch<SetStateAction<number>>
}) {
  useEffect(() => subscribeControllerEvents(({ status }) => {
    setControlStatus(status)
    setIsOnline(previous => {
      if (!previous && status.online) setStreamRevision(value => value + 1)
      return status.online
    })
  }, () => { setControlStatus(null); setIsOnline(false) }), [setControlStatus, setIsOnline, setStreamRevision])
}
