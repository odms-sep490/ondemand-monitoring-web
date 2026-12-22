import { useEffect, useState } from 'react'
import { Button, InputNumber, Select, Alert } from 'antd'
import { apiRequest } from '../../../../../shared/api/httpClient'
import type { Translate } from './catalog'
const root = '/api/admin/monitoring-objects/map'
type Stats = {
  enabled: boolean
  regions: { code: string; name: string }[]
  cells: number
  objects: number
  partial: number
  bytes: number
  requests: number
  errors: number
  lastMillis: number
  openUntil: string
}
type Job = { jobId: string; state: string; total: number; waitSeconds: number }
export function OsmAdmin({ t }: { t: Translate }) {
  const [stats, set] = useState<Stats>()
  const [code, choose] = useState<string>()
  const [lat, latitude] = useState<number | null>(null)
  const [lon, longitude] = useState<number | null>(null)
  const [busy, loading] = useState(false)
  const [failed, fail] = useState(false)
  const [job, result] = useState<Job>()
  const [wait, count] = useState(0)
  useEffect(() => {
    if (wait > 0) {
      const timer = setTimeout(() => count(wait - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [wait])
  useEffect(() => {
    const controller = new AbortController()
    apiRequest<Stats>(root, { signal: controller.signal })
      .then(set)
      .catch(() => {
        if (!controller.signal.aborted) fail(true)
      })
    return () => controller.abort()
  }, [busy])
  async function prepare(refresh: boolean) {
    loading(true)
    fail(false)
    result(undefined)
    try {
      let j = await apiRequest<Job>(root, {
        method: 'POST',
        query: { code, refresh, lat: lat ?? undefined, lon: lon ?? undefined },
      })
      while (j.state === 'SEARCHING') {
        await new Promise((r) => setTimeout(r, 1500))
        j = await apiRequest<Job>(root + '/' + j.jobId)
      }
      result(j)
      count(j.waitSeconds)
    } catch {
      fail(true)
    } finally {
      loading(false)
    }
  }
  return (
    <>
      {stats && (
        <>
          <p>
            {stats.enabled ? t('Đang bật', 'Enabled') : t('Đã tắt', 'Disabled')}{' '}
            · {stats.cells} {t('ô', 'cells')} ·{' '}
            {(stats.bytes / 1048576).toFixed(2)} MB · {stats.objects}{' '}
            {t('đối tượng', 'objects')} · {stats.partial}{' '}
            {t('ô chưa đầy đủ', 'partial cells')}
          </p>
          <p>
            {stats.requests} {t('lượt gọi', 'calls')} · {stats.errors}{' '}
            {t('lỗi', 'errors')} · {t('Lần gần nhất', 'Last call')}{' '}
            {stats.lastMillis} ms
          </p>
          {Date.parse(stats.openUntil) > Date.now() && (
            <p>
              {t('Tạm dừng đến', 'Paused until')}{' '}
              {new Date(stats.openUntil).toLocaleString()}
            </p>
          )}
          <p>
            {t(
              'Chọn vùng nhỏ hoặc nhập một điểm trong vùng để chỉ chuẩn bị ô 0,01° chứa điểm đó.',
              'Choose a small region or enter a point inside it to prepare only its 0.01° cell.',
            )}
          </p>
          <div className="mo-toolbar">
            <Select
              style={{ minWidth: 190 }}
              placeholder={t('Vùng hoạt động', 'Operating area')}
              value={code}
              onChange={choose}
              options={stats.regions.map((r) => ({
                value: r.code,
                label: r.name,
              }))}
            />
            <InputNumber
              placeholder={t('Vĩ độ', 'Latitude')}
              min={-90}
              max={90}
              value={lat}
              onChange={latitude}
            />
            <InputNumber
              placeholder={t('Kinh độ', 'Longitude')}
              min={-180}
              max={180}
              value={lon}
              onChange={longitude}
            />
            {[false, true].map((refresh) => (
              <Button
                key={String(refresh)}
                loading={busy}
                disabled={
                  !code ||
                  !stats.enabled ||
                  !!wait ||
                  (lat === null) !== (lon === null)
                }
                onClick={() => void prepare(refresh)}
              >
                {refresh ? t('Làm mới', 'Refresh') : t('Chuẩn bị', 'Prepare')}
                {wait > 0 ? ' · ' + wait + 's' : ''}
              </Button>
            ))}
          </div>
        </>
      )}
      {failed && (
        <Alert
          type="error"
          message={t(
            'Chưa tải được dữ liệu. Kiểm tra lại vùng và tọa độ.',
            'Could not load. Check area and coordinates.',
          )}
        />
      )}
      {job && (
        <Alert
          type={job.state === 'READY' ? 'success' : 'warning'}
          message={
            job.state === 'LIMIT'
              ? t(
                  'Vùng quá lớn. Hãy nhập một điểm ưu tiên.',
                  'Region too large. Enter a priority point.',
                )
              : job.state + ' · ' + job.total
          }
        />
      )}
      <a href="https://www.openstreetmap.org/copyright">
        © OpenStreetMap contributors
      </a>
    </>
  )
}
