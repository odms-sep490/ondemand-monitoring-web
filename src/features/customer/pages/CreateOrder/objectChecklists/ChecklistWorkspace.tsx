import { exampleFor } from '../objects/objectExamples'
import { cachedOrder, rememberOrder } from '../objects/orderSession'
import { RecoverSubmission } from './SubmitOrder'
import { OrderPreflight } from './OrderPreflight'
import { useEffect, useState, useRef } from 'react'
import { Alert, Button, Spin } from 'antd'
import { apiRequest } from '../../../../../shared/api/httpClient'
import type { BodyV2, Tr } from '../objects/draft'
import { ChecklistPreview, type Choice, type Result } from './ChecklistPreview'
import { RequestPanel, type Original, type Snapshot } from './RequestPanel'
import { PoiPanel, type Poi } from './PoiPanel'
import { PhotoPanel, type Photo } from './PhotoPanel'
import { HistoryPanel, type Action, type Allocation } from './HistoryPanel'
import { canonical } from './historyEquality'

export type Launch = {
  id: string
  version?: number
  choices?: Choice[]
  requests?: Original[]
  photos?: Photo[]
}
type Body = Pick<
  BodyV2,
  'objects' | 'serviceApplications' | 'area' | 'customServiceRequests'
> & {
  checklistRequests?: Snapshot[]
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
  ready?: boolean
  acceptWarnings?: boolean
  operationId: string
  version: number
  choices: Choice[]
  confirmation?: string
}
type Props = { onEditorBusy?: (busy:boolean)=>void; launch: Launch; tr: Tr; exit: (saved: boolean) => void }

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
      {import.meta.env.VITE_ORDER_V2_SUBMIT_ENABLED === 'true' && (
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
    import.meta.env.VITE_ORDER_V2_PREFLIGHT_ENABLED === 'true'
  const [editingReady, editReady] = useState(false)
  const continueAfterUpgrade = useRef(false)
  const [upgrade, confirm] = useState(launch.version !== undefined)
  const [attempt, retry] = useState(0)
  const [busy, working] = useState(false)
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
          set(checkedView(data))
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
  }, [url, original, launch.version, launch.id, attempt])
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
      pending.confirmation || pending.ready ? 0 : 800,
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
            'Không thể mở checklist. Kiểm tra phiên bản và dịch vụ.',
            'Cannot open draft. Check version and services.',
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
  function change(choices: Choice[], version: number) {
    queue({ choices, version, operationId: crypto.randomUUID() })
  }
  const saveDetails = async (
    details: { photos: Photo[] } | { pois: Poi[] },
  ) => {
    const command = {
      ...details,
      ready: false,
      acceptWarnings: false,
      version: view.version,
      choices: body.choices,
      operationId: crypto.randomUUID(),
    }
    working(true)
    try {
      const checked = await apiRequest<View>(url + '/preview', {
        method: 'POST',
        body: command,
      })
      if (!checked.confirmation)
        throw new Error(
          tr('Chưa xác nhận được thay đổi.', 'Could not confirm changes.'),
        )
      queue({ ...command, confirmation: checked.confirmation })
    } catch (e) {
      if ((e as { status?: number }).status === 409) {
        queue(command)
        return
      }
      throw e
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
  if (pending?.ready && !failure && !remote)
    return (
      <section className="od-panel" role="status">
        {tr('Đang xác nhận checklist…', 'Confirming checklist…')}
      </section>
    )
  return (
    <section className="od-panel ck-workspace">
      <div className="od-bar">
        <h3 data-version={view.version}>
          {tr('Checklist theo đối tượng', 'Object checklists')}
        </h3>
        {pending && (
          <span role="status">{tr('Đang cập nhật…', 'Updating…')}</span>
        )}
      </div>
      {upgrade ? (
        <div className="ck-confirm">
          <p>
            {tr(
              'Kiểm tra các công việc bên dưới. Sau khi xác nhận, bạn vẫn có thể chỉnh checklist và thêm yêu cầu riêng. Dịch vụ sẽ được khóa.',
              'Review each object. Confirming locks services and opens checklist editing.',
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
                      {tr('Checklist đã chọn', 'Selected tasks')} ·{' '}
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
            {canAdvance && (
              <Button
                disabled={busy || !!pending || !!remote || failure}
                onClick={() =>
                  queue({ ...original, confirmation: view.confirmation })
                }
              >
                {tr('Tùy chỉnh checklist', 'Customize checklist')}
              </Button>
            )}
            <Button
              type="primary"
              disabled={busy || !!pending || !!remote || failure}
              onClick={() => {
                continueAfterUpgrade.current = canAdvance
                queue({ ...original, confirmation: view.confirmation })
              }}
            >
              {canAdvance
                ? tr('Xác nhận và nhập thông tin', 'Confirm and enter details')
                : tr('Xác nhận dịch vụ', 'Confirm services')}
            </Button>
          </div>
        </div>
      ) : (
        <p className="ck-address">
          {tr(
            'Checklist đã được tổng hợp. Bạn có thể thêm yêu cầu riêng hoặc xác nhận checklist để điền thông tin hiện trường.',
            'Review your selected tasks, add extra requests or confirm the checklist to enter site information.',
          )}
        </p>
      )}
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
      {!upgrade && view.requestSchema === 1 && (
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
      {!upgrade &&
        (view.recoverySchema === 1 ||
          view.photoSchema === 1 ||
          view.poiSchema === 1) && (
          <details className="ck-extras" open={!!allocation}>
            <summary>
              {tr(
                'Ảnh tham khảo, vị trí và lịch sử',
                'Reference photos, locations and history',
              )}
            </summary>
            <div className="ck-tools">
              {!upgrade && view.recoverySchema === 1 && (
                <details className="ck-tool" open={!!allocation}>
                  <summary>
                    {tr('Lịch sử và cấu hình', 'History and settings')}
                  </summary>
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
                </details>
              )}
              {!upgrade && view.photoSchema === 1 && (
                <details className="ck-tool">
                  <summary>
                    {tr('Ảnh tham khảo', 'Reference photos')} ·{' '}
                    {body.checklistPhotos?.length ?? 0}
                  </summary>
                  <PhotoPanel
                    draftId={launch.id}
                    body={body}
                    tr={tr}
                    disabled={!!pending || busy || failure || !!remote}
                    save={(photos) => saveDetails({ photos })}
                  />
                </details>
              )}
              {!upgrade && view.poiSchema === 1 && (
                <details className="ck-tool">
                  <summary>
                    {tr('Vị trí quan sát', 'Observation points')} ·{' '}
                    {body.pois?.length ?? 0}
                  </summary>
                  <PoiPanel
                    body={body}
                    tr={tr}
                    disabled={!!pending || busy || failure || !!remote}
                    save={(pois) => saveDetails({ pois })}
                  />
                </details>
              )}
            </div>
          </details>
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
            bulk:
              view.recoverySchema === 1 &&
              !upgrade &&
              !pending &&
              !busy &&
              !failure &&
              !remote
                ? { url, view, apply: queue }
                : undefined,
            ready: body.step === 'CHECKLISTS_READY',
            finish:
              !pending && !upgrade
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
              : (pending?.choices ?? body.choices),
            review: view.recoverySchema === 1 && !upgrade ? review : undefined,
            pending:
              upgrade ||
              busy ||
              !!pending?.requests ||
              !!pending?.ready ||
              !!pending?.pois ||
              !!pending?.photos ||
              !!pending?.confirmation ||
              !!remote ||
              failure,
            change: (choices) => change(choices, view.version),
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
