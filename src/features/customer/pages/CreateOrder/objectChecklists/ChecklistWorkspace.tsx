import { exampleFor } from '../objects/objectExamples'
import { cachedOrder, rememberOrder } from '../objects/orderSession'
import { RecoverSubmission } from './SubmitOrder'
import { orderV2Flag } from '../../../../../config/env'
import { OrderPreflight } from './OrderPreflight'
import { useEffect, useState, useRef } from 'react'
import { Alert, Button, Spin } from 'antd'
import { apiRequest } from '../../../../../shared/api/httpClient'
import type { BodyV2, Draft, Tr } from '../objects/draft'
import { ChecklistPreview, type Choice, type Result } from './ChecklistPreview'
import { RequestPanel, type Original, type Snapshot } from './RequestPanel'
import type { Poi } from './PoiPanel'
import type { Photo } from './PhotoPanel'
import { HistoryPanel, type Action, type Allocation } from './HistoryPanel'
import { canonical } from './historyEquality'

export type Launch = {
  id: string
  version?: number
  autoStart?: boolean
  choices?: Choice[]
  requests?: Original[]
  photos?: Photo[]
}
type Body = Pick<
  BodyV2,
  'objects' | 'serviceApplications' | 'area' | 'customServiceRequests'
> & {
  checklistRequests?: Snapshot[]
  checklistOrder?: Record<string, string[]>
  checklistFilter?: Action['filter']
  suspendedApplications?: string[]
  checklistPhotos?: Photo[]
  pois?: Poi[]
  poiCoverage?: Record<string, string>
  choices: Choice[]
  preview: Result
  step?: string
  serviceNames: Record<string, { vi: string; en: string }>
}
export type View = {
  bulkResults?: import('./ChecklistBulkPanel').Line[]
  recoverySchema?: number
  version: number
  body: Body
  confirmation?: string
  requestSchema?: number
  poiSchema?: number
  photoSchema?: number
}
export type Command = {
  action?: Action
  photos?: Photo[]
  pois?: Poi[]
  requests?: Original[]
  checklistOrder?: Record<string, string[]>
  ready?: boolean
  acceptWarnings?: boolean
  operationId: string
  version: number
  choices: Choice[]
  confirmation?: string
}
type Props = { onEditorBusy?: (busy:boolean)=>void; launch: Launch; tr: Tr; exit: (saved: boolean, reopened?: Draft) => void }

const key = (c: Choice) => c.applicationId + '/' + c.code
// Compare values and explicit intents as a single field. Never merge a selection change
// with evidence edits against a different set of sources.
function mergeEvidence(
  base: Choice | undefined,
  mine: Choice | undefined,
  theirs: Choice | undefined,
) {
  if (
    !mine ||
    !theirs ||
    mine.intent !== theirs.intent ||
    mine.notes !== theirs.notes ||
    mine.exceptionReason !== theirs.exceptionReason ||
    (mine.splitReason !== theirs.splitReason &&
      (mine.splitReason || theirs.splitReason))
  )
    return
  if (
    base &&
    (mine.intent !== base.intent ||
      (mine.splitReason ?? null) !== (base.splitReason ?? null))
  )
    return
  const rows = (c?: Choice) => new Map(c?.evidence?.map((e) => [e.key, e]))
  const a = rows(base),
    b = rows(mine),
    c = rows(theirs)
  const evidence: NonNullable<Choice['evidence']> = []
  for (const group of new Set([...a.keys(), ...b.keys(), ...c.keys()])) {
    const merged: NonNullable<Choice['evidence']>[number] = {
      key: group,
      intents: {},
    }
    for (const field of [
      'media',
      'images',
      'videos',
      'seconds',
      'angles',
    ] as const) {
      function read(source: typeof a) {
        const e = source.get(group),
          value = e?.[field] ?? null
        return {
          value,
          intent:
            e?.intents?.[field] ?? (value == null ? 'DEFAULT' : 'CUSTOMER_SET'),
        }
      }
      const original = canonical(read(a)),
        left = read(b),
        right = read(c)
      if (
        original !== canonical(left) &&
        original !== canonical(right) &&
        canonical(left) !== canonical(right)
      )
        return
      const resolved = original === canonical(left) ? right : left
      Object.assign(merged, { [field]: resolved.value })
      if (merged.intents) merged.intents[field] = resolved.intent
    }
    evidence.push(merged)
  }
  return { ...mine, evidence }
}
export function reconcile(base: Choice[], local: Choice[], remote: Choice[]) {
  const index = (rows: Choice[]) => new Map(rows.map((c) => [key(c), c]))
  const a = index(base),
    b = index(local),
    c = index(remote)
  const conflicts: string[] = [],
    changes: string[] = [],
    merged: Choice[] = []
  for (const id of new Set([...a.keys(), ...b.keys(), ...c.keys()])) {
    const original = canonical(a.get(id)),
      mine = canonical(b.get(id)),
      theirs = canonical(c.get(id))
    if (mine !== theirs) changes.push(id)
    if (original !== mine && original !== theirs && mine !== theirs) {
      const combined = mergeEvidence(a.get(id), b.get(id), c.get(id))
      if (combined) {
        merged.push(combined)
        continue
      }
      conflicts.push(id)
    }
    const value = original !== mine ? b.get(id) : c.get(id)
    if (value) merged.push(value)
  }
  return { conflicts, changes, merged }
}

