import { UnorderedListOutlined } from '@ant-design/icons'
import { Card } from '../../../components/common/ui'
import { EstimateCard } from './EstimateCard'
import {
  CameraOutlined,
  VideoCameraOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import { exampleFor } from '../objects/objectExamples'
import { TaskIllustration } from './TaskIllustration'
import { normalizeSearch } from '../objectServices/selection'
import { taskGuide } from './taskExamples'
import { useOrderConfirm } from '../useOrderConfirm'
import { cachedOrder, rememberOrder } from '../objects/orderSession'
import { useRef, useState, type ReactNode } from 'react'
import { Alert, Button, Checkbox, Drawer, Input, Tag } from 'antd'
import type { BodyV2, Tr } from '../objects/draft'
import { Preview } from '../objects/ReferencePhotos'
import { FocusEditor } from '../objectServices/FocusEditor'
import { PoiMap, type Poi } from './PoiPanel'
import type { Photo } from './PhotoPanel'
import { Totals, message } from './EvidenceEditor'
import type { Choice, Result, Source, Task } from './ChecklistPreview'
import './ChecklistBoard.css'

type Props = {
  bulkAction?: ReactNode
  draftId: string
  body: Pick<BodyV2, 'objects' | 'serviceApplications'> & {
    customServiceRequests?: BodyV2['customServiceRequests']
    pois?: Poi[]
    checklistPhotos?: Photo[]
    area?: BodyV2['area']
  }
  result: Result
  choices: Choice[]
  tr: Tr
  serviceName: (id: string) => string
  busy: boolean
  ready?: boolean
  labels: Record<Source['outcome'], string>
  update: (task: Task, s: Source, patch: Partial<Choice>) => void
  change: (choices: Choice[]) => void
  finishLabel?: string
  finish?: () => void
  evidence: (task: Task) => ReactNode
}
const key = (t: Task) =>
  [t.objectId, t.code, t.sources[0].applicationId].join('/')
const selected = (t: Task) => t.sources.some((s) => s.selected)
const addon = (s: Source) =>
  s.library === 'ADD_ON_ALLOWED' || s.library === 'REVIEW_REQUIRED'
const issues = (t: Task) => [
  ...(t.evidence?.issues ?? []),
  ...(t.evidence?.groups.flatMap((g) => g.issues) ?? []),
]
const error = (t: Task) => issues(t).some((i) => !i.endsWith('_WARNING'))

export function ChecklistBoard({
  bulkAction,
  draftId,
  body,
  result,
  choices,
  tr,
  serviceName,
  busy,
  ready,
  labels,
  update,
  change,
  finishLabel,
  finish,
  evidence,
}: Props) {
  const askOrder = useOrderConfirm()
  const [objectId, selectObject] = useState(
    () =>
      body.objects.find((o) => o.id === cachedOrder(draftId)?.board)?.id ??
      body.objects[0]?.id,
  )
  const heading = useRef<HTMLDivElement>(null)
  const [split, setSplit] = useState<string>()
  function choose(id: string) {
    search('')
    show('all')
    open('')
    heading.current?.scrollIntoView?.({ block: 'start' })

    rememberOrder(draftId, { board: id })
    selectObject(id)
  }
  const [query, search] = useState('')
  const [activeFilter, show] = useState('all')
  const [detail, open] = useState('')
  const [service, select] = useState('')
  const [reason, request] = useState('')
  const [note, write] = useState('')
  const [locations, toggleLocations] = useState(false)
  const item = body.objects.find((o) => o.id === objectId) ?? body.objects[0]
  if (!item) return null
  const { Icon: ObjectIcon } = exampleFor(item.typeCode, tr)
  const apps = body.serviceApplications.filter((a) => a.objectId === item.id)
  const appTitle = (a: BodyV2['serviceApplications'][number]) =>
    a.serviceId
      ? serviceName(a.serviceId)
      : body.customServiceRequests?.find(
          (r) => r.requestId === a.customRequestId,
        )?.name || tr('Yêu cầu riêng', 'Custom service')
  const tasks = result.tasks.filter((t) => t.objectId === item.id)
  const hasLibrary = tasks.some((t) => t.sources.some(addon))
  const filter =
    activeFilter === 'library' && !hasLibrary ? 'all' : activeFilter
  const current = tasks.find((t) => key(t) === detail)
  const currentGuide = current && taskGuide(current.code, item.typeCode, tr)
  const source = current?.sources.find((s) => s.applicationId === service)
  const isReview = (s: Source) =>
    s.outcome === 'CONSULT' ||
    !!s.exceptionReason ||
    (s.selected && s.library === 'REVIEW_REQUIRED')
  const needsReview = (task: Task) => task.sources.some(isReview)
  const title = (t: Task) => tr(t.titleVi, t.titleEn)
  const rows = tasks.filter((t) => {
    const matches = normalizeSearch(
      [
        title(t),
        t.code,
        ...t.sources.map((s) => serviceName(s.serviceId)),
      ].join(' '),
    ).includes(normalizeSearch(query.trim()))
    if (!matches) return false
    if (filter === 'library') return t.sources.some(addon)
    if (filter === 'selected') return selected(t)
    if (filter === 'review')
      return (
        needsReview(t) ||
        error(t) ||
        t.sources.some((s) => result.uncovered.includes(s.applicationId))
      )
    if (filter === 'required')
      return t.sources.some((s) => s.outcome === 'REQUIRED')
    return t.sources.some((s) => !addon(s) || s.selected)
  })
  function choice(t: Task, s: Source) {
    return choices.find(
      (c) => c.code === t.code && c.applicationId === s.applicationId,
    )
  }
  function checked(t: Task, s: Source) {
    const intent = choice(t, s)?.intent
    return intent === 'SELECTED' || (intent !== 'DESELECTED' && s.selected)
  }
  function inspect(t: Task, s = t.sources[0]) {
    setSplit(undefined)
    toggleLocations(false)
    open(key(t))
    select(s.applicationId)
    request(choice(t, s)?.exceptionReason ?? '')
    write(choice(t, s)?.notes ?? '')
  }
  async function reset(scope: 'order' | 'object' | 'task' | 'source') {
    const matches = (c: Choice) =>
      scope === 'order' ||
      (scope === 'object'
        ? apps.some((a) => a.applicationId === c.applicationId)
        : current?.code === c.code &&
          current.sources.some(
            (s) =>
              s.applicationId === c.applicationId &&
              (scope !== 'source' || service === s.applicationId),
          ))
    const next = choices.filter((c) => !matches(c))
    if (next.length === choices.length) return
    if (
      await askOrder(
        tr('Đặt lại', 'Reset'),
        tr(
          'Đặt lại các lựa chọn và tùy chỉnh trong phạm vi này?',
          'Reset choices and edits in this scope?',
        ),
      )
    ) {
      open('')
      change(next)
    }
  }
  function goToError() {
    const missing = body.serviceApplications.find((a) =>
      result.uncovered.includes(a.applicationId),
    )
    const task = result.tasks.find(error)
    const object = body.objects.find((o) =>
      result.objects?.[o.id]?.issues.some((i) => !i.endsWith('_WARNING')),
    )
    choose(missing?.objectId ?? task?.objectId ?? object?.id ?? item.id)
    search('')
    show(missing || task ? 'review' : 'selected')
    if (!missing && task) inspect(task)
  }
  const blocking =
    result.blocking ?? (result.uncovered.length ? ['UNCOVERED'] : [])
  const warnings = result.warnings ?? []
  const files = [
    ...new Set([
      ...(item.referenceIds ?? []),
      ...(body.checklistPhotos ?? [])
        .filter((p) =>
          p.links.some(
            (l) =>
              l.objectId === item.id &&
              current?.sources.some(
                (s) =>
                  (l.applicationId === s.applicationId &&
                    l.code === current.code) ||
                  (l.poiId &&
                    body.pois?.some(
                      (poi) =>
                        poi.id === l.poiId &&
                        poi.links.some(
                          (ref) =>
                            ref.applicationId === s.applicationId &&
                            (!ref.code || ref.code === current.code),
                        ),
                    )),
              ),
          ),
        )
        .map((p) => p.fileId),
      ...apps
        .filter((a) =>
          current?.sources.some((s) => s.applicationId === a.applicationId),
        )
        .flatMap((a) => a.referenceIds ?? []),
    ]),
  ]
  const app = apps.find((a) => a.applicationId === service)
  const advisory = apps
    .filter(
      (a) =>
        result.advice.includes(a.applicationId) &&
        !result.uncovered.includes(a.applicationId),
    )
    .map((a) => (a.serviceId ? serviceName(a.serviceId) : tr('Khác', 'Custom')))
  const undecided = result.tasks.filter((t) =>
    t.sources.some((s) => s.outcome === 'CONSULT'),
  ).length
  const next = body.objects[body.objects.indexOf(item) + 1]
  const hasEdits = choices.some((c) =>
    apps.some((a) => a.applicationId === c.applicationId),
  )
  const missingFor = (id: string) =>
    body.serviceApplications.some(
      (a) => a.objectId === id && result.uncovered.includes(a.applicationId),
    )
  const filters = [
    ['all', tr('Theo dịch vụ', 'By service')],
    ['required', tr('Bắt buộc', 'Required')],
    ['selected', tr('Đã chọn', 'Selected')],
    ...(hasLibrary ? [['library', tr('Thêm công việc', 'More tasks')]] : []),
    ['review', tr('Cần xử lý', 'Needs attention')],
  ]
  const showSummary = !!finishLabel && body.objects.length === 1
  return (
    <section className="od-work" data-summary={showSummary} aria-busy={busy}>
      <header className="ck-overview">
        <h2>
          {finishLabel
            ? tr('Checklist của ', 'Checklist for ') + item.name
            : tr('Toàn đơn', 'Whole order')}
        </h2>
        {!showSummary && (
          <Tag color="blue">
            {result.tasks.filter(selected).length} {tr('đã chọn', 'selected')}
          </Tag>
        )}
        {undecided > 0 && (
          <span>
            {undecided} {tr('chưa xác định', 'undetermined')}
          </span>
        )}
        {result.advice.length > 0 && (
          <span>
            {result.advice.length}{' '}
            {tr('dịch vụ cần tư vấn', 'services needing advice')}
          </span>
        )}
        {!showSummary && result.order && (
          <Totals
            label={tr('Bàn giao', 'Deliverables')}
            summary={result.order}
            tr={tr}
          />
        )}
        {bulkAction}
      </header>
      {!!blocking.length && (
        <Alert
          type="error"
          showIcon
          message={blocking.map((i) => message(i, tr)).join(' · ')}
          action={
            <Button onClick={goToError}>
              {tr('Đến lỗi đầu tiên', 'First issue')}
            </Button>
          }
        />
      )}
      {!!warnings.length && (
        <Alert
          type="warning"
          message={warnings.map((i) => message(i, tr)).join(' · ')}
        />
      )}
      <div
        ref={heading}
        className="od-work-grid"
        data-single={body.objects.length === 1}
      >
        {body.objects.length > 1 && (
          <aside>
            <h4>
              {tr('Đối tượng giám sát', 'Objects')} · {body.objects.length}
            </h4>
            {body.objects.map((o) => {
              const list = result.tasks.filter((t) => t.objectId === o.id)
              return (
                <button
                  type="button"
                  key={o.id}
                  aria-pressed={o.id === item.id}
                  onClick={() => choose(o.id)}
                >
                  <strong>{o.name}</strong>
                  <small>
                    {list.filter(selected).length}{' '}
                    {tr('công việc đã chọn', 'tasks selected')}
                    {(missingFor(o.id) || list.some(error)) && (
                      <b className="ck-warn">
                        {' '}
                        · {tr('Cần xử lý', 'Needs attention')}
                      </b>
                    )}
                  </small>
                </button>
              )
            })}
          </aside>
        )}
        <div className="od-work-list">
          <select
            aria-label={tr('Chọn đối tượng', 'Select object')}
            value={item.id}
            onChange={(e) => choose(e.target.value)}
          >
            {body.objects.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          <header className="ck-object">
            <ObjectIcon aria-hidden="true" />
            <h3>{item.name}</h3>
            {result.objects?.[item.id] && body.objects.length > 1 && (
              <Totals
                summary={result.objects[item.id]}
                label={tr('Đã chọn', 'Selected')}
                tr={tr}
              />
            )}
            {hasEdits && (
              <Button
                type="link"
                disabled={busy}
                onClick={() => reset('object')}
              >
                {tr('Đặt lại lựa chọn', 'Reset choices')}
              </Button>
            )}
          </header>
          <div className="ck-services">
            {apps.map((a) => (
              <span key={a.applicationId}>
                {tr('Dịch vụ', 'Service')} · {appTitle(a)}
              </span>
            ))}
          </div>
          {apps
            .filter((a) => result.uncovered.includes(a.applicationId))
            .map((a) => (
              <Alert
                key={a.applicationId}
                type="error"
                message={
                  (a.serviceId
                    ? serviceName(a.serviceId)
                    : tr('Khác', 'Custom')) +
                  ' · ' +
                  tr('Chọn ít nhất một công việc', 'Select at least one task')
                }
              />
            ))}
          {advisory.length > 0 && (
            <div className="ck-advice">
              <strong>{tr('Chờ tư vấn', 'Awaiting advice')}</strong> ·{' '}
              {advisory.join(' · ')}
            </div>
          )}
          <Input
            prefix={<SearchOutlined />}
            allowClear
            aria-label={tr('Tìm công việc', 'Search tasks')}
            placeholder={tr(
              'Tìm theo công việc, mã hoặc dịch vụ',
              'Search tasks, codes or services',
            )}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <nav aria-label={tr('Lọc công việc', 'Filter tasks')}>
            {filters.map(([value, name]) => (
              <Button
                key={value}
                aria-pressed={filter === value}
                type={filter === value ? 'primary' : 'default'}
                onClick={() => show(value)}
              >
                {name}
              </Button>
            ))}
          </nav>
          {filter === 'library' && (
            <small>
              {tr(
                'Chọn thêm công việc ngoài danh sách mặc định của dịch vụ.',
                'Add tasks beyond the default service list.',
              )}
            </small>
          )}
          {!rows.length && (
            <p>{tr('Không có công việc phù hợp.', 'No matching tasks.')}</p>
          )}
          {rows.map((t) => {
            const guide = taskGuide(t.code, item.typeCode, tr)
            const Media =
              t.media === 'VIDEO' ? VideoCameraOutlined : CameraOutlined
            return (
              <article
                key={key(t)}
                data-selected={t.sources.some((s) => checked(t, s))}
              >
                <header className="ck-task">
                  {guide && (
                    <TaskIllustration
                      code={t.code}
                      service={guide.service}
                      tr={tr}
                    />
                  )}
                  <div className="ck-caption">
                    {body.objects.length > 1 && (
                      <small className="ck-owner">{item.name}</small>
                    )}
                    <strong>{title(t)}</strong>
                    <div className="ck-kind">
                      <Media aria-hidden="true" />
                      {t.media === 'VIDEO'
                        ? tr('Video', 'Video')
                        : tr('Ảnh', 'Photo')}
                      {t.sources.length > 1 && (
                        <Tag color="blue">
                          {tr('Dùng chung cho', 'Shared across')}{' '}
                          {t.sources.length} {tr('dịch vụ', 'services')}
                        </Tag>
                      )}
                      {t.similar && (
                        <Tag>
                          {tr('Tương tự · giữ riêng', 'Similar · separate')}
                        </Tag>
                      )}
                    </div>
                    {guide && (
                      <p className="ck-example">
                        <b>{tr('Ví dụ', 'Example')}</b> · {guide.example}
                      </p>
                    )}
                  </div>
                  <Button
                    aria-label={tr('Chi tiết', 'Details') + ' · ' + title(t)}
                    onClick={() => inspect(t)}
                  >
                    {tr('Chi tiết', 'Details')}
                  </Button>
                </header>
                {t.sources
                  .filter((s) =>
                    filter === 'library'
                      ? addon(s)
                      : !addon(s) || s.selected || filter === 'review',
                  )
                  .map((s) => (
                    <div key={s.applicationId} className="od-work-source">
                      <Checkbox
                        aria-label={
                          title(t) +
                          ' · ' +
                          serviceName(s.serviceId) +
                          ' · ' +
                          labels[s.outcome] +
                          (s.library === 'REVIEW_REQUIRED'
                            ? tr(' · Cần duyệt', ' · Review required')
                            : '')
                        }
                        checked={checked(t, s)}
                        disabled={
                          busy ||
                          s.outcome === 'REQUIRED' ||
                          s.outcome === 'CONSULT'
                        }
                        onChange={(e) =>
                          update(t, s, {
                            intent: e.target.checked
                              ? 'SELECTED'
                              : 'DESELECTED',
                          })
                        }
                      >
                        {apps.length > 1 && <>{serviceName(s.serviceId)} · </>}
                        {labels[s.outcome]}
                        {s.conditional &&
                          tr(' theo điều kiện', ' by condition')}
                        {s.library === 'REVIEW_REQUIRED' &&
                          tr(' · Cần duyệt', ' · Review required')}
                      </Checkbox>
                      {s.exceptionReason && (
                        <Tag color="orange">
                          {tr('Đã yêu cầu ngoại lệ', 'Exception requested')}
                        </Tag>
                      )}
                      {s.allowException && (
                        <Button type="link" onClick={() => inspect(t, s)}>
                          {tr('Ngoại lệ', 'Exception')}
                        </Button>
                      )}
                    </div>
                  ))}
                {t.evidence && selected(t) && (
                  <Totals
                    summary={t.evidence}
                    tr={tr}
                    label={tr('Bàn giao', 'Deliverables')}
                  />
                )}
                {t.evidence?.groups.flatMap((g) =>
                  g.issues.map((i) => (
                    <div role="alert" key={g.key + i}>
                      {message(i, tr)}
                    </div>
                  )),
                )}
              </article>
            )
          })}
        </div>
        {showSummary && (
          <div className="od-side">
            <Card
              icon={<UnorderedListOutlined />}
              title={tr('Tóm tắt lựa chọn', 'Selection summary')}
            >
              <strong className="od-count">
                {result.tasks.filter(selected).length}
              </strong>{' '}
              {tr('công việc đã chọn', 'tasks selected')}
              {result.order && (
                <Totals
                  label={tr('Bàn giao', 'Deliverables')}
                  summary={result.order}
                  tr={tr}
                />
              )}
            </Card>
            <EstimateCard tr={tr} checklist />
          </div>
        )}
      </div>
      <footer>
        {!finishLabel && !!choices.length && (
          <Button type="text" disabled={busy} onClick={() => reset('order')}>
            {tr('Đặt lại checklist toàn đơn', 'Reset all checklists')}
          </Button>
        )}
        {next && (
          <Button onClick={() => choose(next.id)}>
            {tr('Tiếp theo', 'Next')} · {next.name} →
          </Button>
        )}
        {ready ? (
          <Tag color="green">
            {tr('Đã xác nhận checklist', 'Checklist confirmed')}
          </Tag>
        ) : (
          <Button
            type="primary"
            disabled={busy || !finish || !!blocking.length}
            onClick={async () => {
              if (
                !warnings.length ||
                (await askOrder(
                  tr('Tiếp tục', 'Continue'),
                  tr(
                    'Xác nhận các cảnh báo và tiếp tục?',
                    'Acknowledge warnings and continue?',
                  ),
                ))
              )
                finish?.()
            }}
          >
            {finishLabel ?? tr('Xác nhận checklist', 'Confirm checklist')}
          </Button>
        )}
      </footer>
      <Drawer
        open={!!current}
        title={
          current && (
            <>
              <small className="ck-owner">
                {item.name} ·{' '}
                {apps
                  .filter((a) =>
                    current.sources.some(
                      (s) => s.applicationId === a.applicationId,
                    ),
                  )
                  .map(appTitle)
                  .join(', ')}
              </small>
              {title(current)}
            </>
          )
        }
        width="min(600px, 100vw)"
        onClose={() => open('')}
        footer={
          <Button type="primary" block onClick={() => open('')}>
            {tr('Quay lại checklist', 'Back to checklist')}
          </Button>
        }
      >
        {current && source && (
          <div className="od-work-detail">
            {currentGuide && (
              <div className="osp-example">
                <b>{tr('Ví dụ', 'Example')}</b> · {currentGuide.example}
              </div>
            )}
            {current.sources.length === 1 ? (
              <strong>{serviceName(source.serviceId)}</strong>
            ) : (
              <nav>
                {current.sources.map((s) => (
                  <Button
                    key={s.applicationId}
                    type={s.applicationId === service ? 'primary' : 'default'}
                    onClick={() => inspect(current, s)}
                  >
                    {serviceName(s.serviceId)}
                  </Button>
                ))}
              </nav>
            )}
            <Checkbox
              disabled={
                busy ||
                source.outcome === 'REQUIRED' ||
                source.outcome === 'CONSULT'
              }
              checked={checked(current, source)}
              onChange={(e) =>
                update(current, source, {
                  intent: e.target.checked ? 'SELECTED' : 'DESELECTED',
                })
              }
            >
              {tr('Chọn công việc này', 'Select this task')} ·{' '}
              {labels[source.outcome]}
            </Checkbox>
            {source.allowException && (
              <section>
                <p>
                  {tr(
                    'Công việc vẫn được chọn trong khi quản lý xem xét lý do của bạn.',
                    'The required task stays selected pending manager review.',
                  )}
                </p>
                <Input.TextArea
                  disabled={busy}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => request(e.target.value)}
                  placeholder={tr('Lý do xin ngoại lệ', 'Reason for exception')}
                />
                <Button
                  disabled={busy || !reason.trim()}
                  onClick={() =>
                    update(current, source, { exceptionReason: reason.trim() })
                  }
                >
                  {tr('Yêu cầu ngoại lệ', 'Request exception')}
                </Button>
                {source.exceptionReason && (
                  <Button
                    disabled={busy}
                    onClick={() => {
                      request('')
                      update(current, source, { exceptionReason: null })
                    }}
                  >
                    {tr('Rút yêu cầu', 'Withdraw')}
                  </Button>
                )}
              </section>
            )}
            <label>
              {tr('Ghi chú theo dịch vụ', 'Service notes')}
              <Input.TextArea
                disabled={busy}
                value={note}
                maxLength={1000}
                onChange={(e) => {
                  write(e.target.value)
                  update(current, source, { notes: e.target.value || null })
                }}
              />
            </label>
            {evidence(current)}
            <details
              open={locations}
              onToggle={(e) => toggleLocations(e.currentTarget.open)}
            >
              <summary>
                {tr('Vị trí và ảnh tham khảo', 'Location and references')} (
                {files.length})
              </summary>
              <p>{app?.focusArea || item.description || item.name}</p>
              {locations && body.pois && body.area && (
                <PoiMap
                  zone={body.area.coverageArea}
                  object={item.geometry ?? body.area.coverageArea}
                  rows={body.pois.filter((p) =>
                    p.links.some(
                      (l) =>
                        l.applicationId === service &&
                        (!l.code || l.code === current.code),
                    ),
                  )}
                  tr={tr}
                />
              )}
              {locations && !body.pois && item.geometry && (
                <FocusEditor
                  geometry={item.geometry}
                  points={app?.focusPoints ?? []}
                  tr={tr}
                  disabled
                  change={() => {}}
                />
              )}
              {locations &&
                files.map((id, i) => (
                  <Preview
                    key={id}
                    path={'/api/order-drafts/' + draftId + '/references/' + id}
                    label={tr('Ảnh ', 'Photo ') + (i + 1)}
                    tr={tr}
                  />
                ))}
            </details>
            <nav>
              {source.splitReason ? (
                <Button
                  disabled={busy}
                  onClick={() => update(current, source, { splitReason: null })}
                >
                  {tr('Bỏ tách', 'Undo split')}
                </Button>
              ) : (
                current.sources.length > 1 && (
                  <Button disabled={busy} onClick={() => setSplit('')}>
                    {tr('Tách riêng cho dịch vụ này', 'Split for this service')}
                  </Button>
                )
              )}
              {current.sources.length > 1 && choice(current, source) && (
                <Button disabled={busy} onClick={() => reset('source')}>
                  {tr('Đặt lại cho dịch vụ này', 'Reset source')}
                </Button>
              )}
              {current.sources.some((s) => choice(current, s)) && (
                <Button disabled={busy} onClick={() => reset('task')}>
                  {tr('Đặt lại công việc', 'Reset task')}
                </Button>
              )}
            </nav>
            {split !== undefined && current.sources.length > 1 && (
              <section className="ck-split">
                <label>
                  {tr('Lý do tách', 'Reason for split')}
                  <Input.TextArea
                    value={split}
                    maxLength={500}
                    placeholder={tr(
                      'Ví dụ: Cần chụp riêng vào buổi chiều',
                      'Example: Separate afternoon photos',
                    )}
                    onChange={(e) => setSplit(e.target.value)}
                  />
                </label>
                <Button onClick={() => setSplit(undefined)}>
                  {tr('Hủy', 'Cancel')}
                </Button>
                <Button
                  type="primary"
                  disabled={busy || !split.trim()}
                  onClick={() => {
                    update(current, source, { splitReason: split.trim() })
                    setSplit(undefined)
                  }}
                >
                  {tr('Xác nhận tách', 'Confirm split')}
                </Button>
              </section>
            )}
          </div>
        )}
      </Drawer>
    </section>
  )
}
