import { orderV2Flag } from '../../../../../config/env'
import { AgreementSection } from '../components/AgreementSection'
import type { FormState } from '../../../lib/createOrder/types'
import {
  FileSearchOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons'
import { Card } from '../../../components/common/ui'
import { monitoringAuthorizationMessages } from '../components/MonitoringAuthorizationSection.messages'
import { EstimateCard } from './EstimateCard'
import './OrderPreflight.css'
import { SiteInformation, initialSite, type Site } from './SiteInformation'
import { ScheduleStep } from '../components/ScheduleStep'
import { customerApi } from '../../../api/customerApi'
import { todayPlus } from '../../../lib/createOrder/format'
import {
  customPreferredTimeParts,
  customPreferredTimeOption,
  suggestedTimeWindows,
  timeWindowLabel,
} from '../../../lib/createOrder/customPreferredTime'
import { SubmitOrder } from './SubmitOrder'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Button, Input } from 'antd'
import { apiRequest, ApiError } from '../../../../../shared/api/httpClient'
import { OrderFileUploader } from '../../../../../shared/components/OrderFileUploader'
import type { Tr } from '../objects/draft'
import type { View } from './ChecklistWorkspace'

import { cachedOrder, rememberOrder } from '../objects/orderSession'

export type Details = {
  site?: Site
  startTime: string | null
  endTime: string | null
  fromDate: string | null
  toDate: string | null
  flexible: boolean
  noticeHours: number | null
  contact: string | null
  phone: string | null
  access: string | null
  recurring: boolean
}
type Context = {
  referenceItem?: string
  orderVersion?: number | null
  revision: number
  round: string
  item: string
  details: Details
  policy: string
  terms: { code: string; vi: string; en: string }[]
}
type Review = {
  revision: number
  ready: boolean
  warnings: string[]
  warningToken: string
  errors: string[]
  unknown: number
  advice: boolean
}

// Keep the legacy access code for the API without asking for a second role.
function withSiteAccess(details: Details): Details {
  const site = details.site
  const role = site?.relationship
  return {
    ...details,
    recurring: false,
    flexible: false,
    noticeHours: null,
    // Earlier sessions may have cached customer-supplied flight settings.
    site: site && {
      description: site.description,
      flightPurpose: site.flightPurpose,
      otherPurpose: site.otherPurpose,
      accessNotes: site.accessNotes,
      relationship: site.relationship,
      otherRelationship: site.otherRelationship,
      authorized: site.authorized,
    },
    access:
      role === 'OWNER'
        ? 'OWNER'
        : role === 'AUTHORIZED_PERSON'
          ? 'AUTHORIZED'
          : role
            ? 'UNKNOWN'
            : null,
  }
}

