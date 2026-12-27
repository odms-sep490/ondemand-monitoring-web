import {
  cachedOrder,
  forgetOrder,
  rememberOrder,
  restoreOrder,
  startOrder,
  ttl,
  type OrderSession,
} from './orderSession'
import { useOrderConfirm } from '../useOrderConfirm'
import {
  CheckOutlined,
  CloseOutlined,
  EnvironmentOutlined,
  ApartmentOutlined,
  AppstoreOutlined,
  FileDoneOutlined,
} from '@ant-design/icons'
import { useConfirm } from '../../../../../shared/components/ui/ConfirmDialog'
import { RecoverLastSubmission } from '../objectChecklists/SubmitOrder'
import { memo, useCallback, useState, useEffect, useRef } from 'react'
import {
  needsPreview,
  UndoButton,
  useDraftChanges,
} from '../objectServices/DraftChanges'
import { Alert, Button, Checkbox, Select, Spin } from 'antd'
import { useLanguage } from '../../../../../shared/i18n'
import { ApiError } from '../../../../../shared/api/httpClient'
import { env } from '../../../../../config/env'
import { loadServiceFeatures, type Flags } from '../objectServices/contract'
import { authSession } from '../../../../auth/api/authApi'
import { apiRequest } from '../../../../../shared/api/httpClient'
import {
  ChecklistWorkspace,
  type Launch,
} from '../objectChecklists/ChecklistWorkspace'
import {
  adaptServices,
  saveDraft,
  scopedEdit,
  serviceDelay,
} from '../objectServices/serviceDraft'
import {
  ConfirmedObject,
  ServicePreview,
} from '../objectServices/ServicePreview'
import { ServicePicker } from '../objectServices/ServicePicker'
import { useCreateOrderForm } from '../hooks/useCreateOrderForm'
import { useMonitoringArea } from '../hooks/useMonitoringArea'
import { LocationStep } from '../components/LocationStep'
import { coverageAreaMetrics } from '../../../lib/createOrder/coverageGeometry'
import {
  api,
  type Body,
  type Selection,
  type Tr,
  type Draft,
  type Item,
} from './draft'
import { Drawing } from './Drawing'
import { AllocationDialog } from '../objectServices/AllocationDialog'
import { allocate, allocations } from '../objectServices/scopeAllocation'
import { exampleFor } from './objectExamples'
import { ReferencePhotos } from './ReferencePhotos'
import { DynamicFields } from './DynamicFields'
import { GeometryEditor } from './GeometryEditor'
import { Relations, zoneText } from './Relations'
import { polygons, type Report } from './draft'
import OsmSuggestions, { AreaPreview } from './OsmPanel'
import './objects.css'

// Switching the active form does not change the map or its search results.
const OsmPanel = memo(OsmSuggestions)

let tabOrder: OrderSession | undefined

