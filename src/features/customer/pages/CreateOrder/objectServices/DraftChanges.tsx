import { Alert, Button, Modal } from 'antd'
import type { BulkCommand } from './BulkPanel'
import { UndoOutlined } from '@ant-design/icons'
import { serviceTitle } from './selection'
import { useRef, useCallback, useEffect, useState } from 'react'
import { ApiError, apiRequest } from '../../../../../shared/api/httpClient'
import type { BodyV2, Draft, Tr } from '../objects/draft'
import {
  serviceLabel,
  type ServiceOptions,
  type ValidationResult,
} from './contract'

type Delta = { kept: number; added: number; changed: number; removed: number }
export type Impact = {
  canApply: boolean
  version: number
  operationType: string
  confirmation: string
  expiresAt?: string
  baseVersion?: number
  editedSince: boolean
  replacing: boolean
  objects: Delta
  applications: Delta
  requests: Delta
  photos: Delta
  points: Delta
  outputLinksRemoved: number
  photoLinksRemoved: number
  edits: {
    objectName: string
    field: string
    before: string | null
    after: string | null
  }[]
  reasonsRemoved: number
  targets: string[]
  totalApplications: number
  totalPhotos: number
  validation: ValidationResult
}

const root = (id: string) => '/api/order-drafts/' + id
export function needsPreview(old: BodyV2, next: BodyV2) {
  const loses = (a: string[], b: string[]) => a.some((id) => !b.includes(id))
  return (
    JSON.stringify(old.area.coverageArea.coordinates) !==
      JSON.stringify(next.area.coverageArea.coordinates) ||
    old.objects.some((o) => {
      const n = next.objects.find((x) => x.id === o.id)
      return (
        !n ||
        n.typeCode !== o.typeCode ||
        JSON.stringify(n.geometry?.coordinates) !==
          JSON.stringify(o.geometry?.coordinates) ||
        loses(o.referenceIds ?? [], n.referenceIds ?? [])
      )
    }) ||
    old.customServiceRequests.some((r) => {
      const n = next.customServiceRequests.find(
        (x) => x.requestId === r.requestId,
      )
      return !n || loses(r.referenceIds, n.referenceIds)
    }) ||
    next.serviceApplications.length > old.serviceApplications.length + 1 ||
    old.serviceApplications.some((a) => {
      const n = next.serviceApplications.find(
        (x) => x.applicationId === a.applicationId,
      )
      return (
        !n ||
        loses(a.outputIds, n.outputIds) ||
        loses(a.referenceIds, n.referenceIds) ||
        loses(
          a.focusPoints.map((x) => x.id),
          n.focusPoints.map((x) => x.id),
        )
      )
    })
  )
}

type ServiceChange = { object: string; removed: string[]; remaining: string[] }
function describeChange(
  saved: Draft,
  body: BodyV2,
  services: ServiceOptions['services'],
  tr: Tr,
): ServiceChange | undefined {
  const before = saved.body
  if (before.schemaVersion !== 2) return
  const removed = before.serviceApplications.filter(
    (a) =>
      !body.serviceApplications.some(
        (b) => b.applicationId === a.applicationId,
      ),
  )
  const object = body.objects.find((o) => o.id === removed[0]?.objectId)
  if (!object || removed.some((a) => a.objectId !== object.id)) return
  return {
    object: object.name,
    removed: removed.map((a) => serviceTitle(a, before, services, tr)),
    remaining: body.serviceApplications
      .filter((a) => a.objectId === object.id)
      .map((a) => serviceTitle(a, body, services, tr)),
  }
}

