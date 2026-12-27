import { useState } from 'react'
import { Alert, Button, Skeleton } from 'antd'
import {
  CameraOutlined,
  CompassOutlined,
  DownOutlined,
  EnvironmentOutlined,
  UnorderedListOutlined,
  VideoCameraOutlined,
} from '@ant-design/icons'
import { apiRequest } from '../../../../../shared/api/httpClient'
import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { useLanguage } from '../../../../../shared/i18n'
import type { Snapshot } from '../../../../../shared/components/ScopeHistory'
import type {
  Detail,
  HistoryRequest,
} from '../../../../../shared/components/ChecklistHistory'
import { Card } from '../../../components/common/ui'
import { exampleFor } from '../../CreateOrder/objects/objectExamples'
import type { Tr } from '../../CreateOrder/objects/draft'
import './SubmittedObjects.css'

type Props = { order: string; scope: string; revision: number }
type Task = Detail['items'][number]

function evidence(
  row: {
    images?: number | null
    videos?: number | null
    seconds?: number | null
    points?: number
  },
  tr: Tr,
) {
  return [
    row.images && row.images + ' ' + tr('ảnh', 'photos'),
    row.videos && row.videos + ' video',
    row.seconds && row.seconds + ' ' + tr('giây', 'sec'),
    row.points && row.points + ' ' + tr('điểm', 'points'),
  ]
    .filter(Boolean)
    .join(' · ')
}
function RequestRow({
  request: r,
  context,
  tr,
}: {
  request: HistoryRequest
  context?: string
  tr: Tr
}) {
  const fields = {
    RESULT: tr('Kết quả', 'Result'),
    MEDIA: tr('Loại bằng chứng', 'Media type'),
    IMAGES: tr('Số ảnh', 'Photos'),
    VIDEOS: tr('Số video', 'Videos'),
    SECONDS: tr('Thời lượng', 'Duration'),
    ANGLE: tr('Góc chụp', 'Angle'),
    LOCATION: tr('Vị trí', 'Location'),
    CRITERIA: tr('Tiêu chí nghiệm thu', 'Acceptance criteria'),
  }
  const advice = r.adviceFields
    ?.map((k) => fields[k])
    .filter(Boolean)
    .join(', ')
  const amount = evidence(r, tr)
  const desc = r.description?.trim()
  const expected = r.expectedResult?.trim()
  return (
    <div className="oso-extra">
      <div className="oso-extra-head">
        <div className="oso-extra-title">
          {context && <small>{context}</small>}
          <strong>{r.name}</strong>
          {r.kind === 'WORK' ? (
            <span className="oso-kind-tag">
              {tr('Tự tạo', 'Custom')}
            </span>
          ) : (
            <span className="oso-kind-tag is-advice">
              {tr('Nhờ tư vấn', 'Advice')}
            </span>
          )}
          {r.priority === 'HIGH' && <em>{tr('Ưu tiên cao', 'High priority')}</em>}
        </div>
        {amount && (
          <span className="oso-media-pill">
            {r.videos ? <VideoCameraOutlined /> : <CameraOutlined />}
            <span>{amount}</span>
          </span>
        )}
      </div>
      {desc && <p className="oso-task-desc">{desc}</p>}
      {(r.angles || r.location || (expected && expected !== desc)) && (
        <div className="oso-spec-list">
          {r.angles && (
            <div className="oso-spec-item">
              <span className="oso-spec-badge is-angle">{tr('Góc chụp', 'Angles')}</span>
              <span>{r.angles}</span>
            </div>
          )}
          {r.location && (
            <div className="oso-spec-item">
              <span className="oso-spec-badge">{tr('Vị trí', 'Location')}</span>
              <span>{r.location}</span>
            </div>
          )}
          {expected && expected !== desc && (
            <div className="oso-spec-item">
              <span className="oso-spec-badge is-accept">{tr('Nghiệm thu', 'Acceptance')}</span>
              <span>{expected}</span>
            </div>
          )}
        </div>
      )}
      {advice && (
        <b className="oso-advice-note">
          {tr('Cần tư vấn:', 'Advice on:')} {advice}
        </b>
      )}
    </div>
  )
}
export function SubmittedObjects({ order, scope, revision }: Props) {
  const { lang } = useLanguage()
  const tr: Tr = (vi, en) => (lang === 'vi' ? vi : en)
  const [open, setOpen] = useState<Set<string>>()
  const query = useApiQuery(
    async (signal) => {
      const path = '/api/orders/' + encodeURIComponent(order)
      const [snapshot, checklist] = await Promise.all([
        apiRequest<Snapshot>(
          path + '/scope-revisions/' + encodeURIComponent(scope),
          { signal },
        ),
        apiRequest<Detail>(path + '/checklist-history/' + revision, { signal }),
      ])
      if (
        snapshot.entry.id !== scope ||
        checklist.scopeId !== scope ||
        checklist.revision !== revision
      )
        throw new Error('Scope revision mismatch')
      return { snapshot, checklist }
    },
    [order, scope, revision],
  )
  const data = query.data
  const body = data?.snapshot.body
  const objects = body?.objects ?? []
  const all = objects.length > 0 && open?.size === objects.length
  const active = open ?? new Set(objects.slice(0, 1).map((o) => o.id))
  const general = data?.checklist.requests.filter((r) =>
    r.targets?.some((t) => t.level === 'ORDER'),
  )
  const unmapped = data?.checklist.requests.filter(
    (r) =>
      !r.targets?.some(
        (t) => t.level === 'ORDER' || objects.some((o) => o.id === t.objectId),
      ),
  )
  const scopeTotals = data
    ? {
        items: data.checklist.items.length,
        requests: data.checklist.requests.filter((r) => r.kind === 'WORK').length,
        images:
          data.checklist.items.reduce((sum, item) => sum + (item.images ?? 0), 0) +
          data.checklist.requests.reduce((sum, req) => sum + (req.images ?? 0), 0),
        videos:
          data.checklist.items.reduce((sum, item) => sum + (item.videos ?? 0), 0) +
          data.checklist.requests.reduce((sum, req) => sum + (req.videos ?? 0), 0),
      }
    : null
  return (
    <Card
      className="oso"
      icon={<UnorderedListOutlined />}
      title={tr('Nội dung theo đối tượng', 'Monitoring by object')}
      actions={
        objects.length > 1 && (
          <Button
            type="link"
            onClick={() =>
              setOpen(new Set(all ? [] : objects.map((o) => o.id)))
            }
          >
            {all
              ? tr('Thu gọn tất cả', 'Collapse all')
              : tr('Mở tất cả', 'Expand all')}
          </Button>
        )
      }
    >
      {scopeTotals && objects.length > 0 && (
        <div className="oso-overview-strip">
          <span>
            <strong>{objects.length}</strong> {tr('đối tượng', 'objects')}
          </span>
          <span>
            <strong>{scopeTotals.items + scopeTotals.requests}</strong>{' '}
            {tr('hạng mục', 'items')}
          </span>
          {evidence(
            { images: scopeTotals.images, videos: scopeTotals.videos },
            tr,
          ) && (
            <span>
              <strong>
                {evidence(
                  { images: scopeTotals.images, videos: scopeTotals.videos },
                  tr,
                )}
              </strong>
            </span>
          )}
        </div>
      )}
      {query.error ? (
        <Alert
          type="warning"
          showIcon
          message={tr(
            'Chưa tải được nội dung đúng phiên bản của đơn.',
            'Could not load the matching order version.',
          )}
          action={
            <Button onClick={query.reload}>{tr('Thử lại', 'Retry')}</Button>
          }
        />
      ) : !data || !body ? (
        <Skeleton active />
      ) : (
        <>
          {objects.map((o) => {
            const { Icon } = exampleFor(o.typeCode, tr)
            const tasks = data.checklist.items.filter(
              (t) => t.objectId === o.id,
            )
            const requests = data.checklist.requests.filter((r) =>
              r.targets?.some((t) => t.objectId === o.id),
            )
            const apps =
              body.schemaVersion === 2
                ? body.serviceApplications.filter((a) => a.objectId === o.id)
                : []
            const services = apps.map((app) => {
              const profile =
                data.snapshot.serviceSnapshot?.applications[app.applicationId]
                  ?.service
              const custom =
                body.schemaVersion === 2
                  ? body.customServiceRequests.find(
                      (q) => q.requestId === app.customRequestId,
                    )
                  : undefined
              const fallback = tasks
                .flatMap((t) => t.sources ?? [])
                .find((s) => s.applicationId === app.applicationId)?.name
              const name = profile
                ? tr(profile.nameVi, profile.nameEn)
                : custom?.name ||
                  (fallback && tr(fallback.vi, fallback.en)) ||
                  tr('Dịch vụ theo yêu cầu', 'Custom service')
              return { app, name, custom }
            })
            const names = (task: Task) =>
              services
                .filter(({ app }) =>
                  task.sources?.some(
                    (s) => s.applicationId === app.applicationId,
                  ),
                )
                .map((s) => s.name)
                .join(' · ')
            const expanded = active.has(o.id)
            const zone = data.snapshot.report?.zones?.find((z) => z.id === o.id)
            const catalogType = data.snapshot.catalog?.types?.find(
              (type) => type.code === o.typeCode,
            )
            const typeLabel = catalogType
              ? tr(catalogType.nameVi, catalogType.nameEn)
              : null
            const sourceLabel = zone?.source
              ? zone.source === 'OSM'
                ? 'OpenStreetMap'
                : zone.source === 'OSM_EDITED'
                  ? tr('OpenStreetMap (đã chỉnh)', 'OpenStreetMap (edited)')
                  : tr('Tự vẽ trên bản đồ', 'Drawn on map')
              : o.shape === 'WHOLE_AREA'
                ? tr('Toàn khu vực', 'Whole area')
                : null
            const areaLabel = zone?.areaM2
              ? `${Math.round(zone.areaM2).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')} m²`
              : null
            const answerEntries = Object.entries(o.answers ?? {}).map(
              ([code, ans]) => {
                const field = data.snapshot.catalog?.fields?.find(
                  (f) => f.code === code,
                )
                const label = field ? tr(field.nameVi, field.nameEn) : code
                const formatVal = (val: unknown) => {
                  if (typeof val === 'boolean') return val ? tr('Có', 'Yes') : tr('Không', 'No')
                  const opt = field?.options?.find((optItem) => optItem.code === val)
                  return opt ? tr(opt.nameVi, opt.nameEn) : String(val)
                }
                const display = ans.unknown
                  ? tr('Không rõ', 'Unknown')
                  : [...(Array.isArray(ans.value) ? ans.value : [ans.value])]
                      .filter((v) => v !== null && v !== undefined && String(v).trim() !== '')
                      .map(formatVal)
                      .join(', ') + (field?.unit ? ` ${field.unit}` : '')
                return display.trim() ? { code, label, display: display.trim() } : null
              },
            ).filter((entry): entry is { code: string; label: string; display: string } => Boolean(entry))
            const totalImages =
              tasks.reduce((sum, item) => sum + (item.images ?? 0), 0) +
              requests.reduce((sum, req) => sum + (req.images ?? 0), 0)
            const totalVideos =
              tasks.reduce((sum, item) => sum + (item.videos ?? 0), 0) +
              requests.reduce((sum, req) => sum + (req.videos ?? 0), 0)
            const totalMediaText = evidence(
              { images: totalImages, videos: totalVideos },
              tr,
            )
            return (
              <section key={o.id} className="oso-object">
                <button
                  type="button"
                  className="oso-trigger"
                  aria-expanded={expanded}
                  onClick={() => {
                    const next = new Set(active)
                    if (expanded) next.delete(o.id)
                    else next.add(o.id)
                    setOpen(next)
                  }}
                >
                  <span className="oso-icon">
                    <Icon />
                  </span>
                  <span className="oso-header-main">
                    <span className="oso-title-line">
                      <strong>{o.name}</strong>
                      {typeLabel && typeLabel.toLowerCase() !== o.name.trim().toLowerCase() && (
                        <span className="oso-type-chip">{typeLabel}</span>
                      )}
                    </span>
                    <span className="oso-meta-line">
                      {services.length > 0 && (
                        <span className="oso-service-tag">
                          {services.map((s) => s.name).join(' · ')}
                        </span>
                      )}
                      {areaLabel && (
                        <span className="oso-meta-chip">
                          <CompassOutlined /> {areaLabel}
                        </span>
                      )}
                      {sourceLabel && (
                        <span className="oso-meta-chip">
                          <EnvironmentOutlined /> {sourceLabel}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="oso-badges">
                    <span>
                      {tasks.length} {tr('hạng mục', 'items')}
                    </span>
                    {totalMediaText && (
                      <span className="is-media">{totalMediaText}</span>
                    )}
                    {requests.length > 0 && (
                      <span className="is-extra">
                        {requests.length} {tr('bổ sung', 'extra')}
                      </span>
                    )}
                  </span>
                  <span className="oso-chevron-wrap" aria-hidden="true">
                    <DownOutlined />
                  </span>
                </button>
                {expanded && (
                  <div className="oso-detail">
                    {(o.description?.trim() || answerEntries.length > 0) && (
                      <div className="oso-obj-meta">
                        {answerEntries.map((entry) => (
                          <span className="oso-answer-chip" key={entry.code}>
                            <strong>{entry.label}:</strong> {entry.display}
                          </span>
                        ))}
                        {o.description?.trim() && (
                          <p>
                            <strong>{tr('Ghi chú đối tượng:', 'Object note:')}</strong>{' '}
                            {o.description.trim()}
                          </p>
                        )}
                      </div>
                    )}
                    {services.map(({ app, name, custom }) => {
                      const lines = [
                        custom?.description,
                        app.purpose || custom?.purpose,
                        app.focusArea,
                        app.notes,
                        app.expectedResult || custom?.expectedResult,
                      ].filter(Boolean)
                      return lines.length ? (
                        <div className="oso-note" key={app.applicationId}>
                          <strong>
                            {services.length > 1
                              ? name
                              : tr('Yêu cầu dịch vụ', 'Service details')}
                          </strong>
                          {[...new Set(lines)].map((line) => (
                            <p key={line}>{line}</p>
                          ))}
                        </div>
                      ) : null
                    })}
                    <div className="oso-section-head">
                      <h4>{tr('Hạng mục đã chọn', 'Selected checklist items')}</h4>
                      <span>{tasks.length}</span>
                    </div>
                    {!tasks.length && (
                      <p className="oso-empty-copy">
                        {tr(
                          'Chưa có hạng mục nào được chọn.',
                          'No checklist items selected yet.',
                        )}
                      </p>
                    )}
                    <div className="oso-task-list">
                      {tasks.map((t, index) => {
                        const desc = t.description?.trim() || ''
                        const outputs = (t.expectedOutputs ?? [])
                          .map((entry) => entry.trim())
                          .filter((entry) => entry.length > 0 && entry !== desc)
                        const angles = [
                          ...new Set(
                            (t.groups ?? [])
                              .flatMap((g) => g.angles ?? [])
                              .map((a) => a.trim())
                              .filter(Boolean),
                          ),
                        ]
                        const notes = [
                          ...new Set(
                            (t.sources ?? [])
                              .map((s) => s.notes?.trim())
                              .filter((n): n is string => Boolean(n) && n !== desc),
                          ),
                        ]
                        const mediaLabel = evidence(
                          {
                            ...t,
                            seconds:
                              t.seconds ??
                              t.groups?.reduce(
                                (n, g) => n + (g.totals?.seconds ?? 0),
                                0,
                              ),
                          },
                          tr,
                        )
                        return (
                          <div className="oso-task-card" key={t.id}>
                            <div className="oso-task-top">
                              <span className="oso-task-num">
                                {String(index + 1).padStart(2, '0')}
                              </span>
                              <div className="oso-task-title-wrap">
                                <strong>{t.title}</strong>
                                {services.length > 1 && <small>{names(t)}</small>}
                              </div>
                              {mediaLabel && (
                                <span className="oso-media-pill">
                                  {t.videos > 0 ? <VideoCameraOutlined /> : <CameraOutlined />}
                                  <span>{mediaLabel}</span>
                                </span>
                              )}
                            </div>
                            {(desc || outputs.length > 0 || angles.length > 0 || notes.length > 0) && (
                              <div className="oso-task-content">
                                {desc && <p className="oso-task-desc">{desc}</p>}
                                {(outputs.length > 0 || angles.length > 0 || notes.length > 0) && (
                                  <div className="oso-spec-list">
                                    {outputs.length > 0 && (
                                      <div className="oso-spec-item">
                                        <span className="oso-spec-badge is-accept">
                                          {tr('Nghiệm thu', 'Acceptance')}
                                        </span>
                                        <span>{outputs.join(' · ')}</span>
                                      </div>
                                    )}
                                    {angles.length > 0 && (
                                      <div className="oso-spec-item">
                                        <span className="oso-spec-badge is-angle">
                                          {tr('Góc chụp', 'Angles')}
                                        </span>
                                        <span>{angles.join(', ')}</span>
                                      </div>
                                    )}
                                    {notes.map((note) => (
                                      <div className="oso-spec-item" key={note}>
                                        <span className="oso-spec-badge">
                                          {tr('Ghi chú', 'Note')}
                                        </span>
                                        <span>{note}</span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                    {requests.length > 0 && (
                      <div className="oso-section-head">
                        <h4>
                          {tr(
                            'Hạng mục tự tạo và yêu cầu bổ sung',
                            'Custom items and additional requests',
                          )}
                        </h4>
                        <span>{requests.length}</span>
                      </div>
                    )}
                    {requests.map((r) => {
                      const target = r.targets?.find((t) => t.objectId === o.id)
                      const service = services.find(
                        (s) => s.app.applicationId === target?.applicationId,
                      )
                      const task =
                        target?.code &&
                        tasks.find((t) =>
                          t.sources?.some(
                            (s) =>
                              s.applicationId === target.applicationId &&
                              s.code === target.code,
                          ),
                        )
                      return (
                        <RequestRow
                          key={r.id}
                          request={r}
                          tr={tr}
                          context={[
                            services.length > 1 && service?.name,
                            task && task.title,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        />
                      )
                    })}
                  </div>
                )}
              </section>
            )
          })}
          {!!general?.length && (
            <h4>{tr('Yêu cầu chung cho cả đơn', 'Order-wide requests')}</h4>
          )}
          {general?.map((r) => (
            <RequestRow key={r.id} request={r} tr={tr} />
          ))}
          {!!unmapped?.length && (
            <h4>
              {tr(
                'Yêu cầu chưa xác định đối tượng',
                'Requests without a linked object',
              )}
            </h4>
          )}
          {unmapped?.map((r) => (
            <RequestRow key={r.id} request={r} tr={tr} />
          ))}
        </>
      )}
    </Card>
  )
}
