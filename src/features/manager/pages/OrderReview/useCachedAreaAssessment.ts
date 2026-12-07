import {
  type FlightAreaAssessment,
  customerApi,
} from '../../../customer/api/customerApi'
import type { ManagerAreaAssessment } from './areaTypes'
import { useState, useRef, useCallback, useEffect } from 'react'

export const assessmentCache = new Map<string, ManagerAreaAssessment>()
// Matches the default limit for the optional flight-area assessment endpoint.
const MAX_ASSESSMENT_RADIUS_M = 5000

function normalizeAreaAssessment(
  result: FlightAreaAssessment,
): ManagerAreaAssessment {
  return {
    location: result.location,
    ministryFlightBan: result.ministryFlightBan?.available
      ? result.ministryFlightBan
      : undefined,
  }
}

export function useCachedAreaAssessment({
  latitude,
  longitude,
  radiusM,
  altitudeM,
}: {
  latitude?: number
  longitude?: number
  radiusM: number
  altitudeM?: number
}) {
  const canCheck =
    latitude != null && Number.isFinite(latitude) && Math.abs(latitude) <= 90 &&
    longitude != null && Number.isFinite(longitude) && Math.abs(longitude) <= 180 &&
    Number.isFinite(radiusM) && radiusM > 0 && radiusM <= MAX_ASSESSMENT_RADIUS_M
  const cacheKey = canCheck
    ? `${latitude}:${longitude}:${radiusM}:${altitudeM ?? ''}`
    : null
  const cached = cacheKey ? assessmentCache.get(cacheKey) : undefined
  const [data, setData] = useState<ManagerAreaAssessment | null | undefined>(
    cached,
  )
  const [error, setError] = useState<unknown>()
  const [loading, setLoading] = useState(Boolean(cacheKey && !cached))
  const [reloadToken, setReloadToken] = useState(0)
  const requestId = useRef(0)
  const reload = useCallback(() => setReloadToken((token) => token + 1), [])

  useEffect(() => {
    if (!cacheKey || latitude == null || longitude == null || radiusM <= 0) {
      setData(null)
      setError(undefined)
      setLoading(false)
      return
    }

    const saved = assessmentCache.get(cacheKey)
    if (saved && reloadToken === 0) {
      setData(saved)
      setError(undefined)
      setLoading(false)
      return
    }

    const id = ++requestId.current
    const controller = new AbortController()
    setLoading(true)
    setError(undefined)
    customerApi
      .getFlightAreaAssessment(
        {
          latitude,
          longitude,
          radiusMeters: radiusM,
          requestedAltitudeAgl: altitudeM,
          includeOsm: false,
        },
        controller.signal,
      )
      .then((result) => {
        if (requestId.current !== id) return
        const normalized = normalizeAreaAssessment(result)
        assessmentCache.set(cacheKey, normalized)
        setData(normalized)
      })
      .catch((reason: unknown) => {
        if (requestId.current !== id) return
        if (reason instanceof DOMException && reason.name === 'AbortError')
          return
        setError(reason)
      })
      .finally(() => {
        if (requestId.current === id) setLoading(false)
      })

    return () => {
      if (requestId.current === id) requestId.current += 1
      controller.abort()
    }
  }, [cacheKey, latitude, longitude, radiusM, altitudeM, reloadToken])

  return { data: canCheck ? data : null, error, loading: canCheck && loading, reload, canCheck }
}
