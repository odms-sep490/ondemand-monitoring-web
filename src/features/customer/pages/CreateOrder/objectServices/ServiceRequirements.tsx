import {
  CameraOutlined,
  FileTextOutlined,
  VideoCameraOutlined,
} from '@ant-design/icons'
import { serviceTitle } from './selection'
import { exampleFor } from '../objects/objectExamples'
import './ServiceRequirements.css'
import { useState } from 'react'
import { Alert, Button, Checkbox, Drawer, Input, Select } from 'antd'
import { Preview, ReferencePhotos } from '../objects/ReferencePhotos'
import type { BodyV2, Draft, Item, Selection, Tr } from '../objects/draft'
import {
  type Application,
  type CustomRequest,
  type ServiceOptions,
  serviceLabel,
} from './contract'
import {
  choose,
  normalizeSearch,
  photoUsage,
  requestKey,
  separate,
} from './selection'
import { serviceDelay } from './serviceDraft'
import { FocusEditor } from './FocusEditor'
import { coversPoint } from './pointCoverage'

function PhotoSection({
  title,
  children,
  keep = false,
}: {
  title: string
  children: React.ReactNode
  keep?: boolean
}) {
  const [visible, setVisible] = useState(false)
  const [opened, setOpened] = useState(false)
  return (
    <details
      onToggle={(e) => {
        setVisible(e.currentTarget.open)
        if (e.currentTarget.open) setOpened(true)
      }}
    >
      <summary>{title}</summary>
      {(visible || (keep && opened)) && children}
    </details>
  )
}

export type PhotoProps = {
  photoLimits?: Pick<
    Selection['settings'],
    'photosPerObject' | 'photosPerOrder' | 'totalMb' | 'photoMb'
  >
  lockUpload?: (v: boolean) => void
}
type Props = PhotoProps & {
  remove?: (app: BodyV2['serviceApplications'][number]) => void
  body: BodyV2
  saved: Draft
  item: Item
  tr: Tr
  options: ServiceOptions
  locked: boolean
  busy: boolean
  failed: boolean
  edit: (body: BodyV2, delay?: number) => void
}

