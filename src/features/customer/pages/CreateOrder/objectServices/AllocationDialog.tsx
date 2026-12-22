import { useEffect, useState } from 'react'
import { Alert, Modal } from 'antd'
import {
  api,
  type Draft,
  type Item,
  type BodyV2,
  type Tr,
} from '../objects/draft'
import { coversPoint } from './pointCoverage'
import { allocate, allocations } from './scopeAllocation'
import type { ServiceOptions } from './contract'

export function AllocationDialog({
  body,
  items,
  saved,
  tr,
  cancel,
  accept,
}: {
  body: BodyV2
  items: Item[]
  saved: Draft
  tr: Tr
  cancel: () => void
  accept: (body: BodyV2) => void
}) {
  const [choices, set] = useState<Record<string, string>>({})
  const [options, load] = useState<ServiceOptions>()
  const [failed, fail] = useState(false)
  useEffect(() => {
    const c = new AbortController()
    api
      .serviceOptions(saved.id, saved.version, c.signal)
      .then((o) => {
        if (!c.signal.aborted) load(o)
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true)
      })
    return () => c.abort()
  }, [saved.id, saved.version])
  const rows = allocations(body, items).filter((r) => r.targets.length)
  const complete = rows.every((r) => choices[r.app.applicationId])
  const proposed = complete ? allocate(body, items, choices) : null
  const keys =
    proposed?.serviceApplications.map((a) =>
      [a.objectId, a.sourceType, a.serviceId ?? a.customRequestId].join('/'),
    ) ?? []
  const duplicate = new Set(keys).size !== keys.length
  return (
    <Modal
      open
      title={tr('Phân bổ dịch vụ', 'Assign services')}
      okText={tr('Xem trước', 'Preview')}
      cancelText={tr('Hủy', 'Cancel')}
      onCancel={cancel}
      maskClosable={false}
      okButtonProps={{ disabled: !complete || duplicate }}
      onOk={() => {
        if (proposed && !duplicate) accept(proposed)
      }}
    >
      <div className="osp-content">
        {failed && (
          <Alert
            type="warning"
            message={tr(
              'Chưa tải được tên dịch vụ. Kiểm tra mã trước khi phân bổ.',
              'Service names unavailable. Check the identifiers before assigning.',
            )}
          />
        )}
        <p>
          {tr(
            'Mỗi lượt chỉ chuyển đến một đích. Giữ đầu ra, ảnh và điểm của lượt. Cần nhập lại lý do theo phạm vi mới.',
            'Move each selection to one target. Outputs, photos and points follow it. Re-enter reasons for the new scope.',
          )}
        </p>
        {rows.map(({ parent, app, targets }) => {
          const id = app.applicationId
          const profile = options?.services.find((s) => s.id === app.serviceId)
          const name = profile
            ? tr(profile.nameVi, profile.nameEn)
            : (body.customServiceRequests.find(
                (r) => r.requestId === app.customRequestId,
              )?.name ?? app.serviceId)
          return (
            <section className="osp-card" key={id}>
              <label>
                {parent.name} · {name}
                <select
                  style={{ width: '100%', padding: 8 }}
                  value={choices[id] ?? ''}
                  onChange={(e) => set({ ...choices, [id]: e.target.value })}
                >
                  <option value="" disabled>
                    {tr('Chọn đích', 'Choose target')}
                  </option>
                  {targets.map((t) => (
                    <option value={t.id} key={t.id}>
                      {t.name}
                    </option>
                  ))}
                  <option value="remove">
                    {tr('Gỡ lượt dịch vụ', 'Remove selection')}
                  </option>
                </select>
              </label>
              {app.focusPoints.map((p, i) => {
                const hits = targets.filter((t) =>
                  coversPoint(t.geometry ?? body.area.coverageArea, p),
                )
                return (
                  <small key={p.id}>
                    {tr('Điểm', 'Point')} {i + 1} · {p.description} ·{' '}
                    {hits.length > 1 &&
                      tr(
                        'Trên ranh chia, hãy chọn một đích · ',
                        'Shared boundary, choose one target · ',
                      )}
                    {hits.map((t) => t.name).join(', ') ||
                      tr('Ngoài phạm vi', 'Outside scope')}
                    {choices[id] &&
                      choices[id] !== 'remove' &&
                      !hits.some((t) => t.id === choices[id]) &&
                      tr(
                        ' · Cần di chuyển hoặc gỡ điểm',
                        ' · Move or remove point',
                      )}
                  </small>
                )
              })}
            </section>
          )
        })}
        {duplicate && (
          <Alert
            type="warning"
            message={tr(
              'Trùng dịch vụ trên cùng đích. Chọn một lượt để giữ.',
              'Duplicate selection on one target. Choose one to keep.',
            )}
          />
        )}
      </div>
    </Modal>
  )
}
