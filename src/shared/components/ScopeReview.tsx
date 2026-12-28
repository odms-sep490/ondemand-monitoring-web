import { useState, type ReactNode } from 'react'
import { Button, Checkbox, Drawer, Select, Space, Tag } from 'antd'
import { useLanguage } from '../i18n'
import type { Snapshot } from './ScopeHistory'
import {
  polygons,
  type Item,
} from '../../features/customer/pages/CreateOrder/objects/draft'

const labels = {
  CUSTOM: ['Yêu cầu riêng', 'Custom request'],
  OUTSIDE: ['Ngoài đề xuất', 'Outside recommendations'],
  SPECIAL: ['Ghi chú riêng', 'Special instructions'],
  CHECKLIST_ADVICE: ['Tư vấn checklist', 'Checklist advice'],
  OUTPUT_ADVICE: ['Tư vấn đầu ra', 'Output advice'],
  PAIR_REASON: ['Cần xem lý do kết hợp', 'Review combination'],
  UNKNOWN_FIELD: ['Thiếu thông tin bắt buộc', 'Unknown required field'],
  UNAVAILABLE: ['Dịch vụ ngừng cung cấp', 'Service unavailable'],
  MANUAL: ['Tự vẽ', 'Manual boundary'],
  OVERLAP: ['Đã giải thích chồng lấn', 'Explained overlap'],
  LARGE: ['Phạm vi lớn', 'Large scope'],
  PAIR_WARNING: ['Lưu ý khi kết hợp', 'Combination warning'],
} as const
type Issue = {
  objectId?: string | null
  applicationId?: string | null
  groupId?: string | null
  type: keyof typeof labels
  context: string
  severity: 'INFO' | 'REVIEW' | 'ACTION_REQUIRED'
  status?: 'OPEN' | 'RESOLVED' | null
  internalNote?: string | null
  previousRevision?: string | null
  suggestReuse: boolean
}
export type ReviewReport = {
  revision: string
  groups: number
  open: number
  issues: Issue[]
}

