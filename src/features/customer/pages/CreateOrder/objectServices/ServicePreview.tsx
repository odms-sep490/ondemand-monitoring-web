import { ServiceChecks } from './ServiceChecks'
import { ArrowRightOutlined, DownOutlined } from '@ant-design/icons'
import { exampleFor } from '../objects/objectExamples'
import { ServiceIllustration } from './ServiceIllustration'
import './ServicePreview.css'
import { useEffect, useState } from 'react'
import { Alert, Button, Spin } from 'antd'
import { api, type BodyV2, type Draft, type Tr } from '../objects/draft'
import { serviceLabel, type ServiceOptions } from './contract'
import { adaptServices } from './serviceDraft'

type Info = { type?: string; area?: string }

export function ConfirmedObject({
  item,
  info,
  tr,
}: {
  item: Draft['body']['objects'][number]
  info?: Info
  tr: Tr
}) {
  const { Icon } = exampleFor(item.typeCode, tr)
  const type = info?.type?.trim()
  const name = item.name.trim()
  const base = name.replace(/\s+\d+$/, '').trim()
  const showType =
    type && type.localeCompare(base, undefined, { sensitivity: 'accent' }) !== 0
  return (
    <span className="oc-object">
      <Icon aria-hidden="true" />
      <span>
        <strong>{name || type || item.typeCode}</strong>
        {(info?.area || (showType && name)) && (
          <small>
            {[showType && name && type, info?.area].filter(Boolean).join(' · ')}
          </small>
        )}
      </span>
    </span>
  )
}

