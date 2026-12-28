import { outcomeLabels } from './outcomeLabels'
import type { Original, Snapshot } from './RequestPanel'
import { useOrderConfirm } from '../useOrderConfirm'
import { useEffect, useRef, useState } from 'react'
import { Button, Checkbox, Alert, Tag } from 'antd'
import { apiRequest } from '../../../../../shared/api/httpClient'
import type { BodyV2, Tr } from '../objects/draft'
import { loadChecklistFeatures } from './contract'
import { ChecklistBoard } from './ChecklistBoard'
import { ChecklistBulkPanel, type BulkProps } from './ChecklistBulkPanel'
import {
  EvidenceEditor,
  Totals,
  type Plan,
  type Edit,
  type Summary,
} from './EvidenceEditor'

export type Choice = {
  applicationId: string
  code: string
  intent: 'SELECTED' | 'DESELECTED' | 'DEFAULT'
  splitReason?: string | null
  evidence?: Edit[]
  notes?: string | null
  exceptionReason?: string | null
}
export type Source = Omit<Choice, 'code'> & {
  library?: 'SERVICE_ONLY' | 'ADD_ON_ALLOWED' | 'REVIEW_REQUIRED'
  allowException?: boolean
  serviceId: string
  outcome: 'REQUIRED' | 'RECOMMENDED' | 'OPTIONAL' | 'CONSULT'
  conditional: boolean
  selected: boolean
}
export type Task = {
  objectId: string
  code: string
  titleVi: string
  titleEn: string
  descriptionVi?: string
  descriptionEn?: string
  acceptanceVi?: string
  acceptanceEn?: string
  similar: boolean
  media: 'IMAGE' | 'VIDEO'
  sources: Source[]
  evidence?: Plan
}
export type Result = {
  blocking?: string[]
  warnings?: string[]
  tasks: Task[]
  uncovered: string[]
  advice: string[]
  order?: Summary
  objects?: Record<string, Summary>
}
type Props = {
  id: string
  version: number
  body: Pick<BodyV2, 'objects' | 'serviceApplications'>
  tr: Tr
  serviceName: (id: string) => string
  upgrade?: (choices: Choice[]) => void
  editor?: {
    back?: () => void
    requests?: Snapshot[]
    checklistOrder?: Record<string, string[]>
    saveRequests?: (
      requests: Original[],
      choices?: Choice[],
      checklistOrder?: Record<string, string[]>,
    ) => void
    finishLabel?: string
    bulk?: BulkProps
    ready?: boolean
    finish?: () => void
    result: Result
    choices: Choice[]
    pending: boolean
    change: (choices: Choice[]) => void
    review?: (options: import('./HistoryPanel').Allocation[]) => void
    headerMetaContainer?: HTMLElement | null
  }
}

export function ChecklistPreview(props: Props) {
  return (
    <PreviewSession
      key={JSON.stringify([props.id, props.editor ? 'editor' : props.version])}
      {...props}
    />
  )
}