export function ServiceRequirements(props: Props) {
  const { body, item, tr, options, locked, busy, edit } = props
  const [current, open] = useState('')
  const [uploading, lock] = useState(false)
  const apps = body.serviceApplications.filter((a) => a.objectId === item.id)
  const app = apps.find((a) => a.applicationId === current)
  const custom = app?.sourceType === 'CUSTOM'
  const { perObject, perOrder, customPerObject, customPerOrder } =
    options.limits
  const count = apps.filter((a) => a.sourceType === 'CUSTOM').length
  const canAdd =
    !locked &&
    apps.length < perObject &&
    body.serviceApplications.length < perOrder &&
    count < customPerObject
  const reusable = body.customServiceRequests.filter(
    (r) => !apps.some((a) => a.customRequestId === r.requestId),
  )
  function add(request: CustomRequest) {
    const next = choose(body, item.id, request, options)
    edit(next, 0)
    open(
      next.serviceApplications[next.serviceApplications.length - 1]
        .applicationId,
    )
  }
  function title(a: Application) {
    return serviceTitle(a, body, options.services, tr)
  }
  return (
    <>
      {options.allowCustom && !locked && (perObject !== 1 || !apps.length) && (
        <div className="od-bar osp-other">
          <div>
            <strong>
              {tr('Chưa thấy dịch vụ phù hợp?', 'Need something different?')}
            </strong>
            <small>
              {tr(
                'Ví dụ, bạn cần ảnh cùng một góc chụp mỗi tuần. Hãy mô tả để quản lý tư vấn.',
                'For example, ask for a photo from the same viewpoint every week.',
              )}
            </small>
          </div>
          <Button
            disabled={
              !canAdd || body.customServiceRequests.length >= customPerOrder
            }
            onClick={() =>
              add({
                requestId: crypto.randomUUID(),
                name: '',
                description: '',
                purpose: '',
                expectedResult: '',
                referenceIds: [],
              })
            }
          >
            {tr('+ Yêu cầu khác', '+ Other request')}
          </Button>
          {(count > 0 ||
            body.customServiceRequests.length >= customPerOrder) && (
            <small>
              {count}/{customPerObject} · {tr('Toàn đơn', 'Order')}{' '}
              {body.customServiceRequests.length}/{customPerOrder}
            </small>
          )}
          {!!reusable.length && (
            <Select
              style={{ minWidth: 190 }}
              value={null}
              placeholder={tr('Dùng chung yêu cầu', 'Reuse request')}
              disabled={!canAdd || busy}
              options={reusable.map((r) => ({
                value: r.requestId,
                label: r.name || tr('Chưa đặt tên', 'Untitled'),
                disabled:
                  !!props.photoLimits &&
                  new Set([
                    ...(photoUsage(body).objects.get(item.id) ?? []),
                    ...r.referenceIds,
                  ]).size > props.photoLimits.photosPerObject,
              }))}
              onChange={(id) => {
                const r = reusable.find((r) => r.requestId === id)
                if (r) add(r)
              }}
            />
          )}
        </div>
      )}
      {apps.map((a) => (
        <div className="od-bar osp-selection" key={a.applicationId}>
          <div>
            <small className="osp-owner">
              {apps.length === 1
                ? tr('Dịch vụ chính của', 'Primary service for')
                : tr('Dịch vụ của', 'Service for')}{' '}
              {item.name}
            </small>
            <strong>{title(a)}</strong>
            {!a.outputIds.length && !a.focusPoints.length ? (
              <small>
                {a.serviceId && perObject === 1 && options.allowCustom
                  ? tr(
                      'Để tạo dịch vụ riêng, hãy bỏ chọn dịch vụ này trước.',
                      'Deselect this service before creating a custom one.',
                    )
                  : tr(
                      'Có thể thêm yêu cầu riêng hoặc vị trí cần chú ý.',
                      'Add requirements or points of interest if needed.',
                    )}
              </small>
            ) : (
              <small>
                {a.outputIds.length} {tr('đầu ra', 'outputs')} ·{' '}
                {a.focusPoints.length} {tr('điểm', 'points')}
              </small>
            )}
          </div>
          <Button onClick={() => open(a.applicationId)}>
            {a.focusPoints.some(
              (p) => !coversPoint(item.geometry ?? body.area.coverageArea, p),
            )
              ? tr('Xử lý điểm ngoài phạm vi', 'Resolve points outside scope')
              : tr('Yêu cầu và đầu ra', 'Requirements and outputs')}
          </Button>
          {!locked && (!a.serviceId || perObject === 1) && props.remove && (
            <Button
              type="text"
              danger
              aria-label={tr('Bỏ ', 'Remove ') + title(a)}
              onClick={() => props.remove?.(a)}
            >
              {tr('Bỏ chọn', 'Deselect')}
            </Button>
          )}
        </div>
      ))}
      <Drawer
        title={
          <>
            <small className="osp-owner">{item.name}</small>
            {custom
              ? tr('Yêu cầu dịch vụ riêng', 'Custom service request')
              : app && title(app)}
          </>
        }
        width={custom ? 'min(560px, 100vw)' : undefined}
        footer={
          custom && (
            <div className="sr-footer">
              <span role="status">
                {uploading
                  ? tr('Đang tải ảnh…', 'Uploading…')
                  : props.failed
                    ? tr('Chưa lưu được thay đổi', 'Changes not saved')
                    : busy
                      ? tr('Đang cập nhật…', 'Updating…')
                      : null}
              </span>
              <Button
                type="primary"
                disabled={uploading}
                onClick={() => open('')}
              >
                {tr('Quay lại dịch vụ', 'Back to services')}
              </Button>
            </div>
          )
        }
        open={!!app}
        onClose={() => {
          if (!uploading) open('')
        }}
        closable={!uploading}
        keyboard={!uploading}
      >
        {app && (
          <Editor
            key={app.applicationId}
            {...props}
            app={app}
            open={open}
            locked={locked || uploading}
            lockUpload={(v) => {
              lock(v)
              props.lockUpload?.(v)
            }}
          />
        )}
      </Drawer>
    </>
  )
}

