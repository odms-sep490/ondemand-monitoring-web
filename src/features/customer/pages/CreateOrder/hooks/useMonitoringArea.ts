import { useEffect, useRef, useState } from 'react'
import { apiRequest } from '../../../../../shared/api/httpClient'
import { useLanguage } from '../../../../../shared/i18n'
import { isValidCoverageArea } from '../../../lib/createOrder/coverageGeometry'
import type { CoverageAreaGeometry, FormState, UpdateField } from '../../../lib/createOrder/types'

type Assessment = {
  status: 'VALID' | 'WARNING' | 'BLOCKED'
  errors: string[]
  warnings: string[]
  outside: CoverageAreaGeometry[]
  areaM2: number | null
  operatingAreaName: string | null
  representativePoint: { latitude: number; longitude: number } | null
}

export function useMonitoringArea(form: FormState, update: UpdateField, savedAddress?: string) {
  const { lang } = useLanguage()
  const vi = lang === 'vi'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [checked, setChecked] = useState<{ area: CoverageAreaGeometry; result: Assessment }>()
  const request = useRef<AbortController | null>(null)
  const area = form.coverageArea
  useEffect(() => {
    setError('')
    setBusy(false)
    setChecked(undefined)
    return () => request.current?.abort()
  }, [area])

  const result = checked?.area === area ? checked?.result : undefined
  const point = result?.representativePoint
  const confirmed = !busy && !!point && result?.status !== 'BLOCKED' &&
    form.locationStatus === 'confirmed' && Number(form.latitude) === point.latitude &&
    Number(form.longitude) === point.longitude

  async function confirm() {
    if (!area || !isValidCoverageArea(area) || busy) return
    const controller = new AbortController()
    request.current = controller
    const { signal } = controller
    setBusy(true)
    setError('')
    try {
      const data = await apiRequest<Assessment>('/api/orders/area-validation', {
        method: 'POST', body: { coverageArea: area }, signal, timeoutMs: 20000,
      })
      if (signal.aborted) return
      setChecked({ area, result: data })
      if (data.status === 'BLOCKED' || !data.representativePoint) return
      const { latitude, longitude } = data.representativePoint
      const coords = latitude.toFixed(7) + ', ' + longitude.toFixed(7)
      const params = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude) })
      const place = savedAddress ? null : await apiRequest<{ displayName?: string }>('/api/geocoding/reverse?' + params, { signal, timeoutMs: 5000 })
        .catch(() => null)
      if (signal.aborted) return
      const address = savedAddress || place?.displayName?.trim() || coords
      update('latitude', String(latitude))
      update('longitude', String(longitude))
      update('normalizedAddress', address)
      update('address', address)
      update('locationSource', 'map')
      update('locationConfirmedAt', new Date().toISOString())
      update('locationStatus', 'confirmed')
      return { address }
    } catch {
      if (!signal.aborted) setError(vi ? 'Chưa kiểm tra được khu vực. Vui lòng thử lại.' : 'Area check failed. Please retry.')
    } finally {
      if (!signal.aborted) setBusy(false)
    }
  }

  return { busy, confirmed, confirm, result, error, canCheck: isValidCoverageArea(area) && form.locationStatus !== 'resolving' }
}

export type AreaCheck = ReturnType<typeof useMonitoringArea>