export function OrderPreflight({
  onEditorBusy,
  id,
  view,
  onBack,
  tr,
}: {
  id: string
  onEditorBusy?: (busy:boolean)=>void
  onBack?: () => void
  view: View
  tr: Tr
}) {
  const [page, go] = useState(0)
  const [minimumNoticeDays, setNotice] = useState(7)
  const [custom, setCustom] = useState(false)
  useEffect(() => {
    const ctrl = new AbortController()
    void customerApi
      .getFlightScheduleSettings(ctrl.signal)
      .then(({ minimumNoticeDays: days }) => {
        if (
          !ctrl.signal.aborted &&
          Number.isInteger(days) &&
          days >= 1 &&
          days <= 365
        )
          setNotice(days)
      })
      .catch(() => {
        /* Use the same seven-day fallback as the original wizard. */
      })
    return () => ctrl.abort()
  }, [])
  const pages = [
    tr('Hiện trường', 'Site'),
    tr('Lịch bay', 'Flight schedule'),
    tr('Rà soát và gửi', 'Review & submit'),
  ]
  const path = '/api/order-drafts/' + encodeURIComponent(id) + '/preflight'
  const [ctx, set] = useState<Context>()
  const [busy, wait] = useState(false)
  useEffect(()=>{onEditorBusy?.(busy)},[busy,onEditorBusy])
  const [invalidKey, flag] = useState('')
  const [problem, fail] = useState('')
  const [review, result] = useState<Review>()
  const [agreement, agree] = useState<
    Pick<FormState, 'termsAccepted' | 'policyConsent'>
  >({ termsAccepted: false })
  const [policyError, setPolicyError] = useState('')
  function resetAgreement(message = '') {
    agree({ termsAccepted: false })
    setPolicyError(message)
    result(undefined)
    confirm(false)
  }
  const [ack, confirm] = useState(false)
  const [authReady, filesReady] = useState(false)
  const [referenceReady, reference] = useState(false)
  const files = authReady && (!ctx?.referenceItem || referenceReady)
  useEffect(() => {
    if (!files) {
      result(undefined)
      confirm(false)
    }
  }, [files])
  const root = useRef<HTMLElement>(null)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  const body = view.body
  const d = ctx?.details
  const timeId =
    d?.startTime || d?.endTime || custom
      ? 'CUSTOM:' +
        (d?.startTime?.slice(0, 5) ?? '') +
        '-' +
        (d?.endTime?.slice(0, 5) ?? '')
      : ''
  const time =
    suggestedTimeWindows.find((t) => t.id === timeId) ??
    customPreferredTimeOption(timeId)
  const labels: Record<string, string> = {
    flightPurpose: tr('Mục đích chuyến bay', 'Flight purpose'),
    accessNotes: tr('Hướng dẫn vào hiện trường', 'Site access instructions'),
    relationship: tr('Quan hệ với khu vực', 'Relationship to site'),
    authorized: tr('Xác nhận quyền giám sát', 'Monitoring authorization'),
    startTime: tr('Giờ bắt đầu (Việt Nam)', 'Start time (Vietnam)'),
    endTime: tr('Giờ kết thúc (Việt Nam)', 'End time (Vietnam)'),
    fromDate: tr('Từ ngày', 'From date'),
    toDate: tr('Đến ngày', 'To date'),

    contact: tr('Người liên hệ tại hiện trường', 'Site contact'),
    phone: tr('Số điện thoại', 'Phone'),
    access: tr('Quan hệ của bạn với khu vực', 'Your relationship to the area'),
    documents: tr('Giấy tờ ủy quyền', 'Authorization documents'),
    warnings: tr('Xác nhận cảnh báo', 'Acknowledge warnings'),
    area: tr('Khu vực', 'Area'),
    objects: tr('Đối tượng', 'Objects'),
    checklists: tr('Hạng mục', 'Items'),
  }
  const messages: Record<string, string> = {
    DUPLICATE: tr(
      'Bạn có đơn khác trùng thời gian và giao khu vực. Nếu đây là lần giám sát tiếp theo, bạn vẫn có thể tiếp tục.',
      'Another order overlaps this area and date range. Recurring work can proceed.',
    ),
    ACCESS: tr(
      'Cần quản lý tư vấn quyền tiếp cận.',
      'Manager advice on site access is needed.',
    ),
    REGION: tr(
      'Cần kiểm tra lại điều kiện khu vực.',
      'Recheck site conditions.',
    ),
    CHECKLIST: tr(
      'Vui lòng xem lại các cảnh báo ở bước hạng mục.',
      'Review the warnings in the items step.',
    ),
  }
  const openContext = useCallback(
    async (signal: AbortSignal) => {
      const latest = await apiRequest<Context>(
        path + '/open?version=' + view.version,
        { method: 'POST', signal },
      )
      if (signal.aborted) return
      const saved = cachedOrder(id)?.review
      if (
        saved?.version === view.version &&
        saved.revision === latest.revision &&
        saved.page &&
        saved.page <= 3 &&
        saved.page > 0
      )
        // Session indexes retain the former documents slot for existing orders.
        go(saved.page === 2 ? 0 : saved.page === 3 ? 2 : saved.page)
      const details =
        saved?.version === view.version && saved.revision === latest.revision
          ? saved.details
          : latest.details
      set({ ...latest, details: withSiteAccess(details) })
    },
    [id, path, view.version],
  )
  useEffect(() => {
    const ctrl = new AbortController()
    void openContext(ctrl.signal).catch(() => {
      if (!ctrl.signal.aborted)
        fail(
          tr('Chưa tải được thông tin đơn.', 'Could not load request details.'),
        )
    })
    return () => ctrl.abort()
  }, [openContext, tr])
  useEffect(() => {
    if (ctx)
      rememberOrder(id, {
        review: {
          version: view.version,
          revision: ctx.revision,
          details: ctx.details,
          page: page === 2 ? 3 : page,
        },
      })
  }, [ctx, id, view.version, page])
  function edit(patch: Partial<Details>) {
    if (ctx)
      set({ ...ctx, details: withSiteAccess({ ...ctx.details, ...patch }) })
    resetAgreement()
    flag('')
    fail('')
  }
  useEffect(() => {
    if (onEditorBusy) {
      root.current?.querySelector<HTMLButtonElement>('nav button[aria-current]')?.focus({ preventScroll: true })
    }
    root.current?.scrollIntoView?.({ block: 'start' })
  }, [page, onEditorBusy])
  function focus(key: string) {
    if (ctx?.terms.some((t) => t.code === key)) key = 'agreement'
    if (key === 'access') key = 'relationship'
    const step = [
      'flightPurpose',
      'accessNotes',
      'relationship',
      'authorized',
      'access',
      'contact',
      'phone',
    ].includes(key)
      ? 0
      : ['fromDate', 'toDate', 'startTime', 'endTime'].includes(key)
        ? 1
        : key === 'documents'
          ? 0
          : 2
    go(step)
    requestAnimationFrame(() => {
      const node = Array.from(
        root.current?.querySelectorAll<HTMLElement>('[data-field]') ?? [],
      ).find((el) => el.dataset.field === key)
      const selector =
        key === 'fromDate'
          ? '#co-from'
          : key === 'toDate'
            ? '#co-to'
            : key === 'startTime' || key === 'endTime'
              ? '#co-time'
              : null
      if (!node && selector)
        root.current?.querySelector<HTMLElement>(selector)?.focus()
      node?.scrollIntoView?.({ block: 'center' })
      node?.querySelector<HTMLElement>('input,select,textarea')?.focus()
    })
  }
  function error(key: string) {
    return key === invalidKey ? (
      <small className="wide od-field-error" role="alert">
        {problem}
      </small>
    ) : null
  }
  const roles =
    monitoringAuthorizationMessages[tr('vi', 'en') === 'vi' ? 'vi' : 'en']
      .relationships
  function next() {
    if (!d) return
    const site = d.site ?? initialSite
    const earliest = todayPlus(minimumNoticeDays)
    function invalid(key: string) {
      flag(key)
      fail(tr('Vui lòng kiểm tra lại', 'Please check') + ' · ' + labels[key])
      focus(key)
    }
    if (page === 0) {
      if (
        !site.flightPurpose ||
        (site.flightPurpose === 'OTHER' && !site.otherPurpose?.trim())
      )
        return invalid('flightPurpose')
      if (!site.accessNotes?.trim()) return invalid('accessNotes')
      if (
        !site.relationship ||
        (site.relationship === 'OTHER' && !site.otherRelationship?.trim())
      )
        return invalid('relationship')
      if (!site.authorized) return invalid('authorized')
      if (!d.contact?.trim()) return invalid('contact')
      if (!/^\+?[0-9]{8,15}$/.test((d.phone ?? '').replace(/[ .()-]/g, '')))
        return invalid('phone')
    }
    if (page === 1) {
      if (!d.fromDate || d.fromDate < earliest) return invalid('fromDate')
      if (!d.toDate || d.toDate < d.fromDate) return invalid('toDate')
      if (!d.startTime) return invalid('startTime')
      if (!d.endTime || d.endTime.slice(0, 5) <= d.startTime.slice(0, 5))
        return invalid('endTime')
    }
    flag('')
    fail('')
    go(page + 1)
  }
  const submitEnabled = orderV2Flag(import.meta.env.VITE_ORDER_V2_SUBMIT_ENABLED)
  async function run() {
    if (ctx && (!agreement.termsAccepted || !agreement.policyConsent)) {
      setPolicyError(
        tr(
          'Vui lòng đọc và đồng ý với điều khoản trước khi tiếp tục.',
          'Please read and agree to the policies to continue.',
        ),
      )
      focus('agreement')
      return
    }
    const ctrl = new AbortController()
    active.current = ctrl
    wait(true)
    flag('')
    fail('')
    try {
      if (!ctx) {
        await openContext(ctrl.signal)
      } else {
        const data = await apiRequest<Review>(path + '/preview', {
          method: 'POST',
          signal: ctrl.signal,
          body: {
            version: view.version,
            revision: ctx.revision,
            details: { ...ctx.details, site: ctx.details.site ?? initialSite },
            policy: ctx.policy,
            accepted:
              agreement.termsAccepted && agreement.policyConsent
                ? ['POLICY']
                : [],
            warningToken: ack ? review?.warningToken : null,
          },
        })
        if (ctrl.signal.aborted) return
        set({ ...ctx, revision: data.revision })
        if (data.errors.includes('warnings')) confirm(false)
        result(data)
        if (data.errors.length) focus(data.errors[0])
        else if (
          data.ready &&
          agreement.policyConsent &&
          (!data.warnings.length || ack)
        ) {
          return {
            revision: data.revision,
            policyConsent: agreement.policyConsent,
          }
        }
      }
    } catch (e) {
      result(undefined)
      confirm(false)
      fail(
        e instanceof ApiError && e.status === 409
          ? tr(
              'Yêu cầu đã thay đổi. Hãy tải lại.',
              'Draft changed. Reload to continue.',
            )
          : tr(
              'Không thể rà soát. Kiểm tra khu vực, dịch vụ, hạng mục và phiên bản đã lưu.',
              'Review failed. Check the area, services, items and saved version.',
            ),
      )
    } finally {
      if (!ctx || !submitEnabled) wait(false)
    }
  }
  return (
    <section ref={root} className="od-panel od-review">
      <nav aria-label={tr('Thông tin đơn', 'Order details')}>
        {pages.map((name, n) => (
          <button
            key={n}
            type="button"
            disabled={busy || n > page}
            aria-current={page === n ? 'step' : undefined}
            onClick={() => {
              flag('')
              fail('')
              go(n)
            }}
          >
            <b>{n < page ? '✓' : n + 1}</b>
            {name}
          </button>
        ))}
      </nav>
      {problem && !invalidKey && <Alert type="error" message={problem} />}
      {!ctx && !problem && (
        <p role="status">{tr('Đang tải thông tin…', 'Loading details…')}</p>
      )}
      {ctx && d && (
        <>
          <fieldset disabled={busy}>
            <div className="od-site-pair" hidden={page !== 0}>
              <SiteInformation
                tr={tr}
                site={d.site ?? initialSite}
                update={(site) => edit({ site })}
                error={error}
                contactFields={
                  <div className="od-schedule">
                    {(['contact', 'phone'] as const).map((k) => (
                      <label data-field={k} key={k}>
                        {labels[k]}
                        <span aria-hidden="true"> *</span>
                        <Input
                          placeholder={
                            k === 'phone'
                              ? '0901 234 567'
                              : tr('Họ tên', 'Full name')
                          }
                          aria-label={labels[k]}
                          required
                          type={k === 'phone' ? 'tel' : 'text'}
                          maxLength={k === 'phone' ? 32 : 120}
                          value={d[k] ?? ''}
                          onChange={(e) =>
                            edit({ [k]: e.target.value || null })
                          }
                        />
                        {error(k)}
                      </label>
                    ))}
                  </div>
                }
                proof={
                  <div data-field="documents">
                    <strong>
                      {labels.documents}
                      {d.access === 'AUTHORIZED' ? ' *' : ''}
                    </strong>
                    <OrderFileUploader
                      round={ctx.round}
                      item={ctx.item}
                      required={d.access === 'AUTHORIZED'}
                      onReadyChange={filesReady}
                    />
                  </div>
                }
                reference={
                  ctx.referenceItem && (
                    <OrderFileUploader
                      round={ctx.round}
                      item={ctx.referenceItem}
                      required={false}
                      onReadyChange={reference}
                    />
                  )
                }
              />
            </div>
            {page === 1 && (
              <ScheduleStep
                compact
                form={{
                  minimumNoticeDays,
                  preferredDateFrom: d.fromDate ?? '',
                  preferredDateTo: d.toDate ?? '',
                  preferredTimeId: timeId,
                }}
                errors={{
                  preferredDateFrom:
                    invalidKey === 'fromDate' ? problem : undefined,
                  preferredDateTo:
                    invalidKey === 'toDate' ? problem : undefined,
                  preferredTimeId: ['startTime', 'endTime'].includes(invalidKey)
                    ? problem
                    : undefined,
                }}
                time={time}
                preferredTimes={suggestedTimeWindows}
                update={(key, value) => {
                  if (key === 'preferredDateFrom')
                    edit({
                      fromDate: value || null,
                      ...(value &&
                      (!d.toDate || d.toDate < value || d.toDate === d.fromDate)
                        ? { toDate: value }
                        : {}),
                    })
                  else if (key === 'preferredDateTo')
                    edit({ toDate: value || null })
                  else {
                    const { start, end } = customPreferredTimeParts(value)
                    setCustom(value === 'CUSTOM:-')
                    edit({ startTime: start || null, endTime: end || null })
                  }
                }}
              />
            )}
            {page === 2 && (
              <>
                <div className="od-checkout">
                  <Card
                    icon={<FileSearchOutlined />}
                    title={tr('Rà soát yêu cầu', 'Review request')}
                  >
                    <div className="od-line" data-field="area">
                      <strong>{tr('Khu vực', 'Area')}</strong>
                      <span>{body.area.address}</span>
                    </div>
                    <div className="od-line">
                      <strong>{pages[0]}</strong>
                      <div>
                        {d.site?.relationship && (
                          <p>
                            {d.site.relationship === 'OTHER'
                              ? d.site.otherRelationship
                              : roles[
                                  d.site.relationship as keyof typeof roles
                                ]}
                          </p>
                        )}
                        <p>
                          {d.contact} · {d.phone}
                        </p>
                        <p>{d.site?.accessNotes}</p>
                        <p>{d.site?.description}</p>
                      </div>
                      <Button type="link" onClick={() => go(0)}>
                        {tr('Sửa', 'Edit')}
                      </Button>
                    </div>
                    <div className="od-line">
                      <strong>{pages[1]}</strong>
                      <div>
                        {[...new Set([d.fromDate, d.toDate])]
                          .map((day) => day?.split('-').reverse().join('/'))
                          .join(' – ')}
                        <p>{timeWindowLabel(d.startTime, d.endTime)}</p>
                      </div>
                      <Button type="link" onClick={() => go(1)}>
                        {tr('Sửa', 'Edit')}
                      </Button>
                    </div>
                    {(() => {
                      const orderOrderMap = body.checklistOrder ?? {}
                      const allWork = (body.checklistRequests ?? []).filter(
                        (r) => r.original.kind === 'WORK',
                      )
                      const objectCards = body.objects.map((o) => {
                        const serviceLabel = body.serviceApplications
                          .filter(
                            (a) =>
                              a.objectId === o.id &&
                              !body.suspendedApplications?.includes(
                                a.applicationId,
                              ),
                          )
                          .map((a) => {
                            const s = a.serviceId
                              ? body.serviceNames?.[a.serviceId]
                              : undefined
                            return s
                              ? tr(s.vi, s.en)
                              : (body.customServiceRequests.find(
                                  (c) => c.requestId === a.customRequestId,
                                )?.name ?? tr('Theo yêu cầu', 'Custom'))
                          })
                          .join(' · ')
                        const objWork = allWork
                          .map((r) => r.original)
                          .filter((r) =>
                            r.targets.some((t) => t.objectId === o.id),
                          )
                        const overridden = new Set(
                          objWork.map((r) => r.sourceCode).filter(Boolean),
                        )
                        const taskRows = body.preview.tasks
                          .filter(
                            (t) =>
                              t.objectId === o.id &&
                              t.sources.some((source) => source.selected) &&
                              !overridden.has(t.code),
                          )
                          .map((t) => ({
                            key: t.code,
                            label: tr(t.titleVi, t.titleEn),
                            images: t.evidence?.totals.images ?? 0,
                            videos: t.evidence?.totals.videos ?? 0,
                            seconds: t.evidence?.totals.seconds ?? 0,
                          }))
                        const workRows = objWork.map((w) => ({
                          key: w.requestId,
                          label: w.name,
                          images: w.images ?? 0,
                          videos: w.videos ?? 0,
                          seconds: w.videos
                            ? w.videos * (w.seconds ?? 0)
                            : (w.seconds ?? 0),
                        }))
                        const savedOrder = orderOrderMap[o.id] ?? []
                        const items = [...taskRows, ...workRows]
                          .map((entry, idx) => ({ entry, idx }))
                          .sort((a, b) => {
                            const ia = savedOrder.indexOf(a.entry.key)
                            const ib = savedOrder.indexOf(b.entry.key)
                            const ra = ia === -1 ? Number.MAX_SAFE_INTEGER : ia
                            const rb = ib === -1 ? Number.MAX_SAFE_INTEGER : ib
                            return ra !== rb ? ra - rb : a.idx - b.idx
                          })
                          .map((x) => x.entry)
                        const images = items.reduce((n, x) => n + x.images, 0)
                        const videos = items.reduce((n, x) => n + x.videos, 0)
                        return {
                          id: o.id,
                          name: o.name,
                          serviceLabel,
                          items,
                          images,
                          videos,
                        }
                      })
                      const totalItems = objectCards.reduce(
                        (n, c) => n + c.items.length,
                        0,
                      )
                      const totalImages = objectCards.reduce(
                        (n, c) => n + c.images,
                        0,
                      )
                      const totalVideos = objectCards.reduce(
                        (n, c) => n + c.videos,
                        0,
                      )
                      const orderLevelRequests = (
                        body.checklistRequests ?? []
                      ).filter(({ original }) =>
                        original.targets.some((t) => t.level === 'ORDER'),
                      )
                      return (
                        <>
                          <div className="od-line">
                            <strong>
                              {tr('Dịch vụ và hạng mục', 'Services & items')}
                            </strong>
                            <span className="od-scope-summary">
                              {[
                                `${body.objects.length} ${tr('đối tượng', 'objects')}`,
                                `${totalItems} ${tr('hạng mục', 'items')}`,
                                totalImages > 0
                                  ? `${totalImages} ${tr('ảnh', 'photos')}`
                                  : '',
                                totalVideos > 0 ? `${totalVideos} video` : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                            {onBack && (
                              <Button type="link" onClick={onBack}>
                                {tr('Sửa hạng mục', 'Edit items')}
                              </Button>
                            )}
                          </div>
                          <ul
                            data-field="objects"
                            className="od-compact-objects"
                          >
                            {objectCards.map((card) => (
                              <li key={card.id}>
                                <details className="od-object-details">
                                  <summary className="od-object-summary">
                                    <div className="od-object-main">
                                      <strong>{card.name}</strong>
                                      {card.serviceLabel && (
                                        <span className="od-object-service">
                                          {card.serviceLabel}
                                        </span>
                                      )}
                                    </div>
                                    <div className="od-object-counts">
                                      <span>
                                        {card.items.length}{' '}
                                        {tr('hạng mục', 'items')}
                                      </span>
                                      {card.images > 0 && (
                                        <span>
                                          {card.images} {tr('ảnh', 'photos')}
                                        </span>
                                      )}
                                      {card.videos > 0 && (
                                        <span>{card.videos} video</span>
                                      )}
                                    </div>
                                  </summary>
                                  <ul
                                    data-field="checklists"
                                    className="od-object-items"
                                  >
                                    {card.items.map((it) => (
                                      <li key={it.key}>
                                        <span>{it.label}</span>
                                        {(it.images > 0 || it.videos > 0) && (
                                          <small>
                                            {[
                                              it.images > 0
                                                ? `${it.images} ${tr('ảnh', 'photos')}`
                                                : '',
                                              it.videos > 0
                                                ? `${it.videos} video${it.seconds ? ` · ${it.seconds}s` : ''}`
                                                : '',
                                            ]
                                              .filter(Boolean)
                                              .join(' · ')}
                                          </small>
                                        )}
                                      </li>
                                    ))}
                                  </ul>
                                </details>
                              </li>
                            ))}
                          </ul>
                          {!!orderLevelRequests.length && (
                            <>
                              <h4>
                                {tr('Yêu cầu toàn đơn', 'Order-wide requests')}
                              </h4>
                              <ul>
                                {orderLevelRequests.map(
                                  ({ original, adviceStatus }) => (
                                    <li key={original.requestId}>
                                      {original.name} · {original.description}
                                      {original.location &&
                                        ' · ' + original.location}
                                      {adviceStatus === 'REQUESTED' &&
                                        tr(' · Cần tư vấn', ' · Advice needed')}
                                    </li>
                                  ),
                                )}
                              </ul>
                            </>
                          )}
                        </>
                      )
                    })()}
                  </Card>
                  <div className="od-side">
                    <EstimateCard tr={tr} />
                    <Card
                      title={tr('Điều khoản & bảo mật', 'Terms & privacy')}
                      icon={<SafetyCertificateOutlined />}
                    >
                      <div data-field="agreement">
                        <AgreementSection
                          variant="embedded"
                          form={agreement}
                          errors={{ termsAccepted: policyError }}
                          update={(key, value) => {
                            agree((prev) => ({ ...prev, [key]: value }))
                            setPolicyError('')
                            result(undefined)
                            confirm(false)
                          }}
                        />
                      </div>
                      {!!review?.warnings.length && (
                        <div data-field="warnings">
                          {review.warnings.map((w) => (
                            <Alert
                              key={w}
                              type="warning"
                              message={messages[w] ?? w}
                            />
                          ))}
                          <label>
                            <input
                              type="checkbox"
                              checked={ack}
                              onChange={(e) => {
                                confirm(e.target.checked)
                                if (review.ready)
                                  result({ ...review, ready: false })
                              }}
                            />{' '}
                            {labels.warnings}
                          </label>
                        </div>
                      )}
                    </Card>
                  </div>
                </div>
              </>
            )}
          </fieldset>
          {review && (
            <>
              {review.unknown > 0 && (
                <p>
                  {tr(
                    'Thông tin có thể bổ sung sau',
                    'Details to provide later',
                  )}{' '}
                  · {review.unknown}
                </p>
              )}
              {review.advice && (
                <p>
                  {tr(
                    'Quản lý sẽ tư vấn thêm về yêu cầu của bạn.',
                    'A manager will advise you on your request.',
                  )}
                </p>
              )}
              {review.errors.length > 0 && (
                <div role="alert">
                  {tr('Cần kiểm tra', 'Check the following')}
                  {review.errors.map((k) => (
                    <Button key={k} type="link" onClick={() => focus(k)}>
                      {labels[k] ??
                        ctx.terms.find((t) => t.code === k)?.[
                          tr('vi', 'en') === 'vi' ? 'vi' : 'en'
                        ] ??
                        k}
                    </Button>
                  ))}
                </div>
              )}
              {!submitEnabled && review.ready && files && (
                <Alert
                  type="success"
                  message={tr(
                    'Đã rà soát. Chưa gửi đơn.',
                    'Review complete. Order not submitted.',
                  )}
                />
              )}
            </>
          )}
        </>
      )}
      <footer>
        {(page > 0 || onBack) && (
          <Button
            disabled={busy}
            onClick={() => {
              flag('')
              fail('')
              if (page) go(page - 1)
              else onBack?.()
            }}
          >
            {tr('Quay lại', 'Back')}
          </Button>
        )}
        {ctx && page < 2 ? (
          <Button
            type="primary"
            disabled={busy || (page === 0 && !files)}
            onClick={next}
          >
            {tr('Tiếp tục', 'Continue')} · {pages[page + 1]}
          </Button>
        ) : page === 2 && ctx && submitEnabled ? (
          <SubmitOrder
            prepare={run}
            disabled={!files}
            onPolicyChanged={() => {
              resetAgreement(
                tr(
                  'Chính sách đã thay đổi. Vui lòng đọc và xác nhận lại.',
                  'Policies changed. Please review and accept again.',
                ),
              )
              window.dispatchEvent(new Event('odms:order-policy-changed'))
            }}
            id={id}
            version={view.version}
            orderVersion={ctx.orderVersion}
            tr={tr}
            lock={wait}
          />
        ) : (
          (ctx || problem) && (
            <Button
              type={review?.ready && files ? 'default' : 'primary'}
              loading={busy}
              disabled={!!ctx && !files}
              onClick={() => void run()}
            >
              {ctx
                ? tr('Kiểm tra yêu cầu', 'Check request')
                : tr('Thử lại', 'Retry')}
            </Button>
          )
        )}
      </footer>
    </section>
  )
}