function Editor({
  body,
  saved,
  item,
  tr,
  options,
  locked,
  edit,
  app,
  open,
  busy,
  failed,
  photoLimits,
  lockUpload,
}: Props & { app: Application; open: (id: string) => void }) {
  const request = body.customServiceRequests.find(
    (r) => r.requestId === app.customRequestId,
  )
  const targets = request
    ? body.serviceApplications
        .filter((a) => a.customRequestId === request.requestId)
        .map((a) => a.objectId)
    : []
  const [all, allowAll] = useState(false)
  const [shown, show] = useState(5)
  const canEdit = !locked && (targets.length <= 1 || all)
  const outputs =
    (request
      ? options.customOutputs
      : options.services.find((s) => s.id === app.serviceId)?.outputs) ?? []
  const usage = photoUsage(body)
  const savedIds =
    saved.body.schemaVersion === 2 ? [...photoUsage(saved.body).all] : []
  function patch(
    fields: Partial<
      Pick<
        Application,
        | 'purpose'
        | 'focusArea'
        | 'notes'
        | 'expectedResult'
        | 'checklistAdvice'
        | 'outputAdvice'
        | 'referenceIds'
        | 'focusPoints'
        | 'outputIds'
      >
    >,
    text = false,
  ) {
    edit(
      {
        ...body,
        serviceApplications: body.serviceApplications.map((a) =>
          a === app ? { ...a, ...fields } : a,
        ),
      },
      text ? serviceDelay.text : serviceDelay.selection,
    )
  }
  function common(fields: Partial<CustomRequest>, text = true) {
    edit(
      {
        ...body,
        customServiceRequests: body.customServiceRequests.map((r) =>
          r === request ? { ...r, ...fields } : r,
        ),
      },
      text ? serviceDelay.text : serviceDelay.selection,
    )
  }
  const { Icon } = exampleFor(item.typeCode, tr)
  const sports = item.typeCode === 'SPORTS'
  const building = item.typeCode === 'BUILDING'
  const sampleName = sports
    ? tr('Kiểm tra mặt sân sau mưa', 'Check the field after rain')
    : building
      ? tr(
          'Theo dõi vết nứt tường phía đông',
          'Monitor cracks on the east wall',
        )
      : tr('Chụp cùng góc mỗi tuần', 'Weekly photos from the same angle')
  const sampleDetails = sports
    ? tr(
        'Chụp các vị trí đọng nước trên mặt sân và dọc đường biên sau mưa.',
        'Photograph standing water on the field and along the sidelines after rain.',
      )
    : building
      ? tr(
          'Chụp toàn cảnh mặt tường phía đông và cận cảnh các vết nứt gần cửa sổ tầng 2.',
          'Photograph the east wall and close-ups of cracks near the second-floor windows.',
        )
      : tr(
          'Chụp toàn cảnh từ cùng một vị trí mỗi tuần để so sánh thay đổi.',
          'Capture the same wide view every week to compare changes.',
        )
  function field(
    label: string,
    value: string,
    max: number,
    update: (v: string) => void,
    disabled = locked,
    min = 0,
    sample = '',
  ) {
    if (request && min) {
      const length = (value ?? '').trim().length
      return (
        <label className="sr-field">
          <span>
            <strong>
              {label} <i aria-hidden="true">*</i>
            </strong>
            <small>
              {length < min
                ? tr(
                    'Tối thiểu ' + min + ' ký tự',
                    'At least ' + min + ' characters',
                  )
                : length + ' / ' + max}
            </small>
          </span>
          <Input.TextArea
            aria-label={label}
            aria-required="true"
            placeholder={tr('Ví dụ: ', 'Example: ') + sample}
            autoSize={{ minRows: min === 5 ? 1 : 3, maxRows: 6 }}
            value={value ?? ''}
            disabled={disabled}
            maxLength={max}
            onChange={(e) => update(e.target.value)}
          />
        </label>
      )
    }
    return (
      <label>
        {label}
        <Input.TextArea
          autoSize={{ minRows: 1, maxRows: 5 }}
          value={value ?? ''}
          maxLength={max}
          disabled={disabled}
          onChange={(e) => update(e.target.value)}
        />
      </label>
    )
  }
  function photos(ids: string[], shared: boolean) {
    if (!photoLimits || !lockUpload || (!options.allowPhotos && !ids.length))
      return null
    const max = shared ? 3 : photoLimits.photosPerObject
    const room = Math.min(
      max - ids.length,
      ...(shared ? targets : [item.id]).map(
        (id) =>
          photoLimits.photosPerObject - (usage.objects.get(id)?.size ?? 0),
      ),
    )
    const disabled = locked || busy || (shared && !canEdit)
    const change = (referenceIds: string[]) =>
      shared ? common({ referenceIds }, false) : patch({ referenceIds })
    const existing = savedIds.filter(
      (id) => !ids.includes(id) && usage.all.has(id),
    )
    const title = shared
      ? tr('Ảnh tham khảo cho yêu cầu', 'Request reference photos')
      : request
        ? tr('Ảnh riêng cho đối tượng', 'Object photos')
        : tr('Ảnh riêng cho lượt này', 'Photos for this selection')
    return (
      <PhotoSection keep title={title + ' (' + ids.length + ')'}>
        <ReferencePhotos
          draftId={saved.id}
          item={{ ...item, referenceIds: ids }}
          objects={body.objects}
          limits={photoLimits}
          usage={{
            max,
            total: usage.all.size,
            room: options.allowPhotos ? room : 0,
          }}
          savedIds={savedIds}
          disabled={disabled}
          tr={tr}
          lock={lockUpload}
          change={change}
        />
        {options.allowPhotos && existing.length > 0 && (
          <PhotoSection title={tr('Dùng ảnh đã lưu', 'Reuse saved photos')}>
            {existing.slice(0, shown).map((id, i) => (
              <div key={id} className="od-bar">
                <Preview
                  path={'/api/order-drafts/' + saved.id + '/references/' + id}
                  label={tr('Ảnh ', 'Photo ') + (i + 1)}
                  tr={tr}
                />
                <Button
                  disabled={
                    disabled ||
                    ids.length >= max ||
                    (shared ? targets : [item.id]).some((obj) => {
                      const files = usage.objects.get(obj)
                      return (
                        files &&
                        !files.has(id) &&
                        files.size >= photoLimits.photosPerObject
                      )
                    })
                  }
                  onClick={() => change([...ids, id])}
                >
                  {tr('Dùng ảnh', 'Use photo')}
                </Button>
              </div>
            ))}
            {shown < existing.length && (
              <Button onClick={() => show(shown + 5)}>
                {tr('Xem thêm ảnh', 'Show more photos')}
              </Button>
            )}
          </PhotoSection>
        )}
      </PhotoSection>
    )
  }
  const search = normalizeSearch(request?.name ?? '')
  const similar =
    request && search.length >= 3
      ? [
          ...options.services
            .filter(
              (s) =>
                (options.byType[item.typeCode] ?? []).some(
                  (l) =>
                    l.serviceId === s.id && l.compatibility !== 'NOT_SUPPORTED',
                ) &&
                [s.nameVi, s.nameEn].some(
                  (n) =>
                    normalizeSearch(n).includes(search) ||
                    search.includes(normalizeSearch(n)),
                ),
            )
            .map((s) => tr(s.nameVi, s.nameEn)),
          ...body.customServiceRequests
            .filter(
              (r) => r !== request && normalizeSearch(r.name ?? '') === search,
            )
            .map((r) => r.name),
        ]
      : []
  const duplicate =
    request &&
    body.customServiceRequests.some(
      (r) =>
        r !== request &&
        requestKey(r) === requestKey(request) &&
        body.serviceApplications.some(
          (a) =>
            a.customRequestId === r.requestId && targets.includes(a.objectId),
        ),
    )
  const objectFields = (
    <>
      {field(tr('Mục đích', 'Purpose'), app.purpose, 500, (purpose) =>
        patch({ purpose }, true),
      )}
      {field(
        tr('Vị trí tập trung', 'Focus area'),
        app.focusArea,
        500,
        (focusArea) => patch({ focusArea }, true),
      )}
      {field(
        tr('Kết quả mong muốn', 'Expected result'),
        app.expectedResult,
        1000,
        (expectedResult) => patch({ expectedResult }, true),
      )}
      {field(tr('Ghi chú', 'Notes'), app.notes, 1000, (notes) =>
        patch({ notes }, true),
      )}
    </>
  )
  return (
    <div className={request ? 'osp-content sr-custom' : 'osp-content'}>
      {request ? (
        <div className="sr-item">
          <Icon aria-hidden="true" />
          <div>
            <small>{tr('Đối tượng giám sát', 'Monitoring object')}</small>
            <strong>{item.name}</strong>
          </div>
        </div>
      ) : (
        <strong>{item.name}</strong>
      )}
      {failed ? (
        <Alert
          type="error"
          message={tr(
            'Chưa lưu được. Kiểm tra dữ liệu hoặc thử lại.',
            'Save failed. Check the fields or retry.',
          )}
        />
      ) : (
        !request && (
          <small>{busy ? tr('Đang cập nhật…', 'Updating…') : null}</small>
        )
      )}
      {request && (
        <>
          {targets.length > 1 && (
            <>
              <p>
                {tr('Dùng chung với', 'Shared by')}{' '}
                {body.objects
                  .filter((o) => targets.includes(o.id))
                  .map((o) => o.name)
                  .join(', ')}
              </p>
              <Button
                disabled={
                  locked ||
                  busy ||
                  body.customServiceRequests.length >=
                    options.limits.customPerOrder
                }
                onClick={() => {
                  const next = separate(body, app, request)
                  edit(next, 0)
                  open(
                    next.serviceApplications[
                      body.serviceApplications.indexOf(app)
                    ].applicationId,
                  )
                }}
              >
                {tr('Tách riêng cho đối tượng này', 'Separate for this object')}
              </Button>
              <Checkbox
                checked={all}
                disabled={locked}
                onChange={(e) => allowAll(e.target.checked)}
              >
                {tr(
                  'Sửa cho tất cả đối tượng dùng chung',
                  'Edit for all linked objects',
                )}
              </Checkbox>
            </>
          )}
          {field(
            tr('Tên yêu cầu', 'Request name'),
            request.name,
            150,
            (name) => common({ name }),
            !canEdit,
            5,
            sampleName,
          )}
          {field(
            tr('Mô tả yêu cầu', 'Request description'),
            request.description,
            2000,
            (description) => common({ description }),
            !canEdit,
            20,
            sampleDetails,
          )}
          {duplicate ? (
            <Alert
              type="error"
              message={serviceLabel('DUPLICATE_SERVICE', tr)}
            />
          ) : (
            !!similar.length && (
              <Alert
                type="info"
                message={serviceLabel('SIMILAR_REQUEST', tr)}
                description={similar.join(' · ')}
              />
            )
          )}
        </>
      )}
      {request ? (
        <div className="sr-heading">
          <strong>
            {tr('Bạn muốn nhận gì?', 'What would you like to receive?')}{' '}
            <i aria-hidden="true">*</i>
          </strong>
          <small>
            {options.outputAdvice
              ? tr(
                  'Chọn một hoặc nhiều sản phẩm, hoặc nhờ tư vấn.',
                  'Choose one or more deliverables or ask for advice.',
                )
              : tr(
                  'Chọn ít nhất một sản phẩm.',
                  'Select at least one deliverable.',
                )}
          </small>
        </div>
      ) : (
        <strong>{tr('Sản phẩm mong muốn', 'Preferred deliverables')}</strong>
      )}
      <div className={request ? 'sr-outputs' : 'osp-content'}>
        {outputs.map((o) => {
          const Media =
            o.format === 'IMAGE'
              ? CameraOutlined
              : o.format === 'VIDEO'
                ? VideoCameraOutlined
                : FileTextOutlined
          return (
            <Checkbox
              key={o.id}
              disabled={locked}
              checked={app.outputIds.includes(o.id)}
              onChange={(e) =>
                patch({
                  outputIds: e.target.checked
                    ? [...app.outputIds, o.id]
                    : app.outputIds.filter((id) => id !== o.id),
                })
              }
            >
              {request && <Media aria-hidden="true" />}
              {o.name}{' '}
              {!['IMAGE', 'REPORT', 'VIDEO'].includes(o.format ?? '') &&
                o.format}
            </Checkbox>
          )
        })}
      </div>
      {app.outputIds
        .filter((id) => !outputs.some((o) => o.id === id))
        .map((id) => (
          <Button
            key={id}
            disabled={locked}
            onClick={() =>
              patch({ outputIds: app.outputIds.filter((x) => x !== id) })
            }
          >
            {tr('Gỡ đầu ra ngừng hỗ trợ', 'Remove unsupported output')}
          </Button>
        ))}
      {(options.outputAdvice || app.outputAdvice) && (
        <Checkbox
          disabled={locked}
          checked={app.outputAdvice}
          onChange={(e) => patch({ outputAdvice: e.target.checked })}
        >
          {tr('Nhờ tư vấn sản phẩm bàn giao', 'Request output advice')}
        </Checkbox>
      )}

      {(options.checklistAdvice || app.checklistAdvice) && (
        <Checkbox
          disabled={locked}
          checked={app.checklistAdvice}
          onChange={(e) => patch({ checklistAdvice: e.target.checked })}
        >
          {tr('Nhờ tư vấn checklist', 'Request checklist advice')}
        </Checkbox>
      )}
      {request && (
        <>
          <details className="sr-extra">
            <summary>
              {tr(
                'Mục đích và kết quả mong muốn (tùy chọn)',
                'Purpose and expected result (optional)',
              )}
            </summary>
            <div className="osp-content">
              {' '}
              {field(
                tr('Mục đích chung', 'Shared purpose'),
                request.purpose,
                500,
                (purpose) => common({ purpose }),
                !canEdit,
              )}
              {field(
                tr('Kết quả chung mong muốn', 'Shared expected result'),
                request.expectedResult,
                1000,
                (expectedResult) => common({ expectedResult }),
                !canEdit,
              )}
            </div>
          </details>
          {photos(request.referenceIds, true)}
        </>
      )}
      {request ? (
        <div className="sr-heading">
          <strong>
            {tr('Thông tin riêng cho', 'Details for')} {item.name}
          </strong>
          <small>
            {tr(
              'Chỉ áp dụng cho đối tượng này khi dùng chung yêu cầu.',
              'These details only apply to this object when sharing a request.',
            )}
          </small>
        </div>
      ) : (
        <strong>{tr('Riêng cho đối tượng này', 'For this object only')}</strong>
      )}
      {request ? (
        <details className="sr-extra">
          <summary>
            {tr('Ghi chú và vị trí cần chú ý', 'Notes and focus area')}
          </summary>
          <div className="osp-content">{objectFields}</div>
        </details>
      ) : (
        objectFields
      )}
      <FocusEditor
        tr={tr}
        geometry={item.geometry ?? body.area.coverageArea}
        points={app.focusPoints}
        disabled={locked}
        change={(focusPoints, text) => patch({ focusPoints }, text)}
      />
      {photos(app.referenceIds, false)}
    </div>
  )
}
