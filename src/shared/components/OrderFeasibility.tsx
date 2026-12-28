import { orderV2Flag } from '../../config/env'
import { useEffect, useRef, useState } from 'react'
import { Alert, Button } from 'antd'
import { apiRequest } from '../api/httpClient'
import { SurveyCalendar } from './SurveyCalendar'
import 'leaflet/dist/leaflet.css'

type Target = {
  object_id: string
  label: string
  boundary: string
  accessible: boolean | null
  feasible: boolean | null
  responsible: string | null
  conditions: string | null
  cost_impact: string | null
}
type Service = {
  object_id: string
  application_id: string
  label: string
  name_vi?: string
  name_en?: string
  source_type: string
}
function serviceName(s: Service, i: number) {
  return (
    (i ? s.name_en : s.name_vi) ||
    s.name_vi ||
    (s.source_type === 'CUSTOM'
      ? ['Theo yêu cầu', 'Custom'][i]
      : ['Dịch vụ', 'Service'][i]) +
      ' · ' +
      s.application_id.slice(0, 8)
  )
}
export function SurveyTargets({ row, path, i }: Omit<Props, 'refresh'>) {
  const [services, set] =
    useState<
      (Service & { reason: string; valid_until: string; decision: string })[]
    >()
  const [error, fail] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    void apiRequest<
      (Service & { reason: string; valid_until: string; decision: string })[]
    >(path + '/feasibility/survey?scope=' + row.scope, {
      signal: controller.signal,
    })
      .then(set)
      .catch(() => {
        if (!controller.signal.aborted) fail(true)
      })
    return () => controller.abort()
  }, [path, row.scope])
  if (error)
    return (
      <Alert
        type="warning"
        message={
          [
            'Không tải được mục tiêu khảo sát.',
            'Unable to load survey targets.',
          ][i]
        }
      />
    )
  return (
    <section>
      <h4>{['Mục tiêu khảo sát', 'Survey targets'][i]}</h4>
      {orderV2Flag(import.meta.env.VITE_ORDER_V2_APPOINTMENT_ENABLED) && (
        <SurveyCalendar id={row.id} />
      )}
      {services?.map((s) => (
        <p key={s.application_id}>
          <strong>
            {s.label} · {serviceName(s, i)}
          </strong>
          <br />
          {s.reason}
          <br />
          {decisionLabels[s.decision]?.[i]}
          <br />
          {['Đánh giá có hiệu lực đến', 'Assessment valid through'][i]}{' '}
          {s.valid_until}
        </p>
      ))}
    </section>
  )
}
const decisionLabels: Record<string, string[]> = {
  REQUIRED: ['Bắt buộc khảo sát', 'Required'],
  RECOMMENDED: ['Khuyến nghị khảo sát', 'Recommended'],
  WAIVED: ['Miễn khảo sát', 'Waive visit'],
  REUSED: ['Dùng lại biên bản', 'Reuse report'],
}
type Candidate = {
  application_id: string
  report_id: string
  revision: number
  surveyed_on: string
  covered: string
  effective_until: string
  exact_area: boolean
  source_conditions: string
}
type Preview = {
  candidates?: Candidate[]
  policy?: { version: number; waiver: boolean; coverage: number }
  services: Service[]
  area: string
  targets: Target[]
  assessment: {
    status: string
    operatingAreaName: string
    errors: string[]
    warnings: string[]
    outside: object[]
  }
  surveyEnabled: boolean
  evidence: string | null
  validUntil: string | null
}
type Props = {
  path: string
  row: { id: string; scope: string; version: number; workflow_version: number }
  i: number
  refresh: () => void
}

function Overlay({ data }: { data: Preview }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let disposed = false
    let remove = () => {}
    void import('leaflet').then(({ default: L }) => {
      if (!ref.current || disposed) return
      const map = L.map(ref.current, { scrollWheelZoom: false })
      remove = () => {
        map.remove()
      }
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map)
      const outline = L.geoJSON(JSON.parse(data.area), {
        style: { color: '#2563eb', fillOpacity: 0.05 },
      }).addTo(map)
      data.targets.forEach((t, index) => {
        const text = document.createElement('span')
        text.textContent = t.label || String(index + 1)
        L.geoJSON(JSON.parse(t.boundary), { style: { color: '#0f766e' } })
          .bindTooltip(text)
          .addTo(map)
      })
      data.candidates?.forEach((c) =>
        L.geoJSON(JSON.parse(c.covered), {
          style: { color: '#9333ea', dashArray: '5 5', fillOpacity: 0.08 },
        }).addTo(map),
      )
      data.assessment.outside.forEach((region) =>
        L.geoJSON(region as GeoJSON.GeoJsonObject, {
          style: { color: '#dc2626' },
        }).addTo(map),
      )
      map.fitBounds(outline.getBounds(), { padding: [12, 12], maxZoom: 19 })
    })
    return () => {
      disposed = true
      remove()
    }
  }, [data])
  return (
    <div ref={ref} style={{ height: 240, borderRadius: 12, marginBlock: 12 }} />
  )
}

