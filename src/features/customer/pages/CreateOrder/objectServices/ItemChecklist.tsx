import { RequestPanel, type Original } from '../objectChecklists/RequestPanel'
import { PhotoPanel, type Photo } from '../objectChecklists/PhotoPanel'
import { useEffect, useState, useRef } from 'react'
import { Alert, Button, Spin } from 'antd'
import { ArrowLeftOutlined } from '@ant-design/icons'
import { apiRequest } from '../../../../../shared/api/httpClient'
import type { BodyV2, Tr } from '../objects/draft'
import {
  ChecklistPreview,
  type Choice,
  type Result,
} from '../objectChecklists/ChecklistPreview'
import type { Application } from './contract'

export type ItemExtras = { requests?: Original[]; photos?: Photo[] }

export function ItemChecklist({
  id,
  version,
  body,
  app,
  tr,
  initial,
  extras,
  allowPhotos,
  others,
  serviceName,
  back,
  save,
  finishLabel,
  disabled,
}: {
  id: string
  version: number
  body: BodyV2
  app: Application
  tr: Tr
  initial: Choice[]
  extras?: ItemExtras
  allowPhotos: boolean
  others: ItemExtras
  serviceName: (id: string) => string
  back: () => void
  save: (choices: Choice[], finish: boolean, extras: ItemExtras) => void
  finishLabel: string
  disabled: boolean
}) {
  const item = body.objects.find((o) => o.id === app.objectId)!
  const [choices, set] = useState(initial)
  const [requests, setRequests] = useState<Original[]>(extras?.requests ?? [])
  const [photos, setPhotos] = useState<Photo[]>(extras?.photos ?? [])
  const [result, show] = useState<Result>()
  const [error, fail] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [busy, wait] = useState(true)
  const [attempt, retry] = useState(0)
  const head = useRef<HTMLDivElement>(null)
  const url =
    '/api/order-drafts/' +
    encodeURIComponent(id) +
    '/objects/' +
    encodeURIComponent(item.id) +
    '/checklists/preview'
  useEffect(() => {
    head.current?.scrollIntoView?.({ block: 'start' })
  }, [])
  useEffect(() => {
    const c = new AbortController()
    wait(true)
    fail(false)
    apiRequest<Result>(url, {
      method: 'POST',
      body: { version, choices, ...(requests.length ? { requests } : {}) },
      signal: c.signal,
    })
      .then((r) => {
        if (!c.signal.aborted) show(r)
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true)
      })
      .finally(() => {
        if (!c.signal.aborted) wait(false)
      })
    return () => c.abort()
  }, [url, version, choices, requests, attempt])
  const name = app.serviceId ? serviceName(app.serviceId) : ''
  const scope = result && {
    ...body,
    objects: [item],
    serviceApplications: [app],
    preview: result,
    serviceNames: app.serviceId
      ? { [app.serviceId]: { vi: name, en: name } }
      : {},
    checklistRequests: requests.map((original) => ({ original })),
    checklistPhotos: photos,
  }
  return (
    <div ref={head} className="osp-item-page">
      <div className="od-bar">
        <Button
          icon={<ArrowLeftOutlined />}
          onClick={back}
          disabled={disabled || uploading}
        >
          {tr('Quay lại dịch vụ', 'Back to service')}
        </Button>
        <strong>
          {tr('Đối tượng', 'Object')} {body.objects.indexOf(item) + 1}/
          {body.objects.length} · {tr('Chọn checklist', 'Choose checklist')}
        </strong>
      </div>
      {scope && (
        <>
          <RequestPanel
            body={scope}
            tr={tr}
            disabled={disabled || busy}
            scope={{
              objectId: item.id,
              applicationId: app.applicationId,
              otherCount: others.requests?.length ?? 0,
              otherWork:
                others.requests?.filter((r) => r.kind === 'WORK').length ?? 0,
            }}
            save={(next) => {
              wait(true)
              setRequests(next)
              save(choices, false, { requests: next, photos })
            }}
          />
          {allowPhotos && requests.length > 0 && (
            <PhotoPanel
              uploading={setUploading}
              requestsOnly
              draftId={id}
              body={scope}
              tr={tr}
              disabled={disabled || busy}
              save={async (next) => {
                if (
                  next.length + (others.photos?.length ?? 0) > 30 ||
                  requests.some(
                    (r) =>
                      next.filter((p) =>
                        p.links.some((l) => l.requestId === r.requestId),
                      ).length > 3,
                  )
                )
                  throw new Error(
                    tr(
                      'Tối đa 3 ảnh mỗi yêu cầu và 30 ảnh cho đơn.',
                      'Up to 3 photos per request and 30 per order.',
                    ),
                  )
                setPhotos(next)
                save(choices, false, { requests, photos })
              }}
            />
          )}
        </>
      )}
      {error ? (
        <Alert
          type="error"
          message={tr(
            'Không tải được checklist. Hãy thử lại hoặc kiểm tra dịch vụ.',
            'Could not load checklist. Retry or review the service.',
          )}
          action={
            <Button onClick={() => retry(attempt + 1)}>
              {tr('Thử lại', 'Retry')}
            </Button>
          }
        />
      ) : !result ? (
        <Spin />
      ) : (
        <ChecklistPreview
          id={id}
          version={version}
          body={{ ...body, objects: [item], serviceApplications: [app] }}
          tr={tr}
          serviceName={serviceName}
          editor={{
            result,
            choices,
            pending: busy || disabled || uploading,
            change: (next) => {
              wait(true)
              set(next)
              save(next, false, { requests, photos })
            },
            finish: () => save(choices, true, { requests, photos }),
            finishLabel,
          }}
        />
      )}
    </div>
  )
}