export function ChangeSummary({
  info,
  tr,
  change,
}: {
  info: Impact
  tr: Tr
  change?: ServiceChange
}) {
  const rows: [string, Delta][] = [
    [tr('Đối tượng', 'Objects'), info.objects],
    [tr('Lượt dịch vụ', 'Selections'), info.applications],
    [tr('Yêu cầu riêng', 'Requests'), info.requests],
    [tr('Ảnh riêng biệt', 'Unique photos'), info.photos],
    [tr('Điểm quan tâm', 'Focus points'), info.points],
  ]
  return (
    <div className="osp-content">
      {change && (
        <section className="osp-change">
          <strong>{change.object}</strong>
          <div>
            <span>{tr('Dịch vụ sẽ gỡ', 'Service to remove')}</span>
            <b>{change.removed.join(' · ')}</b>
          </div>
          {change.remaining.length ? (
            <div>
              <span>
                {info.applications.added
                  ? tr('Dịch vụ thay thế', 'Replacement service')
                  : tr('Dịch vụ còn lại', 'Remaining services')}
              </span>
              <b>{change.remaining.join(' · ')}</b>
            </div>
          ) : (
            <p>
              {tr(
                'Bạn cần chọn dịch vụ khác cho',
                'Choose another service for',
              )}{' '}
              <b>{change.object}</b>{' '}
              {tr('trước khi chọn checklist.', 'before choosing a checklist.')}
            </p>
          )}
          {change.remaining.length > 1 && (
            <p>
              {tr(
                'Hãy giữ lại một dịch vụ chính cho đối tượng này.',
                'Keep one primary service for this object.',
              )}
            </p>
          )}
          {info.requests.removed > 0 && (
            <p>
              {tr(
                'Nội dung yêu cầu riêng của dịch vụ bị gỡ cũng sẽ bị xóa.',
                'The removed custom service request will also be deleted.',
              )}
            </p>
          )}
        </section>
      )}
      {info.editedSince && (
        <Alert
          type="warning"
          message={tr(
            'Bạn đã sửa tiếp sau thao tác này. Khôi phục sẽ thay thế cả những chỉnh sửa đó.',
            'Restoring also replaces edits made after this change.',
          )}
        />
      )}
      {info.replacing && (
        <Alert
          type="warning"
          message={tr(
            'Sau khi áp dụng, bạn chỉ có thể hoàn tác thay đổi mới nhất.',
            'Only the latest change can be undone.',
          )}
        />
      )}
      {info.operationType === 'RESTORE' && info.expiresAt && (
        <p>
          {tr('Khôi phục phiên bản', 'Restore version')} {info.baseVersion} ·{' '}
          {tr('Hết hạn', 'Expires')}{' '}
          {new Date(info.expiresAt).toLocaleString(tr('vi-VN', 'en-US'))}
        </p>
      )}
      {!change && !!info.targets.length && (
        <strong>{info.targets.join(' · ')}</strong>
      )}
      <div className="osp-deltas">
        {rows
          .filter(
            ([, d]) =>
              !change || (d !== info.applications && d !== info.requests),
          )
          .map(([label, d]) =>
            d.removed || d.changed || d.added ? (
              <div key={label}>
                <strong>{label}</strong>
                {!!d.added && (
                  <span>
                    {tr('Thêm', 'Add')} {d.added}
                  </span>
                )}
                {!!d.changed && (
                  <span>
                    {tr('Sửa', 'Edit')} {d.changed}
                  </span>
                )}
                {!!d.removed && (
                  <span className="osp-loss">
                    {tr('Gỡ', 'Remove')} {d.removed}
                  </span>
                )}
              </div>
            ) : null,
          )}
      </div>
      {info.edits?.length > 0 && (
        <details>
          <summary>
            {tr('So sánh nội dung', 'Compare details')} ({info.edits.length})
          </summary>
          <div style={{ maxHeight: 240, overflow: 'auto' }}>
            {info.edits.map((e, i) => {
              const fields: Record<string, string> = {
                object: tr('Tên đối tượng', 'Object name'),
                allocation: tr('Chuyển dịch vụ', 'Reassign service'),
                request: tr('Yêu cầu', 'Request'),
                address: tr('Địa chỉ', 'Address'),
                purpose: tr('Mục đích', 'Purpose'),
                focus: tr('Vị trí', 'Focus area'),
                description: tr('Mô tả', 'Description'),
                notes: tr('Ghi chú', 'Notes'),
                reason: tr('Lý do', 'Reason'),
                result: tr('Kết quả', 'Result'),
              }
              return (
                <p key={i}>
                  <strong>
                    {[e.objectName, fields[e.field]]
                      .filter(Boolean)
                      .join(' · ')}
                  </strong>
                  <br />
                  <del>{e.before || '—'}</del> → {e.after || '—'}
                </p>
              )
            })}
          </div>
        </details>
      )}
      {!!(
        info.outputLinksRemoved ||
        info.reasonsRemoved ||
        info.photoLinksRemoved
      ) && (
        <p>
          {tr('Liên kết ảnh bị gỡ', 'Photo links removed')}{' '}
          {info.photoLinksRemoved ?? 0} ·{' '}
          {tr('Đầu ra bị gỡ', 'Outputs removed')} {info.outputLinksRemoved} ·{' '}
          {tr('Lý do kết hợp bị gỡ', 'Pair reasons removed')}{' '}
          {info.reasonsRemoved}
        </p>
      )}
      {!change && (info.totalApplications > 0 || info.totalPhotos > 0) && (
        <p>
          {tr('Sau thay đổi', 'After change')} · {info.totalApplications}{' '}
          {tr('lượt dịch vụ', 'selections')} · {info.totalPhotos}{' '}
          {tr('ảnh', 'photos')}
        </p>
      )}
      {[
        ...new Set(
          [...info.validation.blockingIssues, ...info.validation.warnings].map(
            (i) => i.code,
          ),
        ),
      ]
        .filter((code) => !change || code !== 'SERVICE_REQUIRED')
        .map((code) => (
          <Alert
            key={code}
            type="warning"
            message={
              code === 'SERVICE_REQUIRED'
                ? tr(
                    'Mỗi đối tượng cần một dịch vụ chính để sang bước checklist.',
                    'Select one primary service per object before continuing.',
                  )
                : serviceLabel(code, tr)
            }
          />
        ))}
    </div>
  )
}

