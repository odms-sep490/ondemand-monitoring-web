import { useState } from 'react'
import { Alert, Button, Skeleton } from 'antd'
import {
  CheckCircleFilled,
  DownOutlined,
  UnorderedListOutlined,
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
  return (
    <div className="oso-extra">
      {context && <small>{context}</small>}
      <strong>{r.name}</strong>
      {r.priority === 'HIGH' && <em>{tr('Ưu tiên cao', 'High priority')}</em>}
      <p>{r.description}</p>
      {r.location && (
        <p>
          {tr('Vị trí', 'Location')} · {r.location}
        </p>
      )}
      {r.expectedResult && (
        <p>
          {tr('Kết quả mong muốn', 'Expected result')} · {r.expectedResult}
        </p>
      )}
      {amount && <p>{amount}</p>}
      {(r.kind === 'ADVICE' || advice) && (
        <b>
          {tr('Nhờ tư vấn', 'Advice requested')}
          {advice && ' · ' + advice}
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
              ? tr('Thu gọn', 'Collapse all')
              : tr('Mở tất cả', 'Expand all')}
          </Button>
        )
      }
    >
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
                  <span>
                    <strong>{o.name}</strong>
                    <span className="oso-service">
                      {services.map((s) => s.name).join(' · ')}
                    </span>
                  </span>
                  <span className="oso-badges">
                    <span>
                      {tasks.length} {tr('công việc', 'tasks')}
                    </span>
                    {requests.length > 0 && (
                      <span>
                        {requests.length} {tr('yêu cầu', 'requests')}
                      </span>
                    )}
                  </span>
                  <DownOutlined />
                </button>
                {expanded && (
                  <div className="oso-detail">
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
                    <h4>{tr('Checklist đã chọn', 'Selected checklist')}</h4>
                    {!tasks.length && (
                      <p>
                        {tr(
                          'Chưa có công việc trong checklist.',
                          'No checklist tasks yet.',
                        )}
                      </p>
                    )}
                    {tasks.map((t) => (
                      <div className="oso-task" key={t.id}>
                        <CheckCircleFilled />
                        <div>
                          {t.title}
                          {services.length > 1 && <small>{names(t)}</small>}
                          {[
                            ...new Set(
                              t.sources?.map((s) => s.notes).filter(Boolean),
                            ),
                          ].map((note) => (
                            <p key={note}>{note}</p>
                          ))}
                        </div>
                        <b>
                          {evidence(
                            {
                              ...t,
                              seconds: t.groups?.reduce(
                                (n, g) => n + (g.totals?.seconds ?? 0),
                                0,
                              ),
                            },
                            tr,
                          )}
                        </b>
                      </div>
                    ))}
                    {requests.length > 0 && (
                      <h4>
                        {tr(
                          'Yêu cầu bổ sung và tư vấn',
                          'Additional requests and advice',
                        )}
                      </h4>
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