function clearToContinue({ preview }: View['body']) {
  return (
    !preview.warnings?.length &&
    !preview.blocking?.length &&
    !preview.uncovered.length
  )
}
export function ChecklistWorkspace(props: Props) {
  return (
    <>
      {orderV2Flag(import.meta.env.VITE_ORDER_V2_SUBMIT_ENABLED) && (
        <RecoverSubmission id={props.launch.id} tr={props.tr} />
      )}
      <DraftSession
        key={JSON.stringify([props.launch.id, props.launch.version])}
        {...props}
      />
    </>
  )
}

// Do not replace unsaved input with a legacy envelope or incomplete response.
function checkedView(view: View) {
  const body = view?.body
  if (
    !Number.isSafeInteger(view?.version) ||
    !Array.isArray(body?.choices) ||
    !Array.isArray(body?.objects) ||
    !Array.isArray(body?.serviceApplications) ||
    !Array.isArray(body?.preview?.tasks) ||
    !Array.isArray(body.preview.uncovered) ||
    !Array.isArray(body.preview.advice) ||
    body.preview.tasks.some(
      (task) => !Array.isArray(task?.sources) || !task.sources.length,
    )
  ) {
    throw new Error('Invalid checklist response')
  }
  return view
}

function DraftSession({ launch, tr, exit, onEditorBusy }: Props) {
  const url =
    '/api/order-drafts/' + encodeURIComponent(launch.id) + '/checklists/draft'
  const [view, set] = useState<View>()
  const [pending, queue] = useState<Command>()
  const [remote, compare] = useState<View>()
  const [failure, fail] = useState(false)
  const [loading, wait] = useState(true)
  const preflightEnabled =
    orderV2Flag(import.meta.env.VITE_ORDER_V2_PREFLIGHT_ENABLED)
  const [editingReady, editReady] = useState(false)
  const continueAfterUpgrade = useRef(false)
  const [upgrade, confirm] = useState(launch.version !== undefined)
  const [attempt, retry] = useState(0)
  const [busy, working] = useState(false)
  const [queuedEdit, setQueuedEdit] = useState<{
    choices: Choice[]
    requests?: Original[]
    checklistOrder?: Record<string, string[]>
  }>()
  const queuedEditRef = useRef(queuedEdit)
  queuedEditRef.current = queuedEdit
  const [headerMetaNode, setHeaderMetaNode] = useState<HTMLDivElement | null>(
    null,
  )
  useEffect(()=>{onEditorBusy?.(busy)},[busy,onEditorBusy])
  const [allocation, review] = useState<Allocation[]>()
  const [original] = useState(() => ({
    version: launch.version ?? 0,
    ready: false,
    acceptWarnings: false,
    operationId: crypto.randomUUID(),
    choices: launch.choices ?? [],
    requests: launch.requests,
    photos: launch.photos,
  }))
  useEffect(() => {
    const ctrl = new AbortController()
    const signal = ctrl.signal
    void apiRequest<View>(
      launch.version === undefined ? url : url + '/preview',
      launch.version === undefined
        ? { signal }
        : { method: 'POST', body: original, signal },
    )
      .then((data) => {
        if (!signal.aborted) {
          const checked = checkedView(data)
          set(checked)
          if (launch.version !== undefined && launch.autoStart && checked.confirmation) {
            queue({ ...original, confirmation: checked.confirmation })
          }
          const cached = cachedOrder(launch.id)?.checklist
          if (
            launch.version === undefined &&
            cached &&
            cached.version === data.version
          )
            queue(cached)
          fail(false)
        }
      })
      .catch(() => {
        if (!signal.aborted) fail(true)
      })
      .finally(() => {
        if (!signal.aborted) wait(false)
      })
    return () => ctrl.abort()
  }, [url, original, launch.version, launch.autoStart, launch.id, attempt])
  useEffect(() => {
    if (!view) return
    // Resume edits only. Confirmation, history operations and submission require explicit action.
    const editable = pending && !upgrade && !pending.ready && !pending.action
    rememberOrder(launch.id, {
      checklist: editable
        ? { ...pending, confirmation: undefined, acceptWarnings: false }
        : undefined,
    })
  }, [pending, view, launch.id, upgrade])
  useEffect(() => {
    if (!pending) return
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [pending])
  useEffect(() => {
    if (!pending || failure || remote) return
    const ctrl = new AbortController()
    const signal = ctrl.signal
    const timer = setTimeout(
      async () => {
        working(true)
        try {
          const command = { ready: false, acceptWarnings: false, ...pending }
          if (!command.confirmation) {
            const check = await apiRequest<View>(url + '/preview', {
              method: 'POST',
              body: command,
              signal,
            })
            if (!check.confirmation)
              throw new Error('Missing preview confirmation')
            if (!signal.aborted) {
              working(false)
              queue({ ...command, confirmation: check.confirmation })
            }
            return
          }
          if (signal.aborted) return
          const saved = await apiRequest<View>(url, {
            method: 'PUT',
            body: command,
            signal,
          })
          if (!signal.aborted) {
            set(checkedView(saved))
            if (command.ready) editReady(false)
            const advance =
              continueAfterUpgrade.current &&
              saved.body.step === 'CHECKLISTS' &&
              clearToContinue(saved.body)
            continueAfterUpgrade.current = false
            const nextQueued = queuedEditRef.current
            if (nextQueued) {
              setQueuedEdit(undefined)
              queue({
                version: saved.version,
                choices: nextQueued.choices,
                ...(nextQueued.requests !== undefined
                  ? { requests: nextQueued.requests }
                  : {}),
                ...(nextQueued.checklistOrder
                  ? { checklistOrder: nextQueued.checklistOrder }
                  : {}),
                operationId: crypto.randomUUID(),
              })
            } else {
              queue(
                advance
                  ? {
                      version: saved.version,
                      choices: saved.body.choices,
                      operationId: crypto.randomUUID(),
                      ready: true,
                      acceptWarnings: false,
                    }
                  : undefined,
              )
            }
            confirm(false)
          }
        } catch (error) {
          if (signal.aborted) return
          continueAfterUpgrade.current = false
          if ((error as { status?: number })?.status === 409) {
            try {
              const latest = await apiRequest<View>(url, { signal })
              if (!signal.aborted) compare(checkedView(latest))
            } catch {
              if (!signal.aborted) fail(true)
            }
          } else if (!signal.aborted) fail(true)
        } finally {
          if (!signal.aborted) working(false)
        }
      },
      pending.confirmation || pending.ready ? 0 : 250,
    )
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [pending, url, failure, remote])
  if (loading) return <Spin />
  if (!view)
    return (
      <section>
        <Alert
          type="error"
          message={tr(
            'Không thể mở danh sách hạng mục. Kiểm tra phiên bản và dịch vụ.',
            'Cannot open items draft. Check version and services.',
          )}
        />
        <Button
          onClick={() => {
            wait(true)
            retry(attempt + 1)
          }}
        >
          {tr('Thử lại', 'Retry')}
        </Button>
        <Button onClick={() => exit(false)}>{tr('Quay lại', 'Back')}</Button>
      </section>
    )
  const body = view.body
  const photoConflict =
    remote &&
    pending?.photos &&
    canonical(remote.body.checklistPhotos ?? []) !==
      canonical(body.checklistPhotos ?? [])
  const poiConflict =
    remote &&
    pending?.pois &&
    canonical(remote.body.pois) !== canonical(body.pois)
  const requestConflict =
    remote &&
    pending?.requests &&
    canonical(remote.body.checklistRequests ?? []) !==
      canonical(body.checklistRequests ?? [])
  const diff =
    pending && remote
      ? reconcile(
          upgrade ? [] : body.choices,
          pending.choices,
          remote.body.choices,
        )
      : undefined
  function enqueueEdit(next: {
    choices: Choice[]
    requests?: Original[]
    checklistOrder?: Record<string, string[]>
  }) {
    if (!view) return
    if (pending?.confirmation) {
      setQueuedEdit((prev) => ({
        choices: next.choices,
        requests: next.requests ?? prev?.requests,
        checklistOrder: next.checklistOrder ?? prev?.checklistOrder,
      }))
      return
    }
    setQueuedEdit(undefined)
    const nextOrder = next.checklistOrder ?? pending?.checklistOrder
    queue({
      version: view.version,
      choices: next.choices,
      ...(next.requests !== undefined
        ? { requests: next.requests }
        : pending?.requests !== undefined
          ? { requests: pending.requests }
          : {}),
      ...(nextOrder ? { checklistOrder: nextOrder } : {}),
      operationId: crypto.randomUUID(),
    })
  }
  function change(choices: Choice[], version: number) {
    if (pending?.confirmation) {
      enqueueEdit({ choices })
      return
    }
    queue({ choices, version, operationId: crypto.randomUUID() })
  }
  async function reopenServices() {
    if (upgrade) {
      exit(false)
      return
    }
    if (!view || busy || pending) return
    working(true)
    try {
      const reopened = await apiRequest<Draft>(
        url + '/reopen-services?version=' + encodeURIComponent(String(view.version)),
        { method: 'POST' },
      )
      rememberOrder(launch.id, {
        checklist: undefined,
        launch: undefined,
        itemChecks: undefined,
        editingChecklist: undefined,
        board: undefined,
        areaMode: false,
        pending: undefined,
      })
      exit(false, reopened)
    } catch {
      fail(true)
    } finally {
      working(false)
    }
  }
  const readyForDetails =
    preflightEnabled &&
    body.step === 'CHECKLISTS_READY' &&
    !pending &&
    !failure &&
    !remote &&
    !upgrade &&
    !busy
  const canAdvance = preflightEnabled && clearToContinue(body)
  if (readyForDetails && !editingReady)
    return (
      <OrderPreflight
        onEditorBusy={onEditorBusy}
        key={launch.id + '/' + view.version}
        id={launch.id}
        tr={tr}
        view={view}
        onBack={() => editReady(true)}
      />
    )
  if (upgrade && launch.autoStart && !failure && !remote)
    return (
      <section className="od-panel" role="status">
        <Spin />{' '}
        {tr('Đang mở danh sách hạng mục…', 'Opening items workspace…')}
      </section>
    )
  if (pending?.ready && !failure && !remote)
    return (
      <section className="od-panel" role="status">
        {tr('Đang xác nhận hạng mục…', 'Confirming items…')}
      </section>
    )
  return (
    <section className="od-panel ck-workspace">
      <div className="od-bar ck-workspace-bar">
        <div className="ck-workspace-title">
          <h3 data-version={view.version}>
            {tr('Hạng mục theo đối tượng', 'Items by object')}
          </h3>
          {(pending || queuedEdit) && (
            <span role="status">{tr('Đang lưu…', 'Saving…')}</span>
          )}
        </div>
        <div ref={setHeaderMetaNode} className="ck-workspace-meta" />
      </div>
      {upgrade ? (
        <div className="ck-confirm">
          <p>
            {tr(
              'Kiểm tra các hạng mục bên dưới. Sau khi xác nhận, bạn vẫn có thể chỉnh sửa và thêm yêu cầu riêng. Dịch vụ sẽ được khóa.',
              'Review each object. Confirming locks services and opens item editing.',
            )}
          </p>
          {body.objects.map((o) => {
            const { Icon } = exampleFor(o.typeCode, tr)
            const requests =
              body.checklistRequests?.filter(({ original }) =>
                original.targets.some((t) => t.objectId === o.id),
              ) ?? []
            const tasks = body.preview.tasks.filter(
              (t) =>
                t.objectId === o.id && t.sources.some((src) => src.selected),
            )
            return (
              <section key={o.id}>
                <Icon aria-hidden="true" />
                <div>
                  <strong>{o.name}</strong>
                  {body.serviceApplications
                    .filter((a) => a.objectId === o.id)
                    .map((a) => {
                      const service =
                        a.serviceId && body.serviceNames?.[a.serviceId]
                      return (
                        <p key={a.applicationId}>
                          {service
                            ? tr(service.vi, service.en)
                            : body.customServiceRequests?.find(
                                (r) => r.requestId === a.customRequestId,
                              )?.name || tr('Yêu cầu riêng', 'Custom service')}
                        </p>
                      )
                    })}
                </div>
                {requests.length > 0 && (
                  <div className="ck-selection-summary">
                    <strong>
                      {tr('Yêu cầu riêng', 'Custom requests')} ·{' '}
                      {requests.length}
                    </strong>
                    <ul>
                      {requests.map(({ original: r }) => (
                        <li key={r.requestId}>
                          {r.kind === 'WORK'
                            ? tr('Bổ sung', 'Task')
                            : tr('Tư vấn', 'Advice')}{' '}
                          · {r.name}
                          {r.location && ' · ' + r.location}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {tasks.length > 0 && (
                  <div className="ck-selection-summary">
                    <strong>
                      {tr('Hạng mục đã chọn', 'Selected items')} ·{' '}
                      {tasks.length}
                    </strong>
                    <ul>
                      {tasks.map((t, i) => (
                        <li key={i}>{tr(t.titleVi, t.titleEn)}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )
          })}
          <div className="ck-decide">
            <Button disabled={busy || !!pending} onClick={() => exit(false)}>
              {onEditorBusy?tr('Thoát chỉnh sửa','Leave editor'):tr('Chỉnh sửa dịch vụ', 'Edit services')}
            </Button>
            {canAdvance ? (
              <>
                <Button
                  type="primary"
                  disabled={busy || !!pending || !!remote || failure}
                  onClick={() =>
                    queue({ ...original, confirmation: view.confirmation })
                  }
                >
                  {tr('Tùy chỉnh hạng mục', 'Customize items')}
                </Button>
                <Button
                  disabled={busy || !!pending || !!remote || failure}
                  onClick={() => {
                    continueAfterUpgrade.current = true
                    queue({ ...original, confirmation: view.confirmation })
                  }}
                >
                  {tr('Xác nhận và nhập thông tin', 'Confirm and enter details')}
                </Button>
              </>
            ) : (
              <Button
                type="primary"
                disabled={busy || !!pending || !!remote || failure}
                onClick={() => {
                  queue({ ...original, confirmation: view.confirmation })
                }}
              >
                {tr('Xác nhận dịch vụ', 'Confirm services')}
              </Button>
            )}
          </div>
        </div>
      ) : null}
      {failure && (
        <Alert
          type="error"
          message={tr(
            'Chưa lưu được. Lựa chọn của bạn vẫn được giữ.',
            'Save failed. Your edits are retained.',
          )}
          action={
            <Button onClick={() => fail(false)}>
              {tr('Thử lưu lại', 'Retry save')}
            </Button>
          }
        />
      )}
      {pending && (failure || remote) && (
        <details>
          <summary>{tr('Lựa chọn chưa lưu', 'Unsaved choices')}</summary>
          <pre style={{ whiteSpace: 'pre-wrap' }}>
            {JSON.stringify(
              {
                choices: pending.choices,
                action: pending.action,
                requests: pending.requests,
                pois: pending.pois,
                photos: pending.photos,
              },
              null,
              2,
            )}
          </pre>
          {failure && !busy && (
            <Button
              onClick={() => {
                queue(undefined)
                fail(false)
              }}
            >
              {tr('Bỏ thay đổi chưa lưu', 'Discard unsaved changes')}
            </Button>
          )}
        </details>
      )}
      {remote && diff && (
        <section>
          <Alert
            type="warning"
            message={
              tr(
                'Nháp hoặc cấu hình đã thay đổi. Phiên bản trên máy chủ',
                'Draft or settings changed. Server version',
              ) +
              ' ' +
              remote.version
            }
          />
          {diff.changes.map((k) => (
            <p key={k}>
              {k.split('/')[1]} ·{' '}
              {diff.conflicts.includes(k)
                ? tr(
                    'Cùng nguồn bị sửa ở cả hai tab',
                    'Both tabs changed this source',
                  )
                : tr('Khác lựa chọn', 'Different choices')}
            </p>
          ))}
          <details>
            <summary>{tr('Lựa chọn trên máy chủ', 'Server choices')}</summary>
            <pre style={{ whiteSpace: 'pre-wrap' }}>
              {JSON.stringify(
                {
                  choices: remote.body.choices,
                  requests: remote.body.checklistRequests,
                  pois: remote.body.pois,
                  photos: remote.body.checklistPhotos,
                },
                null,
                2,
              )}
            </pre>
          </details>
          <Button
            onClick={() => {
              set(remote)
              queue(undefined)
              compare(undefined)
              confirm(false)
            }}
          >
            {tr('Dùng bản máy chủ', 'Use server copy')}
          </Button>
          {requestConflict && (
            <Alert
              type="warning"
              message={tr(
                'Yêu cầu riêng đã thay đổi ở tab khác. Kiểm tra hai bản trước khi tải lại.',
                'Requests changed in another tab. Compare both versions before reloading.',
              )}
            />
          )}
          {poiConflict && (
            <Alert
              type="warning"
              message={tr(
                'Vị trí đã thay đổi ở tab khác.',
                'Targets changed in another tab.',
              )}
            />
          )}
          {photoConflict && (
            <Alert
              type="warning"
              message={tr(
                'Ảnh hoặc chú thích đã thay đổi ở tab khác.',
                'Photo links or annotations changed in another tab.',
              )}
            />
          )}
          {!pending?.action &&
            !photoConflict &&
            !poiConflict &&
            !requestConflict &&
            !diff.conflicts.length &&
            remote.version !== view.version && (
              <Button
                onClick={() => {
                  set(remote)
                  queue({
                    version: remote.version,
                    choices: diff.merged,
                    requests: pending?.requests,
                    pois: pending?.pois,
                    photos: pending?.photos,
                    operationId: crypto.randomUUID(),
                  })
                  compare(undefined)
                  confirm(false)
                }}
              >
                {tr('Kiểm tra lại và gộp', 'Revalidate and merge')}
              </Button>
            )}
        </section>
      )}
      {!upgrade && view.requestSchema === 1 && body.objects.length === 0 && (
        <RequestPanel
          body={body}
          tr={tr}
          disabled={!!pending || busy || failure || !!remote}
          save={(requests) =>
            queue({
              version: view.version,
              choices: body.choices,
              requests,
              operationId: crypto.randomUUID(),
            })
          }
        />
      )}
      {!upgrade && view.recoverySchema === 1 && !!allocation && (
        <HistoryPanel
          key={view.version}
          url={url}
          view={view}
          tr={tr}
          disabled={!!pending || busy || failure || !!remote}
          allocation={allocation}
          close={() => review(undefined)}
          apply={queue}
        />
      )}
      {!upgrade && (
        <ChecklistPreview
          key={launch.id}
          id={launch.id}
          version={view.version}
          body={body}
          tr={tr}
          serviceName={(id) => {
            const s = body.serviceNames?.[id]
            return s ? tr(s.vi, s.en) : id
          }}
          editor={{
            back:
              !onEditorBusy && !pending && !queuedEdit && !upgrade
                ? () => void reopenServices()
                : undefined,
            requests:
              view.requestSchema === 1
                ? (queuedEdit?.requests ?? pending?.requests)
                  ? (queuedEdit?.requests ?? pending?.requests ?? []).map(
                      (original) => ({ original }),
                    )
                  : (body.checklistRequests ?? [])
                : undefined,
            checklistOrder:
              queuedEdit?.checklistOrder ??
              pending?.checklistOrder ??
              body.checklistOrder,
            saveRequests:
              view.requestSchema === 1
                ? (requests, nextChoices, nextOrder) =>
                    enqueueEdit({
                      choices:
                        nextChoices ??
                        queuedEdit?.choices ??
                        pending?.choices ??
                        body.choices,
                      requests,
                      checklistOrder: nextOrder,
                    })
                : undefined,
            bulk:
              view.recoverySchema === 1 &&
              !upgrade &&
              !pending &&
              !queuedEdit &&
              !busy &&
              !failure &&
              !remote
                ? { url, view, apply: queue }
                : undefined,
            ready: body.step === 'CHECKLISTS_READY',
            finish:
              !pending && !queuedEdit && !upgrade
                ? () =>
                    queue({
                      version: view.version,
                      choices: body.choices,
                      operationId: crypto.randomUUID(),
                      ready: true,
                      acceptWarnings: !!body.preview.warnings?.length,
                    })
                : undefined,
            result: body.preview,
            choices: pending?.action
              ? body.choices
              : (queuedEdit?.choices ?? pending?.choices ?? body.choices),
            review: view.recoverySchema === 1 && !upgrade ? review : undefined,
            pending:
              upgrade ||
              !!pending?.ready ||
              !!pending?.pois ||
              !!pending?.photos ||
              !!pending?.action ||
              !!remote ||
              failure ||
              (busy && (!pending || !!pending.ready || !!pending.action)),
            change: (choices) => change(choices, view.version),
            headerMetaContainer: headerMetaNode,
          }}
        />
      )}
      {readyForDetails && (
        <Button type="primary" onClick={() => editReady(false)}>
          {tr('Tiếp tục nhập thông tin', 'Continue to details')}
        </Button>
      )}
    </section>
  )
}