export function OrderFeasibility({ path, row, i, refresh }: Props) {
  const [data, set] = useState<Preview>()
  const [busy, wait] = useState(false)
  const [error, fail] = useState(false)
  const url = path + '/feasibility'
  const t = (vi: string, en: string) => [vi, en][i]
  async function load() {
    wait(true)
    fail(false)
    try {
      set(
        await apiRequest<Preview>(url + '?scope=' + row.scope, {
          timeoutMs: 30000,
        }),
      )
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  async function save(form: FormData, requestSurvey: boolean) {
    if (!data || busy) return
    wait(true)
    fail(false)
    try {
      await apiRequest(url, {
        method: 'POST',
        timeoutMs: 30000,
        body: {
          operation: crypto.randomUUID(),
          scope: row.scope,
          version: row.version,
          workflowVersion: row.workflow_version,
          validUntil: form.get('until'),
          evidence: form.get('evidence'),
          requestSurvey,
          policyVersion: data.policy?.version,
          choices: requestSurvey
            ? data.services.map((s) => {
                const applicationId = s.application_id
                const decision = form.get('mode' + applicationId) || 'REQUIRED'
                return {
                  applicationId,
                  decision,
                  reason: form.get('why' + applicationId),
                  reportId:
                    decision === 'REQUIRED'
                      ? undefined
                      : data.candidates?.find(
                          (c) => c.application_id === applicationId,
                        )?.report_id,
                }
              })
            : undefined,
          targets: data.targets.map(({ object_id: id }) => ({
            objectId: id,
            accessible: form.has(id + 'access'),
            feasible: form.has(id + 'possible'),
            responsible: form.get(id + 'owner'),
            conditions: form.get(id + 'note'),
            costImpact: form.get(id + 'cost'),
          })),
        },
      })
      refresh()
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  const result = data?.assessment
  return (
    <section style={{ marginBlock: 16 }}>
      {error && (
        <Alert
          type="error"
          message={t(
            'Kiểm tra lại điều kiện, thời hạn và phiên bản đơn.',
            'Check conditions, expiry and order version.',
          )}
        />
      )}
      {!data && (
        <Button loading={busy} onClick={() => void load()}>
          {t('Kiểm tra khu vực và tính khả thi', 'Check area and feasibility')}
        </Button>
      )}
      {data && result && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void save(
              new FormData(e.currentTarget),
              (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                'value',
              ) === 'survey',
            )
          }}
        >
          <h4>{result.operatingAreaName}</h4>
          <Overlay data={data} />
          {!!data.candidates?.length && (
            <p style={{ color: '#9333ea' }}>
              {t(
                'Nét tím · Khu vực đã khảo sát. Độ phủ tối thiểu',
                'Purple · Previous coverage. Minimum overlap',
              )}{' '}
              {data.policy?.coverage}%
            </p>
          )}
          <small>
            {t(
              'Xanh dương · Khu vực đơn — Xanh lá · Đối tượng — Đỏ · Ngoài vùng phục vụ',
              'Blue · Order area — Green · Objects — Red · Outside service area',
            )}
          </small>
          <p>
            {t(
              'Tra cứu sơ bộ, không thay thế giấy phép bay.',
              'Preliminary check only. A flight permit is separate.',
            )}
          </p>
          {result.status !== 'VALID' && (
            <Alert
              type="warning"
              message={
                result.errors.join(' ') ||
                (result.warnings.includes('RESTRICTED')
                  ? t('Có vùng hạn chế bay.', 'Flight restriction detected.')
                  : t(
                      'Chưa xác minh được vùng bay.',
                      'Flight area unverified.',
                    ))
              }
            />
          )}
          <fieldset
            disabled={busy}
            style={{ display: 'grid', gap: 10, border: 0, padding: 0 }}
          >
            {data.targets.map((v, index) => (
              <div
                key={v.object_id}
                style={{
                  display: 'grid',
                  gap: 8,
                  padding: 12,
                  background: '#f5f8fc',
                  borderRadius: 10,
                }}
              >
                <strong>
                  {index + 1}. {v.label}
                </strong>
                <ul>
                  {data.services
                    .filter((s) => s.object_id === v.object_id)
                    .map((s) => {
                      const c = data.candidates?.find(
                        (x) => x.application_id === s.application_id,
                      )
                      return (
                        <li key={s.application_id} style={{ marginBottom: 10 }}>
                          <strong>{serviceName(s, i)}</strong>
                          {c ? (
                            <div style={{ display: 'grid', gap: 6 }}>
                              <small>
                                {t('Biên bản', 'Report')}{' '}
                                {c.report_id.slice(0, 8)} · v{c.revision} ·{' '}
                                {c.surveyed_on} → {c.effective_until}
                              </small>
                              <small>
                                {t(
                                  'Điều kiện gốc phải còn đúng',
                                  'Original conditions must still apply',
                                )}{' '}
                                · {c.source_conditions}
                              </small>
                              <select
                                name={'mode' + s.application_id}
                                aria-label={serviceName(s, i)}
                              >
                                {Object.entries(decisionLabels)
                                  .filter(
                                    ([k]) =>
                                      k !== 'WAIVED' ||
                                      (data.policy?.waiver && c.exact_area),
                                  )
                                  .map(([key, label]) => (
                                    <option value={key} key={key}>
                                      {label[i]}
                                    </option>
                                  ))}
                              </select>
                              <label>
                                {t('Lý do khi thay đổi', 'Reason for change')}{' '}
                                <input
                                  className="ant-input"
                                  name={'why' + s.application_id}
                                  maxLength={500}
                                />
                              </label>
                            </div>
                          ) : (
                            <p>{decisionLabels.REQUIRED[i]}</p>
                          )}
                        </li>
                      )
                    })}
                </ul>
                <label>
                  <input
                    type="checkbox"
                    name={v.object_id + 'access'}
                    defaultChecked={!!v.accessible}
                  />{' '}
                  {t('Có quyền tiếp cận', 'Access confirmed')}
                </label>
                <label>
                  <input
                    type="checkbox"
                    name={v.object_id + 'possible'}
                    defaultChecked={!!v.feasible}
                  />{' '}
                  {t('Đủ điều kiện thực hiện', 'Feasible')}
                </label>
                <label>
                  {t('Người phụ trách', 'Responsible party')}{' '}
                  <input
                    required
                    name={v.object_id + 'owner'}
                    defaultValue={v.responsible ?? ''}
                    maxLength={120}
                  />
                </label>
                <label>
                  {t('Điều kiện', 'Conditions')}{' '}
                  <textarea
                    style={{ width: '100%' }}
                    required
                    name={v.object_id + 'note'}
                    defaultValue={v.conditions ?? ''}
                    maxLength={500}
                  />
                </label>
                <label>
                  {t('Tác động chi phí', 'Cost impact')}{' '}
                  <input
                    required
                    name={v.object_id + 'cost'}
                    defaultValue={v.cost_impact ?? ''}
                    maxLength={200}
                  />
                </label>
              </div>
            ))}
            <label>
              {t('Căn cứ tra cứu', 'Evidence')}{' '}
              <textarea
                required
                name="evidence"
                style={{ width: '100%' }}
                defaultValue={data.evidence ?? ''}
                maxLength={500}
              />
            </label>
            <label>
              {t('Hiệu lực đến', 'Valid through')}{' '}
              <input
                type="date"
                required
                name="until"
                defaultValue={data.validUntil ?? ''}
              />
            </label>
            <Button htmlType="submit" disabled={busy}>
              {t('Lưu để xử lý tiếp', 'Save for follow-up')}
            </Button>
            {data.surveyEnabled && (
              <Button
                type="primary"
                htmlType="submit"
                value="survey"
                disabled={busy || result.status !== 'VALID'}
              >
                {data.candidates?.length
                  ? t('Chốt mục tiêu khảo sát', 'Save survey decisions')
                  : t('Chuyển sang khảo sát', 'Require site survey')}
              </Button>
            )}
          </fieldset>
        </form>
      )}
    </section>
  )
}