export async function applyChange(
  id: string,
  info: Impact,
  body?: BodyV2,
  convertId?: string,
  bulk?: BulkCommand,
) {
  const payload = {
    version: info.version,
    operation: bulk ? 'BULK' : body ? 'CHANGE' : 'RESTORE',
    bulk,
    operationId: crypto.randomUUID(),
    body,
    convertId,
    confirmation: info.confirmation,
  }
  const send = () =>
    apiRequest<Draft>(root(id) + '/changes/apply', {
      method: 'POST',
      body: payload,
    })
  try {
    return await send()
  } catch (e) {
    if (!(e instanceof ApiError) || (e.status !== undefined && e.status < 500))
      throw e
    return send()
  }
}

const recovery = (id: string) =>
  apiRequest<Impact | null>(root(id) + '/recovery')

export function useDraftChanges(tr: Tr, id?: string) {
  const [available, setAvailable] = useState(false)
  const [generation, refresh] = useState(0)
  const refreshUndo = useCallback(() => {
    setAvailable(false)
    refresh((n) => n + 1)
  }, [])
  // Only check on entry and after operations that replace the saved point.
  useEffect(() => {
    if (!id) return
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    void recovery(id)
      .then((info) => {
        if (!live || !info?.canApply) return
        const remaining = info.expiresAt
          ? Date.parse(info.expiresAt) - Date.now()
          : 86400000
        if (!(remaining > 0)) return
        setAvailable(true)
        timer = setTimeout(() => setAvailable(false), remaining)
      })
      .catch(() => {
        if (live) setAvailable(false)
      })
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [id, generation])

  const catalog = useRef<ServiceOptions['services']>([])
  const rememberServices = useCallback(
    (services: ServiceOptions['services']) => {
      catalog.current = services
    },
    [],
  )
  const [dialog, show] = useState<{
    info: Impact
    change?: ServiceChange
    resolve: (confirmed: boolean) => void
  }>()
  const finish = (value: boolean) => {
    dialog?.resolve(value)
    show(undefined)
  }
  const restoring = dialog?.info.operationType === 'RESTORE'
  const removing = dialog?.info.operationType === 'REMOVE_SERVICE'
  const replacing = removing && dialog.info.applications.added > 0
  const context = dialog && (
    <Modal
      open
      width={600}
      maskClosable={false}
      okButtonProps={{
        danger: removing && !replacing,
        disabled: dialog.info.canApply === false,
      }}
      title={
        restoring
          ? tr('Hoàn tác thay đổi', 'Restore draft')
          : replacing
            ? tr('Đổi dịch vụ chính?', 'Switch primary service?')
            : removing
              ? tr('Gỡ dịch vụ đã chọn?', 'Remove selected service?')
              : tr('Xem trước thay đổi', 'Review changes')
      }
      okText={
        restoring
          ? tr('Khôi phục', 'Restore')
          : replacing
            ? tr('Đổi dịch vụ', 'Switch service')
            : removing
              ? tr('Gỡ dịch vụ', 'Remove service')
              : tr('Áp dụng', 'Apply')
      }
      cancelText={tr('Hủy', 'Cancel')}
      onCancel={() => finish(false)}
      onOk={() => finish(true)}
    >
      {dialog.info.canApply === false && (
        <Alert
          type="error"
          message={tr(
            'Cần xử lý lỗi trước khi áp dụng.',
            'Resolve the errors before applying.',
          )}
        />
      )}
      <ChangeSummary info={dialog.info} tr={tr} change={dialog.change} />
    </Modal>
  )
  const [pending, setPending] = useState(false)
  const review = useCallback(
    async (saved: Draft, body?: BodyV2, convertId?: string) => {
      setPending(true)
      try {
        const info = body
          ? await apiRequest<Impact>(root(saved.id) + '/changes/preview', {
              method: 'POST',
              body: {
                version: saved.version,
                operation: 'CHANGE',
                body,
                convertId,
              },
            })
          : await recovery(saved.id)
        if (!info || (!body && !info.canApply)) {
          setAvailable(false)
          return null
        }
        if (info.version !== saved.version)
          throw new ApiError(tr('Nháp đã thay đổi', 'Draft changed'), {
            path: root(saved.id),
            method: 'GET',
            status: 409,
          })
        const confirmed = await new Promise<boolean>((resolve) =>
          show({
            info,
            resolve,
            change:
              body && info.operationType === 'REMOVE_SERVICE'
                ? describeChange(saved, body, catalog.current, tr)
                : undefined,
          }),
        )
        if (!confirmed) return null
        const result = await applyChange(saved.id, info, body, convertId)
        refreshUndo()
        return result
      } finally {
        setPending(false)
      }
    },
    [tr, refreshUndo],
  )
  return {
    rememberServices,
    review,
    pending,
    context,
    available: !!id && available,
    refreshUndo,
  }
}

export function UndoButton({
  disabled,
  short,
  onClick,
  tr,
}: {
  disabled: boolean
  short?: boolean
  onClick: () => void
  tr: Tr
}) {
  return (
    <Button
      type="text"
      icon={<UndoOutlined aria-hidden="true" />}
      disabled={disabled}
      onClick={onClick}
    >
      {short ? tr('Hoàn tác', 'Undo') : tr('Hoàn tác thay đổi', 'Undo changes')}
    </Button>
  )
}
