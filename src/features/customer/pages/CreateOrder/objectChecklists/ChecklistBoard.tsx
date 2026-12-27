import { UnorderedListOutlined } from '@ant-design/icons'
import { Card } from '../../../components/common/ui'
import { EstimateCard } from './EstimateCard'
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CameraOutlined,
  EditOutlined,
  PlusOutlined,
  RollbackOutlined,
  VideoCameraOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import type { Original, Snapshot } from './RequestPanel'
import { exampleFor } from '../objects/objectExamples'
import { TaskIllustration } from './TaskIllustration'
import { normalizeSearch } from '../objectServices/selection'
import { taskGuide } from './taskExamples'
import { useOrderConfirm } from '../useOrderConfirm'
import { cachedOrder, rememberOrder } from '../objects/orderSession'
import { useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  Alert,
  Button,
  Checkbox,
  Drawer,
  Input,
  InputNumber,
  Tag,
} from 'antd'
import type { BodyV2, Tr } from '../objects/draft'
import { Preview } from '../objects/ReferencePhotos'
import { FocusEditor } from '../objectServices/FocusEditor'
import { PoiMap, type Poi } from './PoiPanel'
import type { Photo } from './PhotoPanel'
import { Totals, message } from './EvidenceEditor'
import type { Choice, Result, Source, Task } from './ChecklistPreview'
import './ChecklistBoard.css'