export function ScopeReview({
  snapshot,
  report,
  renderItem,
  compare,
}: {
  snapshot: Snapshot
  report: ReviewReport
  renderItem: (item: Item, focus?: string) => ReactNode
  compare: (revision: string) => void
}) {
  const { lang } = useLanguage()
  const tr = (vi: string, en: string) => (lang === 'vi' ? vi : en)
  const [filter, setFilter] = useState('')
  const [selected, select] = useState<string>()
  const [focus, setFocus] = useState<string>()
  const [open, setOpen] = useState(false)
  const [objects, showObjects] = useState(true)
  const [points, showPoints] = useState(true)
  const { body } = snapshot
  if (body.schemaVersion !== 2 || report.revision !== snapshot.entry.id)
    return null
  const item = body.objects.find((i) => i.id === selected)
  const choose = (id: string, app?: string) => {
    select(id)
    setFocus(app)
    setOpen(true)
  }
  const levels = {
    ACTION_REQUIRED: tr('Cần xử lý', 'Action required'),
    REVIEW: tr('Cần xem xét', 'Review'),
    INFO: tr('Thông tin', 'Information'),
    OPEN: tr('Chưa xử lý', 'Open'),
    RESOLVED: tr('Đã xử lý', 'Resolved'),
  }
  const visible = report.issues.filter(
    (i) => !filter || i.severity === filter || i.status === filter,
  )
  const items = body.objects.filter(
    (o) => !filter || visible.some((i) => !i.objectId || i.objectId === o.id),
  )
  const groups = new Map<string, Issue[]>()
  for (const issue of visible) {
    const key = issue.groupId ?? issue.objectId ?? 'area'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)?.push(issue)
  }
  const area = body.area.coverageArea
  const coords = [
    area,
    ...body.objects.flatMap((i) => polygons(i.geometry)),
  ].flatMap((g) => g.coordinates.flat())
  const xs = coords.map((p) => p[0]),
    ys = coords.map((p) => p[1])
  const west = Math.min(...xs),
    north = Math.max(...ys)
  const scale = Math.min(
    336 / Math.max(1e-9, Math.max(...xs) - west),
    200 / Math.max(1e-9, north - Math.min(...ys)),
  )
  const x = (n: number) => 12 + (n - west) * scale
  const y = (n: number) => 12 + (north - n) * scale
  const path = (g: typeof area) =>
    g.coordinates
      .map((r) => 'M' + r.map((p) => x(p[0]) + ',' + y(p[1])).join('L') + 'Z')
      .join(' ')
  const title = (i: Issue) => {
    const service =
      i.applicationId &&
      snapshot.serviceSnapshot?.applications[i.applicationId]?.service
    const object = body.objects.find((o) => o.id === i.objectId)
    return [object?.name, service && tr(service.nameVi, service.nameEn)]
      .filter(Boolean)
      .join(' · ')
  }
  return (
    <section style={{ display: 'grid', gap: 12, minWidth: 0 }}>
      <Space wrap>
        <strong>
          {tr('Cần xem xét', 'Open issues')} · {report.open}
        </strong>
        <Tag>
          {report.groups} {tr('nhóm', 'groups')}
        </Tag>
        <Select
          aria-label={tr('Lọc cảnh báo', 'Filter issues')}
          style={{ width: 196 }}
          value={filter}
          onChange={setFilter}
          options={[
            { value: '', label: tr('Tất cả mức độ', 'All issues') },
            ...Object.entries(levels).map(([value, label]) => ({
              value,
              label,
            })),
          ]}
        />
      </Space>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,300px),1fr))',
          gap: 16,
        }}
      >
        <div>
          <Space wrap>
            <Checkbox
              checked={objects}
              onChange={(e) => showObjects(e.target.checked)}
            >
              {tr('Đối tượng', 'Objects')}
            </Checkbox>
            <Checkbox
              checked={points}
              onChange={(e) => showPoints(e.target.checked)}
            >
              {tr('Điểm quan tâm', 'Focus points')}
            </Checkbox>
          </Space>
          <svg
            role="group"
            aria-label={tr('Sơ đồ phạm vi', 'Scope map')}
            viewBox="0 0 360 224"
            style={{ width: '100%', background: '#f4f7fc', borderRadius: 12 }}
          >
            <path
              d={path(area)}
              stroke="#64748b"
              fill="none"
              strokeDasharray="4 3"
            />
            {items.map((o) => (
              <g key={o.id}>
                {objects && (
                  <path
                    role="button"
                    tabIndex={0}
                    aria-label={o.name}
                    aria-pressed={selected === o.id}
                    onClick={() => choose(o.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        choose(o.id)
                      }
                    }}
                    style={{ cursor: 'pointer' }}
                    fillRule="evenodd"
                    d={(o.geometry ? polygons(o.geometry) : [area])
                      .map(path)
                      .join(' ')}
                    stroke={selected === o.id ? '#b45309' : '#175cce'}
                    strokeWidth={selected === o.id ? 3 : 1.5}
                    fill={selected === o.id ? '#f59e0b' : '#175cce'}
                    fillOpacity={0.2}
                  >
                    <title>{o.name}</title>
                  </path>
                )}
                {points &&
                  body.serviceApplications
                    .filter((a) => a.objectId === o.id)
                    .flatMap((a) =>
                      a.focusPoints.map((p) => (
                        <circle
                          key={a.applicationId + p.id}
                          cx={x(p.longitude)}
                          cy={y(p.latitude)}
                          r={4}
                          fill="#c2410c"
                          stroke="white"
                          role="button"
                          aria-label={p.description || o.name}
                          tabIndex={0}
                          style={{ cursor: 'pointer' }}
                          onClick={() => choose(o.id, a.applicationId)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              choose(o.id, a.applicationId)
                            }
                          }}
                        >
                          <title>{p.description}</title>
                        </circle>
                      )),
                    )}
              </g>
            ))}
          </svg>
          <Space wrap>
            {items.map((o) => (
              <Button
                key={o.id}
                type={selected === o.id ? 'primary' : 'default'}
                style={{
                  maxWidth: '100%',
                  height: 'auto',
                  whiteSpace: 'normal',
                  overflowWrap: 'anywhere',
                }}
                onClick={() => choose(o.id)}
              >
                {o.name}
              </Button>
            ))}
          </Space>
        </div>
        <div
          style={{ maxHeight: 440, overflow: 'auto', overflowWrap: 'anywhere' }}
        >
          {!visible.length &&
            tr('Không có cảnh báo phù hợp', 'No matching issues')}
          {[...groups].map(([key, list]) => {
            const request = body.customServiceRequests.find(
              (q) => q.requestId === key,
            )
            return (
              <section
                key={key}
                style={{ paddingBlock: 8, borderBottom: '1px solid #e2e8f0' }}
              >
                {request && (
                  <strong>
                    {request.name} ·{' '}
                    {new Set(list.map((i) => i.applicationId)).size}{' '}
                    {tr('lượt', 'selections')}
                  </strong>
                )}
                {list.map((i, n) => (
                  <div key={n} style={{ marginBlock: 8 }}>
                    <Tag
                      color={
                        i.severity === 'ACTION_REQUIRED'
                          ? 'red'
                          : i.severity === 'REVIEW'
                            ? 'orange'
                            : 'blue'
                      }
                    >
                      {levels[i.severity]}
                    </Tag>
                    {i.status && <Tag>{levels[i.status]}</Tag>}
                    {i.objectId ? (
                      <Button
                        type="link"
                        style={{
                          height: 'auto',
                          whiteSpace: 'normal',
                          textAlign: 'start',
                          paddingInline: 0,
                        }}
                        onClick={() =>
                          choose(i.objectId!, i.applicationId ?? undefined)
                        }
                      >
                        {title(i)} · {labels[i.type][lang === 'vi' ? 0 : 1]}
                      </Button>
                    ) : (
                      labels[i.type][lang === 'vi' ? 0 : 1]
                    )}
                    {['OVERLAP', 'UNKNOWN_FIELD'].includes(i.type) && (
                      <div>{i.context}</div>
                    )}
                    {i.internalNote && (
                      <div>
                        {tr('Nội bộ', 'Internal')} · {i.internalNote}
                      </div>
                    )}
                    {i.suggestReuse && (
                      <div>
                        {tr(
                          'Có thể tham khảo kết luận trước',
                          'Previous conclusion may apply',
                        )}
                      </div>
                    )}
                    {i.previousRevision && (
                      <Button
                        size="small"
                        onClick={() => compare(i.previousRevision!)}
                      >
                        {tr('So với bản trước', 'Compare previous')}
                      </Button>
                    )}
                  </div>
                ))}
              </section>
            )
          })}
        </div>
      </div>
      <Drawer
        title={item?.name}
        open={open}
        onClose={() => setOpen(false)}
        width="min(540px,100vw)"
        destroyOnHidden
      >
        {item && renderItem(item, focus)}
      </Drawer>
    </section>
  )
}