function PreviewSession({
  id,
  version,
  body,
  tr,
  serviceName,
  upgrade,
  editor,
}: Props) {
  const askOrder = useOrderConfirm()
  const [enabled, enable] = useState(!!editor)
  const [writable, allow] = useState(false)
  const [bulk, enableBulk] = useState(false)
  const [stored, set] = useState<Result>()
  const data = editor?.result ?? stored
  const [loading, wait] = useState(false)
  const busy = loading || !!editor?.pending
  const [failed, fail] = useState(false)
  const [choices, save] = useState<Choice[]>(editor?.choices ?? [])
  const activeChoices = editor?.choices ?? choices
  const [epoch, refresh] = useState(0)
  const inflight = useRef<AbortController | null>(null)
  useEffect(() => () => inflight.current?.abort(), [])
  useEffect(() => {
    let current = true
    void loadChecklistFeatures().then((flags) => {
      if (current) {
        enable(flags.enabled)
        allow(flags.writeV3)
        enableBulk(flags.bulk)
      }
    })
    return () => {
      current = false
    }
  }, [])
  if (!enabled) return null
  async function preview(next: Choice[]) {
    if (busy) return
    if (editor) {
      editor.change(next)
      return
    }
    inflight.current?.abort()
    const ctrl = new AbortController()
    inflight.current = ctrl
    wait(true)
    fail(false)
    try {
      const result = await apiRequest<Result>(
        '/api/order-drafts/' + encodeURIComponent(id) + '/checklists/preview',
        {
          method: 'POST',
          body: { version, choices: next },
          signal: ctrl.signal,
        },
      )
      if (ctrl.signal.aborted) return
      if (
        !Array.isArray(result?.tasks) ||
        !Array.isArray(result.uncovered) ||
        !Array.isArray(result.advice) ||
        result.tasks.some(
          (t) => !Array.isArray(t?.sources) || !t.sources.length,
        )
      )
        throw new Error('Invalid checklist preview')
      save(next)
      set(result)
      if (!next.length) refresh((n) => n + 1)
    } catch {
      if (!ctrl.signal.aborted) fail(true)
    } finally {
      if (!ctrl.signal.aborted) wait(false)
    }
  }
  async function update(task: Task, s: Source, patch: Partial<Choice>) {
    const previous = activeChoices.find(
      (c) => c.applicationId === s.applicationId && c.code === task.code,
    )
    const changingSources = patch.splitReason !== undefined
    const related = (c: Choice) =>
      c.code === task.code &&
      (task.sources.some((x) => x.applicationId === c.applicationId) ||
        (patch.splitReason === null &&
          !c.splitReason &&
          body.serviceApplications.some(
            (a) =>
              a.applicationId === c.applicationId &&
              a.objectId === task.objectId,
          )))
    if (changingSources && editor?.review) {
      const edited = activeChoices.filter(
        (c) => related(c) && c.evidence?.length,
      )
      const targets = task.sources.map((source) => source.applicationId)
      const next: Choice[] = [
        ...activeChoices.filter(
          (c) => c.applicationId !== s.applicationId || c.code !== task.code,
        ),
        {
          applicationId: s.applicationId,
          code: task.code,
          intent: s.intent,
          ...previous,
          ...patch,
        },
      ]
      if (patch.splitReason === null) {
        const own = next.find(
          (c) => c.applicationId === s.applicationId && c.code === task.code,
        )
        if (!own?.evidence?.length) {
          editor.review([
            {
              label: tr('Gộp và giữ bằng chứng', 'Merge and keep evidence'),
              choices: next,
            },
          ])
          return
        }
        const without = next.map((c) =>
          c === own ? { ...c, evidence: undefined } : c,
        )
        editor.review([
          {
            label:
              tr('Giữ bằng chứng của ', 'Keep evidence from ') +
              origin(s.applicationId),
            choices: without,
            merge: own,
          },
          {
            label: tr(
              'Giữ định mức của nhóm đích',
              'Keep destination evidence',
            ),
            choices: without,
          },
        ])
        return
      }
      const clear = next.map((c) =>
        related(c) ? { ...c, evidence: undefined } : c,
      )
      const options = edited.flatMap((c) =>
        (patch.splitReason ? targets : [c.applicationId]).map((id) => {
          const rows = [...clear]
          const index = rows.findIndex(
            (x) => x.code === task.code && x.applicationId === id,
          )
          if (index < 0)
            rows.push({
              applicationId: id,
              code: task.code,
              intent: 'DEFAULT',
              evidence: c.evidence,
            })
          else rows[index] = { ...rows[index], evidence: c.evidence }
          return {
            label: patch.splitReason
              ? tr('Giao bằng chứng cho ', 'Allocate evidence to ') + origin(id)
              : tr('Giữ bằng chứng của ', 'Keep evidence from ') +
                origin(c.applicationId),
            choices: rows,
          }
        }),
      )
      editor.review([
        ...options,
        {
          label: tr('Dùng định mức mặc định', 'Use default evidence'),
          choices: clear,
        },
      ])
      return
    }
    if (
      changingSources &&
      activeChoices.some((c) => related(c) && c.evidence?.length) &&
      !(await askOrder(
        tr('Thay đổi nguồn', 'Change sources'),
        tr(
          'Thay đổi nguồn sẽ đặt lại bằng chứng thử của công việc này. Tiếp tục?',
          'Changing sources resets the evidence preview for this task. Continue?',
        ),
      ))
    )
      return
    const rest = activeChoices
      .map((c) =>
        changingSources && related(c) ? { ...c, evidence: undefined } : c,
      )
      .filter(
        (c) => c.applicationId !== s.applicationId || c.code !== task.code,
      )
    void preview([
      ...rest,
      {
        applicationId: s.applicationId,
        code: task.code,
        ...previous,
        evidence: changingSources ? undefined : previous?.evidence,
        intent: previous?.intent ?? s.intent,
        splitReason: previous ? previous.splitReason : s.splitReason,
        ...patch,
      },
    ])
  }
  function evidence(task: Task) {
    const owner =
      task.sources.find((s) =>
        activeChoices.some(
          (c) =>
            c.code === task.code &&
            c.applicationId === s.applicationId &&
            c.evidence?.length,
        ),
      ) ?? task.sources.find((s) => s.selected)
    if (!owner || !task.evidence?.groups.length) return null
    const edits =
      activeChoices.find(
        (c) => c.code === task.code && c.applicationId === owner.applicationId,
      )?.evidence ?? []
    return (
      <EvidenceEditor
        key={JSON.stringify([
          epoch,
          editor ? version : edits,
          task.sources.map((x) => [x.applicationId, x.selected]),
        ])}
        plan={task.evidence}
        autosave={!!editor}
        tr={tr}
        busy={busy}
        edits={edits}
        apply={(next) => update(task, owner, { evidence: next })}
      />
    )
  }
  const labels = outcomeLabels(tr)
  function origin(appId: string) {
    const a = body.serviceApplications.find((x) => x.applicationId === appId)
    return [
      body.objects.find((x) => x.id === a?.objectId)?.name,
      a?.serviceId ? serviceName(a.serviceId) : tr('Khác', 'Custom'),
    ].join(' · ')
  }
  if (editor)
    return (
      <>
        <ChecklistBoard
          bulkAction={
            bulk &&
            editor.bulk && (
              <ChecklistBulkPanel key={version} {...editor.bulk} tr={tr} />
            )
          }
          {...editor}
          draftId={id}
          body={body}
          tr={tr}
          serviceName={serviceName}
          update={update}
          evidence={evidence}
          busy={busy}
          labels={labels}
        />
      </>
    )
  if (upgrade && writable)
    return (
      <Button type="primary" onClick={() => upgrade([])}>
        {tr('Chọn hạng mục', 'Choose items')}
      </Button>
    )
  return (
    <section aria-busy={busy}>
      <Button
        disabled={busy}
        loading={loading}
        onClick={() => void preview([])}
      >
        {data
          ? editor
            ? tr('Đặt lại mặc định', 'Reset defaults')
            : tr('Đặt lại lựa chọn thử', 'Reset preview')
          : tr('Xem trước hạng mục', 'Preview items')}
      </Button>
      {failed && (
        <Alert
          type="warning"
          message={tr(
            'Không thể cập nhật. Hãy kiểm tra dịch vụ và thử lại.',
            'Could not update. Check services and reload the draft.',
          )}
        />
      )}
      {data && (
        <>
          {!editor && (
            <p>
              {tr(
                'Chỉ xem trước. Lựa chọn thử chưa được lưu vào đơn.',
                'Preview only. Changes are not saved to your order.',
              )}
            </p>
          )}
          {data.order && (
            <Totals
              label={tr('Tổng đơn', 'Order total')}
              summary={data.order}
              tr={tr}
            />
          )}
          {data.uncovered.map((id) => (
            <Alert
              key={id}
              type="warning"
              message={
                origin(id) +
                tr(' cần ít nhất một công việc.', ' needs at least one task.')
              }
            />
          ))}
          {data.advice.map((id) => (
            <p key={id}>
              {origin(id)} · {labels.CONSULT}
            </p>
          ))}
          {body.objects.map((o) => {
            const tasks = data.tasks.filter((x) => x.objectId === o.id)
            if (!tasks.length) return null
            return (
              <section key={o.id}>
                {data.objects?.[o.id] && (
                  <Totals
                    label={tr('Tổng đối tượng', 'Object total')}
                    summary={data.objects[o.id]}
                    tr={tr}
                  />
                )}
                <h4>
                  {o.name} ·{' '}
                  {
                    tasks.filter((x) => x.sources.some((s) => s.selected))
                      .length
                  }
                  /{tasks.length}
                </h4>
                {tasks.map((task) => (
                  <article
                    key={task.code + task.sources[0].applicationId}
                    style={{
                      padding: '12px 0',
                      borderTop: '1px solid #dbe4f0',
                    }}
                  >
                    <strong>{tr(task.titleVi, task.titleEn)}</strong>{' '}
                    {!task.evidence?.groups.length && (
                      <Tag>
                        {task.media === 'IMAGE' ? tr('Ảnh', 'Photo') : 'Video'}
                      </Tag>
                    )}
                    {task.similar && (
                      <Tag color="orange">
                        {tr(
                          'Tương tự · đang giữ riêng',
                          'Similar · kept separate',
                        )}
                      </Tag>
                    )}
                    {task.sources.map((s) => (
                      <div key={s.applicationId}>
                        <Checkbox
                          disabled={
                            busy ||
                            s.outcome === 'REQUIRED' ||
                            s.outcome === 'CONSULT'
                          }
                          checked={
                            editor
                              ? {
                                  SELECTED: true,
                                  DESELECTED: false,
                                  DEFAULT: s.selected,
                                }[
                                  activeChoices.find(
                                    (c) =>
                                      c.applicationId === s.applicationId &&
                                      c.code === task.code,
                                  )?.intent ?? 'DEFAULT'
                                ]
                              : s.selected
                          }
                          onChange={(e) =>
                            update(task, s, {
                              intent: e.target.checked
                                ? 'SELECTED'
                                : 'DESELECTED',
                            })
                          }
                        >
                          {serviceName(s.serviceId)} · {labels[s.outcome]}
                          {s.conditional &&
                            tr(
                              ' theo điều kiện đối tượng',
                              ' by object condition',
                            )}
                        </Checkbox>
                        {s.splitReason ? (
                          <Button
                            type="link"
                            disabled={busy}
                            onClick={() =>
                              update(task, s, { splitReason: null })
                            }
                          >
                            {tr('Bỏ tách', 'Undo split')} · {s.splitReason}
                          </Button>
                        ) : (
                          task.sources.length > 1 && (
                            <Button
                              type="link"
                              disabled={busy}
                              onClick={() => {
                                const reason = window
                                  .prompt(
                                    tr(
                                      'Lý do tách công việc (tối đa 500 ký tự)',
                                      'Reason for splitting (max 500 characters)',
                                    ),
                                  )
                                  ?.trim()
                                if (reason && reason.length <= 500)
                                  update(task, s, { splitReason: reason })
                              }}
                            >
                              {tr('Tách riêng', 'Split')}
                            </Button>
                          )
                        )}
                      </div>
                    ))}
                    {evidence(task)}
                  </article>
                ))}
              </section>
            )
          })}
        </>
      )}
    </section>
  )
}