type Props = {
  back?: () => void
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
  requests?: Snapshot[]
  checklistOrder?: Record<string, string[]>
  saveRequests?: (
    requests: Original[],
    nextChoices?: Choice[],
    checklistOrder?: Record<string, string[]>,
  ) => void
  finishLabel?: string
  finish?: () => void
  evidence: (task: Task) => ReactNode
  headerMetaContainer?: HTMLElement | null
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
  back,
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
  requests,
  checklistOrder,
  saveRequests,
  finishLabel,
  finish,
  evidence,
  headerMetaContainer,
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
  const [customDraft, setCustomDraft] = useState<Original>()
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
  const allRequests = (requests ?? []).map((r) => r.original)
  const objectWork = allRequests.filter(
    (r) => r.kind === 'WORK' && r.targets.some((t) => t.objectId === item.id),
  )
  const overrideFor = (code: string) =>
    objectWork.find((r) => r.sourceCode === code)
  const customOnlyWork = objectWork.filter(
    (r) => !r.sourceCode || !tasks.some((t) => t.code === r.sourceCode),
  )
  const hasLibrary = tasks.some((t) => t.sources.some(addon))
  const filter =
    activeFilter === 'library' && !hasLibrary
      ? 'all'
      : saveRequests && (activeFilter === 'required' || activeFilter === 'review')
        ? 'all'
        : activeFilter
  const matchedCustomWork = customOnlyWork.filter((r) => {
    if (filter === 'library' || filter === 'required' || filter === 'review')
      return false
    return normalizeSearch(
      [r.name, r.description, r.expectedResult, r.angles, r.location].join(' '),
    ).includes(normalizeSearch(query.trim()))
  })
  const adviceList = allRequests.filter((r) => r.kind === 'ADVICE')
  function workTotals(list: Original[]) {
    return list.reduce(
      (acc, r) => ({
        images: acc.images + (r.images ?? 0),
        videos: acc.videos + (r.videos ?? 0),
        seconds:
          acc.seconds + (r.videos ? r.videos * (r.seconds ?? 0) : (r.seconds ?? 0)),
      }),
      { images: 0, videos: 0, seconds: 0 },
    )
  }
  function choice(t: Task, s: Source) {
    return choices.find(
      (c) => c.code === t.code && c.applicationId === s.applicationId,
    )
  }
  function checked(t: Task, s: Source) {
    const intent = choice(t, s)?.intent
    return intent === 'SELECTED' || (intent !== 'DESELECTED' && s.selected)
  }
  const isTaskChecked = (t: Task) => t.sources.some((s) => checked(t, s))
  function taskEvidenceEstimate(t: Task) {
    const tot = t.evidence?.totals
    if (tot && (tot.images > 0 || tot.videos > 0 || tot.seconds > 0)) return tot
    return {
      images: t.media === 'IMAGE' ? 2 : 0,
      videos: t.media === 'VIDEO' ? 1 : 0,
      seconds: t.media === 'VIDEO' ? 15 : 0,
    }
  }
  function addSummary(
    base: Result['order'],
    list: Original[],
    scopeTasks: Task[],
  ) {
    if (!base && !list.length) return base
    const extra = workTotals(list)
    const totals = { ...(base?.totals ?? { images: 0, videos: 0, seconds: 0 }) }
    for (const t of scopeTasks) {
      const serverSelected = selected(t)
      const localSelected = isTaskChecked(t)
      if (serverSelected === localSelected) continue
      const delta = taskEvidenceEstimate(t)
      const sign = localSelected ? 1 : -1
      totals.images = Math.max(0, totals.images + sign * delta.images)
      totals.videos = Math.max(0, totals.videos + sign * delta.videos)
      totals.seconds = Math.max(0, totals.seconds + sign * delta.seconds)
    }
    return {
      issues: base?.issues ?? [],
      totals: {
        images: totals.images + extra.images,
        videos: totals.videos + extra.videos,
        seconds: totals.seconds + extra.seconds,
      },
    }
  }
  const objectSummary = addSummary(result.objects?.[item.id], objectWork, tasks)
  const orderSummary = addSummary(
    result.order,
    allRequests.filter((r) => r.kind === 'WORK'),
    result.tasks,
  )
  const workTargetMatchesApp = (r: Original, applicationId: string) =>
    r.targets.some(
      (t) =>
        (t.level === 'SERVICE' && t.applicationId === applicationId) ||
        (t.level === 'OBJECT' &&
          t.objectId === item.id &&
          apps.some((a) => a.applicationId === applicationId)),
    )
  const defaultTarget = (): Original['targets'] =>
    apps[0]
      ? [
        {
          level: 'SERVICE',
          objectId: item.id,
          applicationId: apps[0].applicationId,
        },
      ]
      : [{ level: 'OBJECT', objectId: item.id }]
  function openNewChecklist() {
    setCustomDraft({
      requestId: crypto.randomUUID(),
      kind: 'WORK',
      name: '',
      description: '',
      expectedResult: '',
      angles: '',
      location: '',
      priority: 'NORMAL',
      images: 2,
      videos: undefined,
      seconds: undefined,
      adviceFields: [],
      targets: defaultTarget(),
    })
  }
  function toggleSuggestionActive(t: Task, active: boolean) {
    if (!saveRequests) return
    const existingOverride = overrideFor(t.code)
    const nextRequests = existingOverride
      ? allRequests.filter((r) => r.requestId !== existingOverride.requestId)
      : allRequests
    const sourceIds = new Set(t.sources.map((s) => s.applicationId))
    const rest = choices.filter(
      (c) => !(c.code === t.code && sourceIds.has(c.applicationId)),
    )
    const nextChoices = [
      ...rest,
      ...t.sources.map((s) => ({
        applicationId: s.applicationId,
        code: t.code,
        intent: active ? ('SELECTED' as const) : ('DESELECTED' as const),
      })),
    ]
    saveRequests(nextRequests, nextChoices)
  }
  function prefillForTask(t: Task): Original {
    const g = taskGuide(t.code, item.typeCode, tr)
    const expected =
      tr(t.acceptanceVi ?? '', t.acceptanceEn ?? '').trim() ||
      tr(
        'Hình ảnh rõ nét, đúng đối tượng và vị trí yêu cầu.',
        'Clear imagery covering target object and location.',
      )
    const rawDesc = tr(t.descriptionVi ?? '', t.descriptionEn ?? '').trim()
    const baseDesc =
      (rawDesc && rawDesc !== expected ? rawDesc : '') ||
      g?.example?.trim() ||
      tr(
        'Ghi nhận rõ toàn bộ đối tượng theo khu vực chỉ định.',
        'Capture the target object clearly across the designated zone.',
      )
    const mainGroup = t.evidence?.groups?.[0]
    const imgs = t.evidence?.totals.images ?? (t.media === 'IMAGE' ? 2 : 0)
    const vids = t.evidence?.totals.videos ?? (t.media === 'VIDEO' ? 1 : 0)
    const secs =
      mainGroup?.seconds?.standard ??
      (vids > 0 && t.evidence?.totals.seconds
        ? Math.round(t.evidence.totals.seconds / vids)
        : undefined)
    const angleText = [
      ...new Set(
        (t.evidence?.groups ?? []).flatMap((gr) => gr.angles).filter(Boolean),
      ),
    ].join(', ')
    const desc =
      angleText && !baseDesc.toLowerCase().includes(angleText.toLowerCase())
        ? `${baseDesc} · ${tr('Góc chụp:', 'Angles:')} ${angleText}`
        : baseDesc
    const primarySource = t.sources.find((s) => s.selected) ?? t.sources[0]
    const focusApp = apps.find(
      (a) => a.applicationId === primarySource?.applicationId,
    )
    return {
      requestId: crypto.randomUUID(),
      kind: 'WORK',
      sourceCode: t.code,
      name: title(t),
      description: desc,
      expectedResult: expected,
      angles: undefined,
      location: focusApp?.focusArea ?? '',
      priority: 'NORMAL',
      images: imgs > 0 ? imgs : undefined,
      videos: vids > 0 ? vids : undefined,
      seconds: secs && secs > 0 ? secs : undefined,
      adviceFields: [],
      targets: [
        {
          level: 'SERVICE',
          objectId: item.id,
          applicationId: primarySource.applicationId,
        },
      ],
    }
  }
  function sameWorkContent(a: Original, b: Original) {
    const norm = (x: Original) => ({
      name: x.name.trim(),
      description: x.description.trim(),
      expectedResult: x.expectedResult?.trim() || undefined,
      angles: x.angles?.trim() || undefined,
      location: x.location?.trim() || undefined,
      images: x.images ?? undefined,
      videos: x.videos ?? undefined,
      seconds: x.seconds ?? undefined,
    })
    return JSON.stringify(norm(a)) === JSON.stringify(norm(b))
  }
  function openCustomizeTask(t: Task) {
    const existing = overrideFor(t.code)
    setCustomDraft(existing ? { ...existing } : prefillForTask(t))
  }
  function saveCustomChecklist() {
    if (!customDraft || !saveRequests) return
    const cleaned: Original = {
      ...customDraft,
      name: customDraft.name.trim(),
      description: customDraft.description.trim(),
      expectedResult: customDraft.expectedResult?.trim() || undefined,
      angles: customDraft.angles?.trim() || undefined,
      location: customDraft.location?.trim() || undefined,
    }
    const targetTask =
      cleaned.kind === 'WORK' && cleaned.sourceCode
        ? tasks.find((t) => t.code === cleaned.sourceCode)
        : undefined
    const existingOverride = targetTask ? overrideFor(targetTask.code) : undefined
    if (targetTask && sameWorkContent(cleaned, prefillForTask(targetTask))) {
      if (existingOverride) restoreSuggestion(existingOverride)
      setCustomDraft(undefined)
      return
    }
    const exists = allRequests.some((r) => r.requestId === cleaned.requestId)
    const nextRequests = exists
      ? allRequests.map((r) => (r.requestId === cleaned.requestId ? cleaned : r))
      : [...allRequests, cleaned]
    let nextChoices = choices
    if (targetTask) {
      const sourceIds = new Set(targetTask.sources.map((s) => s.applicationId))
      const filtered = choices.filter(
        (c) => !(c.code === targetTask.code && sourceIds.has(c.applicationId)),
      )
      nextChoices = [
        ...filtered,
        ...targetTask.sources.map((s) => ({
          applicationId: s.applicationId,
          code: targetTask.code,
          intent: 'DESELECTED' as const,
        })),
      ]
    }
    saveRequests(nextRequests, nextChoices)
    setCustomDraft(undefined)
  }
  function restoreSuggestion(req: Original) {
    if (!saveRequests) return
    const nextRequests = allRequests.filter((r) => r.requestId !== req.requestId)
    const targetTask = req.sourceCode
      ? tasks.find((t) => t.code === req.sourceCode)
      : undefined
    const sourceIds = new Set(targetTask?.sources.map((s) => s.applicationId) ?? [])
    const nextChoices = targetTask
      ? choices.filter(
        (c) => !(c.code === targetTask.code && sourceIds.has(c.applicationId)),
      )
      : choices
    saveRequests(nextRequests, nextChoices)
  }
  async function deleteCustomChecklist(req: Original) {
    if (!saveRequests) return
    if (
      await askOrder(
        tr('Xóa hạng mục', 'Remove item'),
        tr(
          'Xóa hạng mục này khỏi đối tượng?',
          'Remove this item from this object?',
        ),
        true,
      )
    ) {
      saveRequests(allRequests.filter((r) => r.requestId !== req.requestId))
    }
  }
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
    if (filter === 'selected') return isTaskChecked(t) || !!overrideFor(t.code)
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
    const nextChoices = choices.filter((c) => !matches(c))
    const hasWorkEdits =
      scope === 'object' && !!saveRequests && objectWork.length > 0
    const hasOrderEdits =
      scope === 'object' &&
      !!saveRequests &&
      (checklistOrder?.[item.id]?.length ?? 0) > 0
    if (nextChoices.length === choices.length && !hasWorkEdits && !hasOrderEdits)
      return
    if (
      await askOrder(
        scope === 'object'
          ? tr('Đặt lại hạng mục đối tượng', 'Reset object items')
          : tr('Đặt lại', 'Reset'),
        scope === 'object' && saveRequests
          ? tr(
              'Khôi phục toàn bộ hạng mục của đối tượng này về gợi ý mặc định? Các tùy chỉnh và hạng mục thêm mới trên đối tượng này sẽ được đặt lại.',
              'Restore all items for this object to suggested defaults? Custom edits and added items on this object will be cleared.',
            )
          : tr(
              'Đặt lại các lựa chọn trong phạm vi này về gợi ý mặc định?',
              'Reset selections in this scope to suggested defaults?',
            ),
      )
    ) {
      open('')
      if (scope === 'object' && saveRequests) {
        const nextRequests = allRequests.flatMap((req) => {
          if (req.kind !== 'WORK' || !req.targets.some((t) => t.objectId === item.id))
            return [req]
          const remaining = req.targets.filter((t) => t.objectId !== item.id)
          return remaining.length ? [{ ...req, targets: remaining }] : []
        })
        const nextOrder = checklistOrder ? { ...checklistOrder } : undefined
        if (nextOrder) delete nextOrder[item.id]
        saveRequests(
          nextRequests,
          nextChoices,
          nextOrder && Object.keys(nextOrder).length ? nextOrder : undefined,
        )
        return
      }
      change(nextChoices)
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
  const hasEdits =
    choices.some((c) => apps.some((a) => a.applicationId === c.applicationId)) ||
    (!!saveRequests &&
      (objectWork.length > 0 || (checklistOrder?.[item.id]?.length ?? 0) > 0))
  const missingFor = (id: string) =>
    body.serviceApplications.some(
      (a) => a.objectId === id && result.uncovered.includes(a.applicationId),
    )
  const filters = saveRequests
    ? [
      ['all', tr('Tất cả', 'All')],
      ['selected', tr('Đã chọn', 'Selected')],
      ...(hasLibrary ? [['library', tr('Thêm gợi ý', 'More suggestions')]] : []),
    ]
    : [
      ['all', tr('Theo dịch vụ', 'By service')],
      ['required', tr('Bắt buộc', 'Required')],
      ['selected', tr('Đã chọn', 'Selected')],
      ...(hasLibrary ? [['library', tr('Thêm công việc', 'More tasks')]] : []),
      ['review', tr('Cần xử lý', 'Needs attention')],
    ]
  const showSummary = !!finishLabel && body.objects.length === 1
  const overviewContent = (
    <>
      {!showSummary && (
        <Tag color="blue">
          {result.tasks.filter(isTaskChecked).length +
            allRequests.filter((r) => r.kind === 'WORK').length}{' '}
          {tr('đã chọn', 'selected')}
        </Tag>
      )}
      {!saveRequests && undecided > 0 && (
        <span>
          {undecided} {tr('chưa xác định', 'undetermined')}
        </span>
      )}
      {!saveRequests && result.advice.length > 0 && (
        <span>
          {result.advice.length}{' '}
          {tr('dịch vụ cần tư vấn', 'services needing advice')}
        </span>
      )}
      {!showSummary && orderSummary && (
        <Totals
          label={tr('Tổng', 'Total')}
          summary={orderSummary}
          tr={tr}
        />
      )}
      {!saveRequests && bulkAction}
    </>
  )
  return (
    <section className="od-work" data-summary={showSummary} aria-busy={busy}>
      {headerMetaContainer && !finishLabel ? (
        createPortal(overviewContent, headerMetaContainer)
      ) : (
        <header className="ck-overview">
          {(!saveRequests || finishLabel) && (
            <h2>
              {finishLabel
                ? tr('Hạng mục của ', 'Items for ') + item.name
                : tr('Toàn đơn', 'Whole order')}
            </h2>
          )}
          {overviewContent}
        </header>
      )}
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
              const objectRequests = allRequests.filter(
                (r) =>
                  r.kind === 'WORK' && r.targets.some((t) => t.objectId === o.id),
              )
              const overriddenCodes = new Set(
                objectRequests.map((r) => r.sourceCode).filter(Boolean),
              )
              const activeCount =
                list.filter(
                  (t) => isTaskChecked(t) || overriddenCodes.has(t.code),
                ).length +
                objectRequests.filter(
                  (r) =>
                    !r.sourceCode || !list.some((t) => t.code === r.sourceCode),
                ).length
              return (
                <button
                  type="button"
                  key={o.id}
                  aria-pressed={o.id === item.id}
                  onClick={() => choose(o.id)}
                >
                  <strong>{o.name}</strong>
                  <small>
                    {activeCount}{' '}
                    {tr('hạng mục', 'items')}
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
            {objectSummary && body.objects.length > 1 && (
              <Totals
                summary={objectSummary}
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
            {saveRequests && (
              <Button
                type="primary"
                className="ck-add-main"
                icon={<PlusOutlined />}
                disabled={busy}
                onClick={openNewChecklist}
              >
                {tr('Thêm hạng mục mới', 'Add item')}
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
            .filter(
              (a) =>
                result.uncovered.includes(a.applicationId) &&
                !objectWork.some((r) => workTargetMatchesApp(r, a.applicationId)),
            )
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
          {!rows.length && !matchedCustomWork.length && (
            <p>{tr('Không có hạng mục phù hợp.', 'No matching items.')}</p>
          )}
          {saveRequests ? (
            (() => {
              const savedOrder = checklistOrder?.[item.id] ?? []
              const rankKey = (orderKey: string) => {
                const idx = savedOrder.indexOf(orderKey)
                return idx === -1 ? Number.MAX_SAFE_INTEGER : idx
              }
              const sortBySavedOrder = <T extends { orderKey: string }>(
                entries: T[],
              ) =>
                entries
                  .map((entry, originalIdx) => ({ entry, originalIdx }))
                  .sort((a, b) => {
                    const diff =
                      rankKey(a.entry.orderKey) - rankKey(b.entry.orderKey)
                    return diff !== 0 ? diff : a.originalIdx - b.originalIdx
                  })
                  .map((x) => x.entry)

              const allSortedKeys = sortBySavedOrder([
                ...tasks.map((t) => ({ orderKey: t.code })),
                ...customOnlyWork.map((r) => ({ orderKey: r.requestId })),
              ]).map((x) => x.orderKey)

              type UnifiedCard =
                | { orderKey: string; kind: 'CUSTOM'; req: Original }
                | {
                  orderKey: string
                  kind: 'TASK'
                  task: Task
                  override?: Original
                }

              const unifiedCards = sortBySavedOrder<UnifiedCard>([
                ...rows.map((task) => ({
                  orderKey: task.code,
                  kind: 'TASK' as const,
                  task,
                  override: overrideFor(task.code),
                })),
                ...matchedCustomWork.map((req) => ({
                  orderKey: req.requestId,
                  kind: 'CUSTOM' as const,
                  req,
                })),
              ])

              function moveUnifiedItem(visibleIdx: number, dir: -1 | 1) {
                if (!saveRequests) return
                const currentCard = unifiedCards[visibleIdx]
                const neighborCard = unifiedCards[visibleIdx + dir]
                if (!currentCard || !neighborCard) return
                const keys = [...allSortedKeys]
                const posA = keys.indexOf(currentCard.orderKey)
                const posB = keys.indexOf(neighborCard.orderKey)
                if (posA < 0 || posB < 0) return
                  ;[keys[posA], keys[posB]] = [keys[posB], keys[posA]]
                saveRequests(allRequests, choices, {
                  ...(checklistOrder ?? {}),
                  [item.id]: keys,
                })
              }

              return (
                <>
                  {unifiedCards.map((entry, idx) =>
                    entry.kind === 'CUSTOM' ? (
                      <InlineChecklistCard
                        key={entry.req.requestId}
                        initial={entry.req}
                        active
                        mode="CUSTOM"
                        index={idx}
                        total={unifiedCards.length}
                        busy={busy}
                        tr={tr}
                        onEdit={() => setCustomDraft({ ...entry.req })}
                        onMove={(dir) => moveUnifiedItem(idx, dir)}
                        onDelete={() => void deleteCustomChecklist(entry.req)}
                      />
                    ) : (
                      <InlineChecklistCard
                        key={entry.task.code}
                        initial={
                          entry.override
                            ? entry.override
                            : prefillForTask(entry.task)
                        }
                        active={
                          !!entry.override ||
                          entry.task.sources.some((s) =>
                            checked(entry.task, s),
                          )
                        }
                        mode={entry.override ? 'CUSTOMIZED' : 'SUGGESTION'}
                        index={idx}
                        total={unifiedCards.length}
                        busy={busy}
                        tr={tr}
                        onEdit={() => openCustomizeTask(entry.task)}
                        onMove={(dir) => moveUnifiedItem(idx, dir)}
                        onToggle={(nextChecked) =>
                          toggleSuggestionActive(entry.task, nextChecked)
                        }
                      />
                    ),
                  )}
                </>
              )
            })()
          ) : (
            rows.map((t) => {
              const guide = taskGuide(t.code, item.typeCode, tr)
              const descText =
                tr(t.descriptionVi ?? '', t.descriptionEn ?? '').trim() ||
                guide?.example
              const acceptText = tr(t.acceptanceVi ?? '', t.acceptanceEn ?? '').trim()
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
                      {descText && (
                        <p className="ck-example">
                          <b>{tr('Gợi ý thực hiện:', 'Guide:')}</b> {descText}
                        </p>
                      )}
                      {acceptText && acceptText !== descText && (
                        <p className="ck-acceptance">
                          <b>{tr('Đầu ra đạt:', 'Expected output:')}</b>{' '}
                          {acceptText}
                        </p>
                      )}
                    </div>
                    <div className="ck-card-actions">
                      {saveRequests && (
                        <Button
                          size="small"
                          type="primary"
                          ghost
                          icon={<EditOutlined />}
                          disabled={busy}
                          onClick={() => openCustomizeTask(t)}
                        >
                          {tr('Tùy chỉnh', 'Customize')}
                        </Button>
                      )}
                      <Button
                        size="small"
                        aria-label={tr('Chi tiết', 'Details') + ' · ' + title(t)}
                        onClick={() => inspect(t)}
                      >
                        {tr('Chi tiết', 'Details')}
                      </Button>
                    </div>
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
            })
          )}
        </div>
        {showSummary && (
          <div className="od-side">
            <Card
              icon={<UnorderedListOutlined />}
              title={tr('Tóm tắt lựa chọn', 'Selection summary')}
            >
              <strong className="od-count">
                {result.tasks.filter(isTaskChecked).length +
                  allRequests.filter((r) => r.kind === 'WORK').length}
              </strong>{' '}
              {tr('hạng mục đã chọn', 'items selected')}
              {orderSummary && (
                <Totals
                  label={tr('Bàn giao', 'Deliverables')}
                  summary={orderSummary}
                  tr={tr}
                />
              )}
            </Card>
            <EstimateCard tr={tr} checklist />
          </div>
        )}
      </div>
      <footer>
        {back && (
          <Button disabled={busy} onClick={back}>
            {tr('Quay lại', 'Back')}
          </Button>
        )}
        {next && (
          <Button onClick={() => choose(next.id)}>
            {tr('Tiếp theo', 'Next')} · {next.name} →
          </Button>
        )}
        {ready ? (
          <Tag color="green">
            {tr('Đã xác nhận hạng mục', 'Items confirmed')}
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
            {finishLabel ?? tr('Tiếp tục', 'Continue')}
          </Button>
        )}
        {adviceList.length > 0 && (
          <span>
            {adviceList.length} {tr('yêu cầu tư vấn', 'advice requests')}
          </span>
        )}
      </footer>
      <Drawer
        open={!!customDraft}
        title={
          customDraft?.sourceCode ||
            allRequests.some((r) => r.requestId === customDraft?.requestId)
            ? tr('Chỉnh sửa hạng mục', 'Edit item')
            : tr('Thêm hạng mục mới', 'Add item')
        }
        width="min(520px, 100vw)"
        onClose={() => setCustomDraft(undefined)}
        footer={
          customDraft &&
          (() => {
            const sourceTask = customDraft.sourceCode
              ? tasks.find((t) => t.code === customDraft.sourceCode)
              : undefined
            const savedOverride = sourceTask
              ? overrideFor(sourceTask.code)
              : undefined
            const baseline = sourceTask ? prefillForTask(sourceTask) : undefined
            const isModified = !!(
              baseline && !sameWorkContent(customDraft, baseline)
            )
            return (
              <div className="ck-drawer-footer">
                {(savedOverride || isModified) && sourceTask && (
                  <Button
                    icon={<RollbackOutlined />}
                    disabled={busy}
                    onClick={() => {
                      if (savedOverride) {
                        restoreSuggestion(savedOverride)
                        setCustomDraft(undefined)
                      } else if (baseline) {
                        setCustomDraft(baseline)
                      }
                    }}
                  >
                    {tr('Khôi phục gợi ý', 'Reset to suggested')}
                  </Button>
                )}
                <div className="ck-drawer-footer-right">
                  <Button onClick={() => setCustomDraft(undefined)}>
                    {tr('Hủy', 'Cancel')}
                  </Button>
                  <Button
                    type="primary"
                    disabled={
                      busy ||
                      customDraft.name.trim().length < 3 ||
                      customDraft.description.trim().length < 5 ||
                      ((customDraft.seconds ?? 0) > 0 &&
                        !(customDraft.videos && customDraft.videos > 0))
                    }
                    onClick={saveCustomChecklist}
                  >
                    {tr('Lưu hạng mục', 'Save item')}
                  </Button>
                </div>
              </div>
            )
          })()
        }
      >
        {customDraft && (
          <div className="ck-editor-form">
            <label>
              <b>{tr('Hạng mục thực hiện', 'Task title')} *</b>
              <Input
                maxLength={150}
                aria-label={tr('Hạng mục thực hiện', 'Task title')}
                value={customDraft.name}
                placeholder={tr(
                  'Ví dụ: Chụp tổng quan mặt tiền và lối vào',
                  'Example: Overview photos of facade and entrance',
                )}
                onChange={(e) =>
                  setCustomDraft({ ...customDraft, name: e.target.value })
                }
              />
            </label>
            <label>
              <b>
                {tr(
                  'Mô tả thực hiện & góc chụp',
                  'Instructions & camera angles',
                )}{' '}
                *
              </b>
              <Input.TextArea
                rows={3}
                maxLength={2000}
                aria-label={tr(
                  'Mô tả thực hiện & góc chụp',
                  'Instructions & camera angles',
                )}
                value={customDraft.description}
                placeholder={tr(
                  'Mô tả khu vực bay, góc nhìn (từ trên cao, 4 phía, cận cảnh) hoặc điểm cần tập trung...',
                  'Describe capture area, camera angles (top-down, 4 sides, close-up), or focal points...',
                )}
                onChange={(e) =>
                  setCustomDraft({ ...customDraft, description: e.target.value })
                }
              />
              <div className="ck-angle-chips">
                {[
                  tr('Từ trên cao', 'Top-down'),
                  tr('Chính diện', 'Front view'),
                  tr('4 phía', '4 sides'),
                  tr('Cận cảnh', 'Close-up'),
                ].map((preset) => (
                  <Button
                    key={preset}
                    size="small"
                    type="dashed"
                    onClick={() => {
                      const cur = customDraft.description.trim()
                      if (cur.toLowerCase().includes(preset.toLowerCase())) return
                      const nextDesc = cur
                        ? `${cur}${cur.endsWith('.') ? '' : ' ·'} ${preset}`
                        : preset
                      setCustomDraft({
                        ...customDraft,
                        description: nextDesc,
                      })
                    }}
                  >
                    + {preset}
                  </Button>
                ))}
              </div>
            </label>
            <label>
              <b>{tr('Tiêu chí nghiệm thu', 'Acceptance criteria')}</b>
              <Input.TextArea
                rows={2}
                maxLength={1000}
                aria-label={tr('Tiêu chí nghiệm thu', 'Acceptance criteria')}
                value={customDraft.expectedResult ?? ''}
                placeholder={tr(
                  'Ví dụ: Ảnh rõ nét toàn khu vực, thấy rõ các mốc đối chiếu...',
                  'Example: Crisp full-area framing with recognizable landmarks...',
                )}
                onChange={(e) =>
                  setCustomDraft({
                    ...customDraft,
                    expectedResult: e.target.value,
                  })
                }
              />
            </label>
            <div className="ck-editor-counts">
              <label>
                <b>{tr('Số ảnh', 'Photos')}</b>
                <InputNumber
                  min={0}
                  max={50}
                  precision={0}
                  aria-label={tr('Số ảnh', 'Photos')}
                  value={customDraft.images ?? null}
                  onChange={(v) =>
                    setCustomDraft({
                      ...customDraft,
                      images: v ?? undefined,
                    })
                  }
                />
              </label>
              <label>
                <b>{tr('Số video', 'Videos')}</b>
                <InputNumber
                  min={0}
                  max={5}
                  precision={0}
                  aria-label={tr('Số video', 'Videos')}
                  value={customDraft.videos ?? null}
                  onChange={(v) =>
                    setCustomDraft({
                      ...customDraft,
                      videos: v ?? undefined,
                    })
                  }
                />
              </label>
              <label>
                <b>{tr('Giây / video', 'Sec / video')}</b>
                <InputNumber
                  min={0}
                  max={300}
                  precision={0}
                  aria-label={tr('Giây / video', 'Sec / video')}
                  value={customDraft.seconds ?? null}
                  onChange={(v) =>
                    setCustomDraft({
                      ...customDraft,
                      seconds: v ?? undefined,
                    })
                  }
                />
              </label>
            </div>
            {(customDraft.seconds ?? 0) > 0 &&
              !(customDraft.videos && customDraft.videos > 0) && (
                <Alert
                  type="warning"
                  message={tr(
                    'Vui lòng nhập số video mong muốn (≥ 1) khi đặt thời lượng video.',
                    'Please enter desired video count (≥ 1) when setting video duration.',
                  )}
                />
              )}
            <label>
              <b>{tr('Vị trí cần chú ý (tùy chọn)', 'Focus location (optional)')}</b>
              <Input
                maxLength={500}
                aria-label={tr(
                  'Vị trí cần chú ý (tùy chọn)',
                  'Focus location (optional)',
                )}
                value={customDraft.location ?? ''}
                placeholder={tr(
                  'Ví dụ: Góc đông bắc gần cổng chính',
                  'Example: Northeast corner near main gate',
                )}
                onChange={(e) =>
                  setCustomDraft({ ...customDraft, location: e.target.value })
                }
              />
            </label>
          </div>
        )}
      </Drawer>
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
            {tr('Quay lại danh sách', 'Back to items')}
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
                  change={() => { }}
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

function InlineChecklistCard({
  initial,
  active,
  mode,
  index,
  total,
  busy,
  tr,
  onEdit,
  onMove,
  onToggle,
  onDelete,
}: {
  initial: Original
  active: boolean
  mode: 'SUGGESTION' | 'CUSTOMIZED' | 'CUSTOM'
  index: number
  total: number
  busy: boolean
  tr: Tr
  onEdit: () => void
  onMove: (dir: -1 | 1) => void
  onToggle?: (checked: boolean) => void
  onDelete?: () => void
}) {
  const mediaParts = [
    (initial.images ?? 0) > 0 ? `${initial.images} ${tr('ảnh', 'photos')}` : '',
    (initial.videos ?? 0) > 0
      ? `${initial.videos} ${tr('video', 'video')}${initial.seconds ? ` · ${initial.seconds}s` : ''}`
      : '',
  ].filter(Boolean)
  return (
    <article
      className={
        'ck-inline-card' +
        (mode !== 'SUGGESTION' ? ' ck-custom-card' : '') +
        (!active ? ' ck-inline-muted' : '')
      }
      data-selected={active}
    >
      <div className="ck-inline-head">
        {onToggle && (
          <Checkbox
            checked={active}
            disabled={busy}
            aria-label={initial.name}
            onChange={(e) => onToggle(e.target.checked)}
          />
        )}
        <span className="ck-order-badge" aria-hidden="true">
          {index + 1}
        </span>
        <button
          type="button"
          className="ck-row-title"
          disabled={busy || !active}
          onClick={onEdit}
        >
          {initial.name || tr('Hạng mục mới', 'New item')}
        </button>
        <Tag
          color={
            mode === 'CUSTOM'
              ? 'blue'
              : mode === 'CUSTOMIZED'
                ? 'cyan'
                : 'default'
          }
        >
          {mode === 'CUSTOM'
            ? tr('Tự thêm', 'Custom')
            : mode === 'CUSTOMIZED'
              ? tr('Đã chỉnh sửa', 'Edited')
              : tr('Gợi ý', 'Suggested')}
        </Tag>
        <div className="ck-card-actions ck-inline-head-actions">
          {active && mediaParts.length > 0 && (
            <span className="ck-media-summary">
              {mediaParts.join(' · ')}
            </span>
          )}
          {active && (
            <Button
              size="small"
              className="ck-action-btn"
              icon={<EditOutlined />}
              aria-label={tr('Chỉnh sửa ', 'Edit ') + initial.name}
              disabled={busy}
              onClick={onEdit}
            >
              {tr('Chỉnh sửa', 'Edit')}
            </Button>
          )}
          {onDelete && (
            <Button
              size="small"
              className="ck-action-btn"
              danger
              disabled={busy}
              onClick={onDelete}
            >
              {tr('Xóa', 'Delete')}
            </Button>
          )}
          <div
            className="ck-order-stepper"
            role="group"
            aria-label={tr('Sắp xếp thứ tự', 'Reorder item')}
          >
            <button
              type="button"
              className="ck-step-btn"
              title={tr('Di chuyển lên', 'Move up')}
              aria-label={tr('Di chuyển lên', 'Move up')}
              disabled={busy || index === 0}
              onClick={() => onMove(-1)}
            >
              <ArrowUpOutlined />
            </button>
            <button
              type="button"
              className="ck-step-btn"
              title={tr('Di chuyển xuống', 'Move down')}
              aria-label={tr('Di chuyển xuống', 'Move down')}
              disabled={busy || index >= total - 1}
              onClick={() => onMove(1)}
            >
              <ArrowDownOutlined />
            </button>
          </div>
        </div>
      </div>
      {active && (
        <div
          className="ck-inline-summary"
          onClick={() => !busy && onEdit()}
        >
          <p className="ck-summary-desc">{initial.description}</p>
          {initial.expectedResult && (
            <p className="ck-summary-accept">
              <span>{tr('Nghiệm thu:', 'Acceptance:')}</span>{' '}
              {initial.expectedResult}
            </p>
          )}
          {initial.location && (
            <p className="ck-summary-accept">
              <span>{tr('Vị trí chú ý:', 'Focus location:')}</span>{' '}
              {initial.location}
            </p>
          )}
        </div>
      )}
    </article>
  )
}