export default function ObjectDraftWizard({
  proceed,
}: {
  legacy: () => void
  proceed?: (draft: Draft) => void
}) {
  const { lang } = useLanguage()
  const tr: Tr = useCallback((vi, en) => (lang === 'vi' ? vi : en), [lang])

  const [params] = useState(() => new URLSearchParams(window.location.search))
  const revision = params.get('revision') || params.get('copy')
  const owner = authSession.getUser()?.id ?? ''
  const [resume] = useState(() => {
    if (revision) return undefined
    const reloaded = restoreOrder(owner)
    if (reloaded) return reloaded
    if (
      owner &&
      tabOrder?.owner === owner &&
      Date.now() - tabOrder.at >= 0 &&
      Date.now() - tabOrder.at < ttl
    ) {
      return tabOrder
    }
    return undefined
  })
  const [fresh] = useState(() => crypto.randomUUID())
  const [id, setId] = useState(() => revision || resume?.id || fresh)
  const [restored, restore] = useState<Draft>()
  const [notice, notify] = useState('')
  const [expired, expire] = useState(false)
  const [catalog, setCatalog] = useState<Selection>()
  const [features, setFeatures] = useState<Flags>()
  const [error, fail] = useState(false)
  const [reopenedRev, setReopenedRev] = useState(0)
  const [v3, launch] = useState<Launch | undefined>(
    revision ? { id } : undefined,
  )
  const [step, setStep] = useState(0)
  const [leaving, leave] = useState(false)
  const ended = useRef(false)
  const sessionPath = '/api/order-drafts/' + id + '/session'
  const finish = useCallback(() => {
    if (revision || ended.current) return
    if (tabOrder?.id === id) tabOrder = undefined
    forgetOrder(id)
    const token = authSession.getAccessToken()
    if (!token) return
    ended.current = true
    void fetch(new URL(sessionPath + '?leave=true', env.apiBaseUrl), {
      method: 'POST',
      keepalive: true,
      headers: { Authorization: 'Bearer ' + token },
    }).catch(() => {})
  }, [revision, sessionPath, id])
  useEffect(() => {
    if (revision) return
    let last = Date.now(),
      sent = last
    const activity = () => {
      const now = Date.now()
      if (now - last >= ttl) {
        finish()
        expire(true)
        return
      }
      last = now
      if (now - sent > 60000) {
        sent = now
        rememberOrder(id, { at: now })
        if (cachedOrder(id)?.server)
          void apiRequest<boolean>(sessionPath, { method: 'POST' })
            .then((ok) => {
              if (!ok && !ended.current) {
                forgetOrder(id)
                expire(true)
              }
            })
            .catch(() => {})
      }
    }
    const beat = window.setInterval(() => {
      if (Date.now() - last >= ttl) {
        finish()
        expire(true)
      }
    }, 10000)
    const show = (e: PageTransitionEvent) => {
      if (e.persisted) location.reload()
    }
    window.addEventListener('pointerdown', activity)
    window.addEventListener('keydown', activity)
    window.addEventListener('wheel', activity, { passive: true })
    window.addEventListener('pageshow', show)
    return () => {
      clearInterval(beat)
      window.removeEventListener('pointerdown', activity)
      window.removeEventListener('keydown', activity)
      window.removeEventListener('wheel', activity)
      window.removeEventListener('pageshow', show)
    }
  }, [finish, sessionPath, revision, id])

  useEffect(() => {
    if (revision) return
    let live = true
    void Promise.all([
      api.catalog(),
      env.objectServicesReadEnabled ? loadServiceFeatures() : undefined,
    ])
      .then(async ([data, flags]) => {
        if (!live) return
        let current = resume
        let initial: Draft | undefined
        let checklist: Launch | undefined
        if (current?.server || current?.pending?.version === 0) {
          const schema = await apiRequest<number>(
            '/api/order-drafts/' + current.id + '/session/resume',
            { method: 'POST' },
          )
          if (!live) return
          if (schema === 3) checklist = { id: current.id }
          else if (schema === 1 || schema === 2) {
            initial = await api.get(current.id)
            if (current.launch?.version === initial.version)
              checklist = { ...current.launch, autoStart: true }
          } else if (current.server) current = undefined
        }
        if (live) {
          const next = current?.id ?? fresh
          if (owner) {
            const entry = { ...current, id: next, owner, at: Date.now() }
            tabOrder = entry
            startOrder(entry)
          }
          setId(next)
          restore(initial)
          launch(checklist)
          if (
            current &&
            (current.server ||
              current.area?.coverageArea ||
              current.area?.address)
          )
            notify('restored')
          else if (resume && !current) notify('expired')
          setFeatures(flags)
          setCatalog(data)
        }
      })
      .catch(() => {
        if (live) fail(true)
      })
    return () => {
      live = false
    }
  }, [revision, resume, fresh, owner])
  const confirmExit = useConfirm()
  const exit = async () => {
    if (
      leaving ||
      !(await confirmExit({
        title: revision
          ? tr('Thoát chỉnh sửa?', 'Leave editing?')
          : tr('Hủy tạo đơn?', 'Discard request?'),
        description: revision
          ? tr(
              'Bạn sẽ quay lại danh sách đơn.',
              'You will return to your orders.',
            )
          : tr(
              'Thông tin đã nhập sẽ bị xóa. Bạn sẽ cần tạo lại đơn từ đầu.',
              'Your entries will be lost. You will need to start again.',
            ),
        cancelLabel: tr('Tiếp tục chỉnh sửa', 'Continue editing'),
        confirmLabel: revision
          ? tr('Thoát', 'Exit')
          : tr('Hủy tạo đơn', 'Discard request'),
        tone: revision ? 'primary' : 'danger',
      }))
    )
      return
    leave(true)
    if (!revision) {
      if (tabOrder?.id === id) tabOrder = undefined
      forgetOrder(id)
    }
    if (!revision) {
      try {
        await apiRequest(sessionPath + '?leave=true', { method: 'POST' })
        ended.current = true
      } catch {
        finish()
      }
    }
    window.history.replaceState(
      null,
      '',
      window.location.pathname + window.location.hash,
    )
    window.location.hash = '#portal/customer/orders'
  }
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => notify(''), 4000)
    return () => clearTimeout(timer)
  }, [notice])
  const index = v3 ? 3 : step
  useEffect(() => {
    if (revision || !catalog || expired) return
    const root = '#portal/customer/orders/new'
    const { hash } = window.location
    const [path, query] = hash.split('?')
    if (![root, root + '/services', root + '/checklist'].includes(path)) return
    const next =
      root + (index === 3 ? '/checklist' : index === 2 ? '/services' : '')
    if (path !== next) {
      window.history.replaceState(
        window.history.state,
        '',
        next + (query ? '?' + query : ''),
      )
    }
    if (path !== next)
      document
        .querySelector<HTMLElement>('.od-wizard .od-progress')
        ?.scrollIntoView?.({ block: 'nearest' })
  }, [index, revision, catalog, expired])
  if (expired)
    return (
      <Alert
        type="warning"
        message={tr('Phiên tạo đơn đã hết hạn.', 'Your session expired.')}
        action={
          <Button onClick={() => location.reload()}>
            {tr('Tạo lại', 'Start over')}
          </Button>
        }
      />
    )
  return (
    <main className="cus-page co-page od-wizard">
      <header className="od-progress">
        <div className="od-bar">
          <h2>
            {revision
              ? tr('Rà soát yêu cầu', 'Review request')
              : tr('Tạo yêu cầu giám sát', 'New monitoring request')}
          </h2>
          <Button
            type="text"
            icon={<CloseOutlined />}
            loading={leaving}
            onClick={() => void exit()}
          >
            {revision
              ? tr('Thoát chỉnh sửa', 'Leave editing')
              : tr('Hủy tạo đơn', 'Discard request')}
          </Button>
        </div>
        <ol aria-label={tr('Tiến trình tạo đơn', 'Request progress')}>
          {(
            [
              [tr('Khu vực', 'Area'), EnvironmentOutlined],
              [tr('Đối tượng', 'Objects'), ApartmentOutlined],
              [tr('Dịch vụ', 'Services'), AppstoreOutlined],
              [
                tr('Hạng mục và gửi đơn', 'Items & submit'),
                FileDoneOutlined,
              ],
            ] as const
          ).map(([label, StepIcon], i) => (
            <li
              key={i}
              aria-current={i === index ? 'step' : undefined}
              className={i < index ? 'done' : ''}
            >
              <b aria-hidden="true">
                {i < index ? <CheckOutlined /> : <StepIcon />}
              </b>
              <span>{label}</span>
            </li>
          ))}
        </ol>
      </header>
      {notice && (
        <div role="status" className="od-resumed">
          {notice === 'restored'
            ? tr(
                'Đã khôi phục nội dung đang tạo',
                'Your progress has been restored',
              )
            : tr(
                'Phiên trước đã kết thúc. Bạn có thể tạo đơn mới.',
                'Your previous session ended. Start a new request.',
              )}
        </div>
      )}
      {!v3 && <RecoverLastSubmission tr={tr} />}
      {v3 ? (
        <ChecklistWorkspace
          launch={v3}
          tr={tr}
          exit={(saved, reopened) => {
            if (saved || revision) void exit()
            else {
              rememberOrder(id, {
                launch: undefined,
                checklist: undefined,
                areaMode: false,
                pending: undefined,
              })
              if (reopened) {
                restore(reopened)
                setReopenedRev((n) => n + 1)
              }
              launch(undefined)
            }
          }}
        />
      ) : null}
      {!revision && (
        <div className="od-stage" hidden={!!v3}>
          {error ? (
            <Alert
              type="error"
              message={tr(
                'Không tải được thông tin. Vui lòng tải lại trang.',
                'Unable to load. Please refresh.',
              )}
            />
          ) : catalog && !(v3 && !restored && resume?.server) ? (
            <Editor
              key={id + '/' + reopenedRev}
              draft={restored}
              resume={resume?.id === id ? resume : undefined}
              sessionId={id}
              onStep={setStep}
              upgrade={(data) => {
                const nextLaunch = { ...data, autoStart: true }
                rememberOrder(id, { launch: nextLaunch })
                launch(nextLaunch)
              }}
              catalog={catalog}
              tr={tr}
              proceed={proceed}
              features={features}
            />
          ) : (
            <Spin />
          )}
        </div>
      )}
    </main>
  )
}