export function ServicePreview({
  draft,
  tr,
  change,
  canWrite,
  info,
}: {
  info?: Record<string, Info>
  draft: Draft
  tr: Tr
  change: (body: BodyV2) => void
  canWrite: boolean
}) {
  const [options, set] = useState<ServiceOptions>()
  const [failed, fail] = useState(false)
  const [retry, reload] = useState(0)
  useEffect(() => {
    if (options) return
    const controller = new AbortController()
    api
      .serviceOptions(draft.id, draft.version, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          adaptServices(draft, result)
          set(result)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true)
      })
    return () => controller.abort()
  }, [options, draft, retry])
  const fallback = (
    <div className="oc-list">
      {draft.body.objects.map((item) => (
        <ConfirmedObject
          key={item.id}
          item={item}
          info={info?.[item.id]}
          tr={tr}
        />
      ))}
    </div>
  )
  if (failed)
    return (
      <>
        {' '}
        {fallback}
        <Alert
          type="warning"
          message={tr(
            'Chưa tải được dịch vụ. Vui lòng thử lại.',
            'Could not load services. Check the draft version and retry.',
          )}
          action={
            <Button
              onClick={() => {
                fail(false)
                reload((n) => n + 1)
              }}
            >
              {tr('Thử lại', 'Retry')}
            </Button>
          }
        />
      </>
    )
  if (!options)
    return (
      <>
        {fallback}
        <Spin size="small" />
      </>
    )
  const next = adaptServices(draft, options)
  const current = next.serviceConfigVersion === options.serviceConfigVersion
  const interactive = canWrite && options.writable
  const hasReview = draft.body.objects.some((item) =>
    options.byType[item.typeCode]?.some(
      (row) => row.compatibility === 'REVIEW_REQUIRED',
    ),
  )
  const groups = {
    RECOMMENDED: tr('được đề xuất', 'recommended'),
    AVAILABLE: tr('khác có thể chọn', 'also available'),
    REVIEW_REQUIRED: tr('cần quản lý xem xét', 'requiring manager review'),
  }
  return (
    <section className="oc-preview">
      <div className="oc-list">
        {draft.body.objects.map((item) => {
          const rows = options.byType[item.typeCode] ?? []
          const selected = next.serviceApplications.filter(
            (a) => a.objectId === item.id,
          )
          const issues = [
            ...options.validation.blockingIssues,
            ...options.validation.warnings,
          ].filter((issue) => issue.objectId === item.id)
          return (
            <div key={item.id} className="oc-row">
              <div className="oc-line">
                <ConfirmedObject item={item} info={info?.[item.id]} tr={tr} />
                <span className="oc-tags">
                  {selected.length > 0 && (
                    <span className="oc-chosen">
                      {tr('Đã chọn', 'Selected')} {selected.length}{' '}
                      {tr(
                        'dịch vụ',
                        selected.length === 1 ? 'service' : 'services',
                      )}
                    </span>
                  )}
                  {(
                    ['RECOMMENDED', 'AVAILABLE', 'REVIEW_REQUIRED'] as const
                  ).map((kind) => {
                    const count = rows.filter(
                      (row) => row.compatibility === kind,
                    ).length
                    return count > 0 ? (
                      <span key={kind} data-kind={kind}>
                        <b>{count}</b>{' '}
                        {tr('dịch vụ', count === 1 ? 'service' : 'services')}{' '}
                        {groups[kind]}
                      </span>
                    ) : null
                  })}
                </span>
              </div>
              {!interactive && (
                <div className="oc-services">
                  {issues.map((issue, i) => (
                    <p key={i}>{serviceLabel(issue.code, tr)}</p>
                  ))}
                  {selected
                    .filter((a) => a.sourceType === 'CUSTOM')
                    .map((a) => (
                      <p key={a.applicationId}>
                        {tr('Yêu cầu riêng', 'Custom request')} ·{' '}
                        {
                          next.customServiceRequests.find(
                            (r) => r.requestId === a.customRequestId,
                          )?.name
                        }
                      </p>
                    ))}
                  {!rows.length && (
                    <p>
                      {tr(
                        'Chưa có dịch vụ phù hợp đang hoạt động.',
                        'No matching active services yet.',
                      )}
                    </p>
                  )}
                  {rows.map((row) => {
                    const p = options.services.find(
                      (v) => v.id === row.serviceId,
                    )
                    if (!p) return null
                    return (
                      <details key={p.id} className="oc-service">
                        <summary>
                          <ServiceIllustration code={p.code} tr={tr} />
                          <strong>{tr(p.nameVi, p.nameEn)}</strong>
                          <span>{serviceLabel(row.compatibility, tr)}</span>
                          {selected.some((a) => a.serviceId === p.id) && (
                            <strong>{tr('Đã chọn', 'Selected')}</strong>
                          )}
                          <DownOutlined aria-hidden="true" />
                        </summary>
                        <div>
                          <p>{tr(p.descriptionVi, p.descriptionEn)}</p>
                          <p>{tr(row.guidanceVi, row.guidanceEn)}</p>
                          <p>
                            {tr('Bàn giao', 'Deliverables')} ·{' '}
                            {p.outputs.map((o) => o.name).join(', ')}
                          </p>
                          <ServiceChecks
                            service={p}
                            objectId={item.id}
                            tr={tr}
                          />
                        </div>
                      </details>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
      {!current && (
        <Alert
          type="warning"
          message={tr(
            'Cấu hình dịch vụ đã thay đổi. Hãy kiểm tra lại các lựa chọn trước khi lưu.',
            'Service configuration changed. Review your selections before saving.',
          )}
          action={
            canWrite && options.writable ? (
              <Button
                onClick={() =>
                  change({
                    ...next,
                    step: 'SERVICES',
                    serviceConfigVersion: options.serviceConfigVersion,
                  })
                }
              >
                {tr('Kiểm tra lại', 'Revalidate')}
              </Button>
            ) : undefined
          }
        />
      )}
      {canWrite &&
        options.writable &&
        (draft.body.schemaVersion !== 2 || current) && (
          <div className="oc-actions">
            <span>
              {tr(
                'Hệ thống đề xuất dịch vụ theo loại đối tượng.',
                'Recommendations are based on the object type.',
              )}
              {hasReview &&
                ' ' +
                  tr(
                    'Bạn vẫn có thể chọn dịch vụ cần xem xét. Hãy nêu lý do ở bước tiếp theo để quản lý đánh giá mức độ phù hợp.',
                    'You can still select services requiring review. Explain your needs in the next step so a manager can assess suitability.',
                  )}
            </span>
            <Button
              type="primary"
              onClick={() => change({ ...next, step: 'SERVICES' })}
            >
              {draft.body.schemaVersion === 2
                ? tr('Tiếp tục chọn dịch vụ', 'Resume service selection')
                : tr('Chọn dịch vụ', 'Choose services')}
              <ArrowRightOutlined aria-hidden="true" />
            </Button>
          </div>
        )}
    </section>
  )
}