export function Editor({
  upgrade,
  features,
  catalog,
  draft,
  tr,
  sessionId,
  resume,
  onStep,
  proceed,
}: {
  features?: Flags
  proceed?: (draft: Draft) => void
  catalog: Selection
  draft?: Draft
  tr: Tr
  resume?: OrderSession
  sessionId: string
  onStep: (n: number) => void
  upgrade: (data: Launch) => void
}) {
  const askOrder = useOrderConfirm()
  const f = useCreateOrderForm(
    resume?.area
      ? {
          form: resume.area as import('../../../lib/createOrder/types').FormState,
        }
      : null,
  )
  const check = useMonitoringArea(f.form, f.update)
  const [id] = useState(() => draft?.id ?? sessionId)
  const [saved, setSaved] = useState(draft)
  const { review, context, pending, available, refreshUndo, rememberServices } = useDraftChanges(
    tr,
    saved?.body.schemaVersion === 2 && features?.draft ? saved.id : undefined,
  )
  const [quick, setQuick] = useState<{
    before: Body
    after: Body
    selected: string
  }>()
  const [removed, setRemoved] = useState(false)
  useEffect(() => {
    if (!removed) return
    const timer = setTimeout(() => setRemoved(false), 5000)
    return () => clearTimeout(timer)
  }, [removed])
  const undoBefore = useRef<Body | undefined>(undefined)
  const [body, setBody] = useState(
    resume?.pending && resume.pending.version === (draft?.version ?? 0)
      ? resume.pending.body
      : draft?.body,
  )
  const [areaMode, setAreaMode] = useState(
    (!draft && !resume?.pending) || !!resume?.areaMode,
  )
  const [allocation, assign] = useState<Item[]>()
  const [redraw, setRedraw] = useState(false)
  const [editing, setEditing] = useState(false)
  const [checked, setChecked] = useState<{ version: number; report: Report }>()
  const [checkError, setCheckError] = useState(false)
  const [retry, recheck] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [selecting, lock] = useState(false)
  const [drawing, setDrawing] = useState(false)
  const [active, select] = useState(
    draft?.body.objects.find((o) => o.id === resume?.active)?.id ??
      draft?.body.objects[0]?.id,
  )
  const [delay, setDelay] = useState(0)
  const [saving, setSaving] = useState(false)
  const [continuing, setContinuing] = useState(false)
  const [reloading, setReloading] = useState(false)
  const [failure, fail] = useState<{ message: string; conflict: boolean }>()
  const chooseSuggestion = useCallback(
    (loading: boolean, next?: Draft, objectId?: string) => {
      lock(loading)
      if (next) {
        setSaved(next)
        setBody(next.body)
        fail(undefined)
      }
      if (objectId) select(objectId)
    },
    [],
  )
  const stale = body && body.catalogVersion !== catalog.version
  const dirty = saved?.body !== body
  useEffect(() => {
    const {
      address,
      latitude,
      longitude,
      coverageArea,
      coverageAreaShape,
      coverageAreaCenter,
      radiusM,
      normalizedAddress,
      locationSource,
      locationConfirmedAt,
      locationStatus,
    } = f.form
    const patch = {
      active,
      areaMode,
      server: !!saved,
      area: {
        address,
        latitude,
        longitude,
        coverageArea,
        coverageAreaShape,
        coverageAreaCenter,
        radiusM,
        normalizedAddress,
        locationSource,
        locationConfirmedAt,
        locationStatus:
          locationStatus === 'resolving' ? 'unconfirmed' : locationStatus,
      },
      pending:
        dirty && body ? { body, version: saved?.version ?? 0 } : undefined,
    }
    if (tabOrder?.id === id) tabOrder = { ...tabOrder, ...patch }
    rememberOrder(id, patch)
  }, [id, active, areaMode, saved, body, dirty, f.form])
  const report =
    checked?.version === saved?.version ? checked?.report : undefined
  useEffect(() => {
    if (
      !saved ||
      stale ||
      saved.body.step === 'SERVICES' ||
      saved.body.step === 'SERVICES_READY' ||
      !saved.body.objects.some((x) => x.geometry)
    )
      return
    let live = true
    api
      .inspect(id, saved.version)
      .then((report) => {
        if (live) {
          setChecked({ version: saved.version, report })
          setCheckError(false)
        }
      })
      .catch(() => {
        if (live) setCheckError(true)
      })
    return () => {
      live = false
    }
  }, [saved, stale, id, retry])
  function change(next: Body, wait = 0) {
    if (pending) return
    if (!failure?.conflict) fail(undefined)
    setQuick(undefined)
    setRemoved(false)
    const updated = scopedEdit(body, next)
    if (
      body?.schemaVersion === 2 &&
      updated.schemaVersion === 2 &&
      needsPreview(body, updated)
    )
      undoBefore.current = body
    setBody(updated)
    setDelay(wait)
  }
  async function recover() {
    if (!saved) return
    try {
      const result = await review(saved)
      if (!result) return
      setRemoved(false)
      setSaved(result)
      setBody(result.body)
      setAreaMode(false)
      select(result.body.objects[0]?.id)
      fail(undefined)
    } catch (e) {
      fail({
        message: tr(
          'Không thể khôi phục. Kiểm tra lại hạn và cấu hình.',
          'Cannot restore. Check expiry and settings.',
        ),
        conflict: e instanceof ApiError && e.status === 409,
      })
    }
  }
  useEffect(() => {
    if (
      !body ||
      !dirty ||
      saving ||
      failure ||
      stale ||
      selecting ||
      uploading ||
      (body.schemaVersion === 2 && !features?.draft)
    )
      return
    const timer = setTimeout(() => {
      setQuick(undefined)
      setSaving(true)
      const preview =
        body.schemaVersion === 2 &&
        saved?.body.schemaVersion === 2 &&
        needsPreview(saved.body, body)
      const write = preview
        ? review(saved, body)
        : saveDraft(id, saved?.version ?? 0, body)
      write
        .then((result) => {
          if (!result) {
            const prior = undoBefore.current ?? saved?.body
            setBody(prior)
            select(prior?.objects[0]?.id)
            undoBefore.current = undefined
            return
          }
          if (preview && saved.body.objects.length > result.body.objects.length)
            setRemoved(true)
          setSaved(result)
          setBody((current) => (current === body ? result.body : current))
        })
        .catch((e: unknown) => {
          fail({
            message: e instanceof Error ? e.message : '',
            conflict: e instanceof ApiError && e.status === 409,
          })
        })
        .finally(() => setSaving(false))
    }, delay)
    return () => clearTimeout(timer)
  }, [
    body,
    dirty,
    saving,
    failure,
    stale,
    id,
    saved,
    delay,
    selecting,
    uploading,
    features?.draft,
    review,
  ])
  useEffect(() => {
    if (!dirty && !drawing && !editing && !uploading) return
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, drawing, editing, uploading])
  const objects = body?.objects ?? []
  const whole = objects[0]?.typeCode === 'WHOLE_AREA'
  const selected = objects.find((x) => x.id === active)
  const zone = report?.zones.find((z) => z.id === active)
  const blocked =
    report?.zones.some((z) => z.status !== 'INSIDE') ||
    report?.pairs.some(
      (p) =>
        p.decision === 'DENY' ||
        (p.decision === 'CONFIRM' && !body?.reasons?.[p.signature]?.trim()),
    )
  function apply(items: Item[]) {
    update(
      objects.flatMap((o) =>
        o.id === active
          ? items
          : [
              o.parentId === active && items.length !== 1
                ? { ...o, parentId: null }
                : o,
            ],
      ),
    )
    select(items[0]?.id)
  }
  const type = catalog.types.find((x) => x.code === selected?.typeCode)
  const { Icon: ObjectIcon } = exampleFor(selected?.typeCode ?? '', tr)
  const areaLabel = (m: number) =>
    m.toLocaleString(tr('vi-VN', 'en-US'), { maximumFractionDigits: 1 }) + ' m²'
  const ready = body && body.step !== 'OBJECTS' && !dirty && !stale
  const readOnly = body?.schemaVersion === 2 && !features?.draft
  const picking =
    !readOnly &&
    !stale &&
    body?.schemaVersion === 2 &&
    saved?.body.schemaVersion === 2 &&
    (body.step === 'SERVICES' || body.step === 'SERVICES_READY')
  function update(items: Item[], wait = 0) {
    if (
      body?.schemaVersion === 2 &&
      body.objects.some((o) => !items.some((i) => i.id === o.id))
    ) {
      if (allocations(body, items).some((r) => r.targets.length)) {
        assign(items)
        return
      }
      change(allocate(body, items, {}), wait)
      return
    }
    if (body) change({ ...body, step: 'OBJECTS', objects: items }, wait)
  }
  async function replace(items: Item[]) {
    if (
      objects.length &&
      !(await askOrder(
        tr('Thay thế', 'Replace'),
        tr('Thay thế các đối tượng đã chọn?', 'Replace selected objects?'),
      ))
    )
      return
    update(items)
    select(items[0]?.id)
  }
  function editArea() {
    if (!body) return
    f.setForm({
      ...f.form,
      ...body.area,
      locationStatus: body.area.coverageArea ? 'confirmed' : 'unconfirmed',
    })
    setAreaMode(true)
  }
  async function continueToServices() {
    if (!body) return
    if (features?.draft && saved) {
      if (body.schemaVersion === 2) {
        change({ ...body, step: 'SERVICES' })
        return
      }
      setContinuing(true)
      try {
        const options = await api.serviceOptions(saved.id, saved.version)
        const next = adaptServices(saved, options)
        change({ ...next, step: 'SERVICES' })
        fail(undefined)
      } catch (e) {
        if (e instanceof Error && e.message === 'CONFIG_CHANGED') {
          change({ ...body, step: 'READY' })
          return
        }
        fail({
          message:
            e instanceof Error && e.message
              ? e.message
              : tr(
                  'Không thể tải danh mục dịch vụ.',
                  'Could not load service catalog.',
                ),
          conflict: e instanceof ApiError && e.status === 409,
        })
      } finally {
        setContinuing(false)
      }
      return
    }
    change({ ...body, step: 'READY' })
  }
  const sameSavedArea =
    !!body &&
    !!f.form.coverageArea &&
    JSON.stringify(f.form.coverageArea.coordinates) ===
      JSON.stringify(body.area.coverageArea.coordinates)

  async function chooseArea(confirmedAddress?: string) {
    const {
      coverageArea,
      coverageAreaCenter,
      coverageAreaShape,
      radiusM,
      address,
    } = f.form
    if (!coverageArea || !coverageAreaShape || coverageAreaShape === 'FREEHAND')
      return
    if (!check.confirmed && !confirmedAddress && !sameSavedArea) return
    const nextAddress = confirmedAddress ?? address
    if (sameSavedArea) {
      setAreaMode(false)
      return
    }
    const changed =
      JSON.stringify(coverageArea.coordinates) !==
      JSON.stringify(body?.area.coverageArea.coordinates)
    if (
      changed &&
      objects.length &&
      !(await askOrder(
        tr('Kiểm tra lại', 'Recheck'),
        tr(
          'Giữ các đối tượng và kiểm tra lại với khu vực mới?',
          'Keep objects and check them against the new area?',
        ),
      ))
    )
      return
    change({
      catalogVersion: catalog.version,
      area: {
        coverageArea,
        coverageAreaCenter,
        coverageAreaShape,
        radiusM,
        address: nextAddress,
      },
      objects,
      reasons: body?.reasons,
      step: 'OBJECTS',
    })
    setAreaMode(false)
  }

  async function continueArea() {
    if (sameSavedArea) {
      setAreaMode(false)
      return
    }
    if (check.confirmed) {
      await chooseArea()
      return
    }
    const verified = await check.confirm()
    if (verified) await chooseArea(verified.address)
  }
  function patch(changes: Partial<Item>) {
    update(
      objects.map((x) => (x.id === active ? { ...x, ...changes } : x)),
      body?.schemaVersion === 2 ? serviceDelay.text : 2000,
    )
  }
  const size =
    coverageAreaMetrics(
      polygons(selected?.geometry ?? null)[0] ?? body?.area.coverageArea,
    )?.areaM2 ?? 0
  const confirmedInfo = ready
    ? Object.fromEntries(
        objects.map((o) => {
          const kind = catalog.types.find((t) => t.code === o.typeCode)
          const area =
            report?.zones.find((z) => z.id === o.id)?.areaM2 ??
            (o.typeCode === 'WHOLE_AREA' ? size : undefined)
          return [
            o.id,
            {
              type: kind ? tr(kind.nameVi, kind.nameEn) : undefined,
              area: area ? areaLabel(area) : undefined,
            },
          ]
        }),
      )
    : {}
  useEffect(
    () => onStep(picking ? 2 : areaMode ? 0 : 1),
    [picking, areaMode, onStep],
  )
  return (
    <div
      style={{ display: 'contents' }}
      inert={selecting || uploading || pending}
    >
      {context}
      {allocation && saved && body?.schemaVersion === 2 && (
        <AllocationDialog
          {...{ saved, body, tr }}
          items={allocation}
          cancel={() => {
            assign(undefined)
            select(
              body.objects.find((i) => !allocation.some((n) => n.id === i.id))
                ?.id,
            )
          }}
          accept={(next) => {
            assign(undefined)
            change(next)
          }}
        />
      )}
      {quick && quick.after === body && !saving ? (
        <div className="od-undo-notice" role="status">
          {tr('Đã bỏ đối tượng', 'Object removed')}
          <UndoButton
            short
            tr={tr}
            disabled={false}
            onClick={() => {
              change(quick.before)
              select(quick.selected)
            }}
          />
        </div>
      ) : (
        available &&
        !readOnly && (
          <div className={removed ? 'od-undo-notice' : 'od-undo-row'}>
            {removed && (
              <span role="status">
                {tr('Đã bỏ đối tượng', 'Object removed')}
              </span>
            )}
            <UndoButton
              short={removed}
              tr={tr}
              onClick={() => void recover()}
              disabled={
                !!(
                  saving ||
                  dirty ||
                  editing ||
                  drawing ||
                  areaMode ||
                  failure?.conflict ||
                  stale ||
                  pending
                )
              }
            />
          </div>
        )
      )}
      {failure && (
        <Alert
          type="error"
          message={
            failure.conflict
              ? tr(
                  'Thông tin hoặc cấu hình đã được cập nhật mới hơn. Nhấn “Tải bản mới nhất” để đồng bộ.',
                  'Draft or settings have been updated. Reload the latest version to sync.',
                )
              : failure.message || tr('Không thể cập nhật', 'Save failed')
          }
          action={
            failure.conflict ? (
              <Button
                loading={reloading}
                onClick={() => {
                  setReloading(true)
                  void api
                    .get(id)
                    .then((latest) => {
                      setSaved(latest)
                      setBody(latest.body)
                      select(
                        latest.body.objects.find((o) => o.id === active)?.id ??
                          latest.body.objects[0]?.id,
                      )
                      fail(undefined)
                    })
                    .catch(() => fail({ ...failure, conflict: false }))
                    .finally(() => setReloading(false))
                }}
              >
                {tr('Tải bản mới nhất', 'Reload latest')}
              </Button>
            ) : (
              <Button onClick={() => fail(undefined)}>
                {tr('Thử lại', 'Retry')}
              </Button>
            )
          }
        />
      )}
      {stale && body && !readOnly && (
        <Alert
          type="warning"
          message={tr(
            'Danh mục đã thay đổi. Kiểm tra lại loại và câu trả lời trước khi lưu.',
            'Catalog changed. Review types and answers before saving.',
          )}
          action={
            <Button
              onClick={() =>
                change({
                  ...body,
                  catalogVersion: catalog.version,
                  step: 'OBJECTS',
                })
              }
            >
              {tr('Kiểm tra lại', 'Revalidate')}
            </Button>
          }
        />
      )}
      {picking ? (
        <>
          <ServicePicker onServices={rememberServices}
            editObjects={() => update(objects)}
            upgrade={(choices, extras) =>
              upgrade({ id: saved.id, version: saved.version, choices, ...extras })
            }
            onApplied={(result) => {
              refreshUndo()
              setSaved(result)
              setBody(result.body)
              fail(undefined)
            }}
            photoLimits={catalog.settings}
            lockUpload={setUploading}
            tr={tr}
            saved={saved}
            body={body}
            change={change}
            busy={dirty || saving || !!failure}
            failed={!!failure}
            types={Object.fromEntries(
              catalog.types.map((t) => [t.code, tr(t.nameVi, t.nameEn)]),
            )}
          />
        </>
      ) : readOnly && saved ? (
        <section className="od-panel">
          <h3>{saved.body.area.address}</h3>
          <p>
            {tr(
              'Nháp dịch vụ đang ở chế độ chỉ đọc.',
              'Service draft is read-only.',
            )}
          </p>
          {!features?.read &&
            saved.body.objects.map((item) => <p key={item.id}>{item.name}</p>)}
          {features?.read && (
            <ServicePreview
              key={saved.version}
              draft={saved}
              info={confirmedInfo}
              tr={tr}
              canWrite={false}
              change={change}
            />
          )}
        </section>
      ) : areaMode || !body ? (
        <>
          <LocationStep
            form={f.form}
            errors={f.errors}
            update={f.update}
            check={check}
          />
          <div className="od-bar od-next">
            {body && (
              <Button onClick={() => setAreaMode(false)}>
                {tr('Quay lại', 'Back')}
              </Button>
            )}
            <Button
              type="primary"
              loading={check.busy}
              disabled={!sameSavedArea && !check.confirmed && !check.canCheck}
              onClick={() => void continueArea()}
            >
              {tr('Tiếp tục', 'Continue')}
            </Button>
          </div>
        </>
      ) : (
        <>
          {ready ? (
            <div className="od-panel oc-confirmed">
              <div className="oc-heading">
                <CheckOutlined aria-hidden="true" />
                <h3>{tr('Đã xác nhận đối tượng', 'Objects confirmed')}</h3>
                <span>{objects.length}</span>
                <Button onClick={() => update(objects)}>
                  {tr('Chỉnh sửa', 'Edit')}
                </Button>
              </div>
              {(!saved || !features?.read) && (
                <div className="oc-list">
                  {objects.map((item) => (
                    <ConfirmedObject
                      key={item.id}
                      item={item}
                      info={confirmedInfo[item.id]}
                      tr={tr}
                    />
                  ))}
                </div>
              )}
              {saved && features?.read && (
                <ServicePreview
                  key={saved.version}
                  draft={saved}
                  tr={tr}
                  change={change}
                  info={confirmedInfo}
                  canWrite={features.draft}
                />
              )}
              {!features?.draft && objects.length === 1 && saved && proceed && (
                <Button type="primary" onClick={() => proceed(saved)}>
                  {tr('Chọn dịch vụ', 'Choose service')}
                </Button>
              )}
            </div>
          ) : (
            <>
              <div className="od-bar od-object-actions">
                {whole ? (
                  <strong>
                    <EnvironmentOutlined />
                    {tr('Giám sát toàn khu vực', 'Monitor the entire area')}
                  </strong>
                ) : (
                  <strong>
                    <ApartmentOutlined /> {objects.length}/
                    {catalog.settings.objectLimit} {tr('đối tượng', 'objects')}
                  </strong>
                )}
                {!whole && (
                  <Button
                    disabled={editing || drawing}
                    onClick={() =>
                      replace([
                        {
                          id: crypto.randomUUID(),
                          typeCode: 'WHOLE_AREA',
                          name: tr('Toàn khu vực', 'Whole area'),
                          description: '',
                          shape: 'WHOLE_AREA',
                          geometry: null,
                          answers: {},
                        },
                      ])
                    }
                  >
                    {tr('Toàn khu vực', 'Whole area')}
                  </Button>
                )}
                <Button
                  disabled={
                    editing ||
                    drawing ||
                    (!whole && objects.length >= catalog.settings.objectLimit)
                  }
                  onClick={() => setDrawing(true)}
                >
                  {tr('Tự vẽ', 'Draw manually')}
                </Button>
              </div>
              {catalog.settings.osmEnabled &&
                saved &&
                !whole &&
                !stale &&
                JSON.stringify(saved.body.area.coverageArea.coordinates) ===
                  JSON.stringify(body.area.coverageArea.coordinates) && (
                  <div hidden={drawing || editing}>
                    <OsmPanel
                      key={JSON.stringify(
                        saved.body.area.coverageArea.coordinates,
                      )}
                      draft={saved}
                      catalog={catalog}
                      tr={tr}
                      report={report}
                      pending={
                        saving ||
                        dirty ||
                        selecting ||
                        editing ||
                        drawing ||
                        !!failure
                      }
                      editArea={editArea}
                      choose={chooseSuggestion}
                    />
                  </div>
                )}
              {objects.length >= catalog.settings.warnAt && (
                <Alert
                  type="warning"
                  message={tr(
                    'Đã gần hoặc đạt giới hạn đối tượng.',
                    'Approaching the object limit.',
                  )}
                />
              )}
              {checkError && !whole && (
                <Alert
                  type="warning"
                  message={tr(
                    'Chưa kiểm tra được hình học',
                    'Geometry check failed',
                  )}
                  action={
                    <Button onClick={() => recheck((x) => x + 1)}>
                      {tr('Thử lại', 'Retry')}
                    </Button>
                  }
                />
              )}
              {blocked && (
                <Alert
                  type="warning"
                  message={tr(
                    'Xử lý hình vượt biên hoặc quan hệ chưa xác nhận trước khi tiếp tục.',
                    'Resolve boundaries or outstanding confirmations first.',
                  )}
                />
              )}
              {!!report?.zones.length &&
                report.zones.every((z) => z.status === 'OUTSIDE') &&
                body.schemaVersion === 2 && (
                  <Alert
                    type="info"
                    message={tr(
                      'Tất cả đối tượng đều nằm ngoài khu vực. Bạn có thể hoàn tác hoặc chọn lại khu vực.',
                      'All objects are outside the area. Undo or start another draft if space is available.',
                    )}
                  />
                )}
              {drawing ? (
                <Drawing
                  body={body}
                  catalog={catalog}
                  existing={redraw ? selected : undefined}
                  tr={tr}
                  cancel={() => {
                    setRedraw(false)
                    setDrawing(false)
                  }}
                  add={(item) => {
                    if (redraw && selected) {
                      apply([
                        {
                          ...selected,
                          shape: item.shape,
                          geometry: item.geometry,
                        },
                      ])
                      setRedraw(false)
                    } else if (whole) replace([item])
                    else {
                      update([...objects, item])
                      select(item.id)
                    }
                    setDrawing(false)
                  }}
                />
              ) : (
                <div className={whole ? 'od-whole' : 'od-grid'}>
                  {whole ? (
                    <section className="od-panel od-whole-map">
                      <div className="od-bar">
                        <h3>{tr('Phạm vi giám sát', 'Monitoring area')}</h3>
                        <strong>
                          {size.toLocaleString(tr('vi-VN', 'en-US'), {
                            maximumFractionDigits: 1,
                          })}{' '}
                          m²
                        </strong>
                      </div>
                      <AreaPreview body={body} options={[]} />
                    </section>
                  ) : (
                    <div
                      className="od-list od-object-list"
                      role="group"
                      aria-label={tr('Đối tượng đã chọn', 'Selected objects')}
                    >
                      {!objects.length && (
                        <p>
                          {tr(
                            'Chọn toàn khu vực hoặc tự vẽ từng đối tượng bên trong.',
                            'Choose the entire area or draw individual objects.',
                          )}
                        </p>
                      )}
                      {objects.length > 0 && (
                        <h3>
                          {tr('Đối tượng đã chọn', 'Selected objects')} ·{' '}
                          {objects.length}
                        </h3>
                      )}
                      {objects.map((x) => {
                        const { Icon } = exampleFor(x.typeCode, tr)
                        return (
                          <button
                            key={x.id}
                            disabled={editing}
                            aria-pressed={active === x.id}
                            onClick={() => select(x.id)}
                          >
                            <Icon aria-hidden="true" />
                            <span>
                              {x.name.trim() || x.typeCode}
                              {report?.zones
                                .filter((z) => z.id === x.id)
                                .map((z) => (
                                  <small
                                    key={z.id}
                                    style={{ display: 'block' }}
                                  >
                                    {zoneText(z, tr)} · {areaLabel(z.areaM2)}{' '}
                                    {report.pairs.some(
                                      (p) =>
                                        (p.a === x.id || p.b === x.id) &&
                                        p.decision !== 'ALLOW',
                                    )
                                      ? '⚠'
                                      : ''}
                                  </small>
                                ))}
                              {(!x.name.trim() ||
                                (x.typeCode === 'OTHER' &&
                                  !x.description.trim()) ||
                                catalog.types
                                  .find((t) => t.code === x.typeCode)
                                  ?.fields.some(
                                    (b) =>
                                      b.required && !x.answers[b.fieldCode],
                                  )) && (
                                <small>
                                  {' '}
                                  · {tr('Thiếu dữ liệu', 'Incomplete')}
                                </small>
                              )}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                  {selected && (
                    <div
                      className={whole ? 'od-panel' : 'od-panel od-object-form'}
                      key={selected.id}
                    >
                      <div className="od-bar">
                        {whole ? (
                          <h3>{tr('Thông tin khu vực', 'Area details')}</h3>
                        ) : (
                          <div className="od-type-title">
                            <ObjectIcon aria-hidden="true" />
                            <div>
                              <h3>
                                {selected.name.trim() ||
                                  (type
                                    ? tr(type.nameVi, type.nameEn)
                                    : selected.typeCode)}
                              </h3>
                              <small>{areaLabel(zone?.areaM2 ?? size)}</small>
                            </div>
                          </div>
                        )}
                        <Button
                          danger
                          disabled={editing}
                          onClick={async () => {
                            if (
                              await askOrder(
                                tr('Bỏ đối tượng', 'Remove object'),
                                tr('Bỏ đối tượng này?', 'Remove object?'),
                                true,
                              )
                            ) {
                              const rest = objects.filter(
                                (x) => x.id !== active,
                              )
                              const remaining = rest.map((o) =>
                                o.parentId === active
                                  ? { ...o, parentId: null }
                                  : o,
                              )
                              if (body.schemaVersion === 2) update(remaining)
                              else {
                                // Before service selection there is no server recovery point.
                                // Defer this save until the undo window ends or another edit starts.
                                const after: Body = {
                                  ...body,
                                  step: 'OBJECTS',
                                  objects: remaining,
                                }
                                change(after, 5000)
                                setQuick({
                                  before: body,
                                  after,
                                  selected: selected.id,
                                })
                              }
                              select(rest[0]?.id)
                            }
                          }}
                        >
                          {tr('Bỏ đối tượng', 'Remove object')}
                        </Button>
                      </div>
                      {selected.geometry && (
                        <>
                          <details
                            className="od-advanced"
                            open={
                              zone && zone.status !== 'INSIDE'
                                ? true
                                : undefined
                            }
                          >
                            <summary
                              onClick={(e) => {
                                if (editing) e.preventDefault()
                              }}
                            >
                              {tr(
                                'Điều chỉnh nâng cao',
                                'Advanced adjustments',
                              )}
                            </summary>
                            <div className="od-source-tools">
                              {zone?.origin?.osmKey && (
                                <div className="od-bar">
                                  <a
                                    href={
                                      'https://www.openstreetmap.org/' +
                                      zone.origin.osmKey
                                    }
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    {tr(
                                      'Xem trên OpenStreetMap',
                                      'View on OpenStreetMap',
                                    )}
                                  </a>
                                  <span>
                                    {zone.source === 'OSM_EDITED'
                                      ? tr('Đã chỉnh sửa', 'Edited')
                                      : zone.source === 'MANUAL'
                                        ? tr(
                                            'Đã chuyển sang tự vẽ',
                                            'Converted to manual',
                                          )
                                        : null}
                                  </span>
                                  {zone.source !== 'MANUAL' &&
                                    type?.allowManual && (
                                      <Button
                                        disabled={
                                          saving ||
                                          dirty ||
                                          editing ||
                                          !!failure?.conflict
                                        }
                                        onClick={async () => {
                                          if (
                                            !saved ||
                                            !(await askOrder(
                                              tr(
                                                'Chuyển sang tự vẽ',
                                                'Draw manually',
                                              ),
                                              tr(
                                                'Chuyển sang tự vẽ và giữ lịch sử nguồn? Hình tự vẽ có tối đa 100 đỉnh.',
                                                'Convert to manual and retain source history? Manual shapes allow 100 vertices.',
                                              ),
                                            ))
                                          )
                                            return
                                          lock(true)
                                          try {
                                            const result =
                                              body.schemaVersion === 2
                                                ? await review(
                                                    saved,
                                                    {
                                                      ...body,
                                                      step: 'OBJECTS',
                                                    },
                                                    selected.id,
                                                  )
                                                : await api.save(
                                                    id,
                                                    saved.version,
                                                    {
                                                      ...body,
                                                      step: 'OBJECTS',
                                                    },
                                                    selected.id,
                                                  )
                                            if (!result) return
                                            setSaved(result)
                                            setBody(result.body)
                                            fail(undefined)
                                          } catch (e) {
                                            fail({
                                              message:
                                                e instanceof Error
                                                  ? e.message
                                                  : '',
                                              conflict:
                                                e instanceof ApiError &&
                                                e.status === 409,
                                            })
                                          } finally {
                                            lock(false)
                                          }
                                        }}
                                      >
                                        {tr(
                                          'Chuyển sang tự vẽ',
                                          'Convert to manual',
                                        )}
                                      </Button>
                                    )}
                                </div>
                              )}
                              <Checkbox
                                checked={!!selected.aggregate}
                                onChange={(e) =>
                                  patch({ aggregate: e.target.checked })
                                }
                              >
                                {tr(
                                  'Đại diện toàn bộ khuôn viên',
                                  'Represents entire site',
                                )}
                              </Checkbox>
                            </div>
                            <GeometryEditor
                              key={
                                selected.id +
                                JSON.stringify(selected.geometry.coordinates)
                              }
                              item={selected}
                              body={body}
                              zone={zone}
                              report={report}
                              tr={tr}
                              id={id}
                              version={saved?.version ?? 0}
                              pending={dirty || saving || !report}
                              apply={apply}
                              redraw={() => {
                                setRedraw(true)
                                setDrawing(true)
                              }}
                              editing={setEditing}
                            />
                          </details>
                          <Relations
                            item={selected}
                            body={body}
                            report={report}
                            tr={tr}
                            patch={patch}
                            reason={(key, text) => {
                              const reasons = { ...body.reasons }
                              if (text.trim()) reasons[key] = text
                              else delete reasons[key]
                              change(
                                { ...body, step: 'OBJECTS', reasons },
                                2000,
                              )
                            }}
                          />
                        </>
                      )}
                      {type && (zone?.areaM2 ?? size) < type.warnAreaM2 && (
                        <Alert
                          type="warning"
                          message={tr(
                            'Diện tích nhỏ hơn mức khuyến nghị.',
                            'Below recommended area.',
                          )}
                        />
                      )}
                      {!whole && (
                        <div className="od-field od-object-type">
                          <strong>{tr('Loại đối tượng', 'Object type')}</strong>
                          <Select
                            aria-label={tr('Loại đối tượng', 'Object type')}
                            value={selected.typeCode}
                            options={catalog.types
                              .filter(
                                (t) =>
                                  t.allowManual ||
                                  zone?.source === 'OSM' ||
                                  zone?.source === 'OSM_EDITED',
                              )
                              .map((t) => ({
                                label: tr(t.nameVi, t.nameEn),
                                value: t.code,
                              }))}
                            onChange={async (code) => {
                              const allowed = new Set(
                                catalog.types
                                  .find((t) => t.code === code)
                                  ?.fields.map((f) => f.fieldCode),
                              )
                              const answers = { ...selected.answers }
                              const lost = Object.keys(answers).filter(
                                (k) => !allowed.has(k),
                              )
                              if (
                                lost.length &&
                                !(await askOrder(
                                  tr('Đổi loại', 'Change type'),
                                  tr(
                                    'Bỏ các trường sau khi đổi loại? ',
                                    'Remove these fields on type change? ',
                                  ) +
                                    lost
                                      .map((k) => {
                                        const f = catalog.fields.find(
                                          (f) => f.code === k,
                                        )
                                        return f ? tr(f.nameVi, f.nameEn) : k
                                      })
                                      .join(', '),
                                ))
                              )
                                return
                              for (const k of lost) delete answers[k]
                              patch({ typeCode: code, answers })
                            }}
                          />
                        </div>
                      )}
                      <DynamicFields
                        item={selected}
                        catalog={catalog}
                        tr={tr}
                        patch={patch}
                      />
                      <ReferencePhotos
                        draftId={id}
                        item={selected}
                        objects={objects}
                        savedIds={
                          saved?.body.objects.find((x) => x.id === selected.id)
                            ?.referenceIds ?? []
                        }
                        tr={tr}
                        limits={catalog.settings}
                        disabled={
                          !saved ||
                          dirty ||
                          saving ||
                          !!failure ||
                          !!stale ||
                          editing ||
                          drawing
                        }
                        lock={setUploading}
                        change={(referenceIds) =>
                          update(
                            objects.map((x) =>
                              x.id === selected.id ? { ...x, referenceIds } : x,
                            ),
                          )
                        }
                      />
                    </div>
                  )}
                </div>
              )}
              <div className="od-bar od-next">
                <Button
                  disabled={editing || drawing || continuing || !!stale}
                  onClick={editArea}
                >
                  {tr('Quay lại', 'Back')}
                </Button>
                <Button
                  type="primary"
                  loading={continuing}
                  disabled={
                    editing ||
                    drawing ||
                    continuing ||
                    !objects.length ||
                    !!stale ||
                    !!failure?.conflict ||
                    !!blocked ||
                    (!whole && (!report || dirty))
                  }
                  onClick={() => void continueToServices()}
                >
                  {tr('Tiếp tục', 'Continue')}
                </Button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
