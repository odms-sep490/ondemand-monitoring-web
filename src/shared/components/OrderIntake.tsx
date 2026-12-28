import { orderV2Flag } from '../../config/env'
import { useEffect, useState, useRef } from 'react'
import { SurveyReport } from './SurveyReport'
import { ManagerPlan } from './ManagerPlan'
import { ScopeOffers } from './ScopeOffers'
import { OfflineConfirmation } from './OfflineConfirmation'
import { QuoteReadiness } from './QuoteReadiness'
import { ExpiryPreview } from './WorkflowProgress'
import { OrderClosure } from './OrderClosure'
import { WorkflowDeadlines } from './WorkflowDeadlines'
import { WorkCalendar } from './WorkCalendar'
import { OrderSupplements } from './OrderSupplements'
import { OrderFeasibility, SurveyTargets } from './OrderFeasibility'
import { Alert, Button, Card, Drawer, Space, Tag } from 'antd'
import { apiRequest } from '../api/httpClient'
import { useLanguage } from '../i18n'
import { workflowStages } from '../lib/orderWorkflow'
import { managerHref } from '../../features/manager/routes'

type Row = {
  id: string
  code: string
  version: number
  workflow_version: number
  due_at?: string
  urgency?: keyof typeof urgency
  stage: keyof typeof workflowStages
  request_kind?: string
  scope: string
  objects: number
  last_review?: string
  manager_id: string | null
  manager: string | null
  transfer: string | null
  recipient: string | null
  target_id: string | null
  reason: string | null
  preferred_date_from: string
  preferred_date_to: string
}
type Page = {
  actor: string
  admin: boolean
  orders: Row[]
  managers: { id: string; name: string; load: number }[]
}
type Similar = Pick<
  Row,
  'id' | 'code' | 'preferred_date_from' | 'preferred_date_to'
> & { same_area: boolean; same_purpose: boolean }
const base = '/api/order-intake'
const urgency = {
  DUE_SOON: ['Sắp đến hạn', 'Due soon'],
  OVERDUE: ['Quá hạn', 'Overdue'],
  PAUSED: ['Tạm dừng', 'Paused'],
  EXTENSION: ['Chờ gia hạn', 'Extension pending'],
}
const queueFilters = {
  ALL: ['Tất cả', 'All'],
  FREE: ['Chờ nhận', 'Unassigned'],
  MINE: ['Tôi phụ trách', 'Mine'],
  INBOX: ['Chờ tôi nhận bàn giao', 'Incoming'],
  SURVEY: ['Khảo sát', 'Survey'],
  CUSTOMER: ['Chờ khách hàng', 'Waiting for customer'],
  SCOPE: ['Thống nhất phạm vi', 'Scope review'],
  READY: ['Sẵn sàng báo giá', 'Ready for quotation'],
  ...(orderV2Flag(import.meta.env.VITE_ORDER_V2_DEADLINE_ENABLED) ? urgency : {}),
}
const groups = {
  INFORMATION: ['Thông tin và mục đích', 'Information and purpose'],
  AREA: ['Khu vực', 'Area'],
  OBJECTS: ['Đối tượng', 'Objects'],
  SERVICES: ['Dịch vụ', 'Services'],
  CHECKLISTS: ['Checklist', 'Checklists'],
  ACCESS: ['Thời gian và quyền tiếp cận', 'Dates and site access'],
  DUPLICATION: ['Không trùng đơn khác', 'No duplicate order'],
}
const labels = {
  CLAIM: ['Nhận đơn', 'Claim'],
  ASSIGN: ['Phân công', 'Assign'],
  OVERRIDE: ['Đổi người phụ trách', 'Reassign'],
  OFFER: ['Đề nghị chuyển giao', 'Offer transfer'],
  WITHDRAW: ['Rút đề nghị', 'Withdraw'],
  ACCEPT: ['Nhận bàn giao', 'Accept transfer'],
  DECLINE: ['Từ chối chuyển giao', 'Decline transfer'],
  CLEAR: ['Hoàn tất sơ bộ', 'Complete initial review'],
  CLARIFY: ['Ghi nhận cần làm rõ', 'Record clarification needed'],
  DUPLICATE: ['Ghi nhận nghi trùng', 'Flag duplicate'],
}
export function OrderIntake() {
  const { lang } = useLanguage()
  const i = lang === 'vi' ? 0 : 1
  const [data, set] = useState<Page>()
  const [filter, select] = useState('ALL')
  const [page, go] = useState(0)
  const [key, reload] = useState(0)
  const [error, fail] = useState(false)
  const [selected, open] = useState<Row>()
  const restored = useRef(false)
  useEffect(() => {
    const ctrl = new AbortController()
    void apiRequest<Page>(base + '?filter=' + filter + '&page=' + page, {
      signal: ctrl.signal,
      timeoutMs: 15000,
    })
      .then((d) => {
        if (!ctrl.signal.aborted) {
          const cache = 'odms.order.queue.' + d.actor
          try {
            if (!restored.current) {
              restored.current = true
              const url = new URLSearchParams(window.location.search)
              const prior = JSON.parse(sessionStorage.getItem(cache) ?? '{}')
              const target = url.get('queue') ?? prior?.filter
              const index = Number(
                url.has('queue') ? url.get('queuePage') : prior?.page,
              )
              if (
                typeof target === 'string' &&
                Object.hasOwn(queueFilters, target) &&
                (!d.admin || !['INBOX', 'MINE'].includes(target)) &&
                Number.isInteger(index) &&
                index >= 0 &&
                index <= 10000 &&
                (target !== filter || index !== page)
              ) {
                select(target)
                go(index)
                return
              }
            }
            sessionStorage.setItem(cache, JSON.stringify({ filter, page }))
          } catch {
            /* Storage is optional. */
          }
          set(d)
          fail(false)
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true)
      })
    return () => ctrl.abort()
  }, [key, filter, page])
  function refresh() {
    set(undefined)
    open(undefined)
    reload((x) => x + 1)
  }
  return (
    <Card
      title={['Tiếp nhận đơn theo đối tượng', 'Object order intake'][i]}
      extra={<Button onClick={refresh}>{['Tải lại', 'Refresh'][i]}</Button>}
    >
      <Space wrap>
        {orderV2Flag(import.meta.env.VITE_ORDER_V2_DEADLINE_ENABLED) && (
          <WorkflowDeadlines admin={data?.admin} />
        )}
        {data?.admin &&
          orderV2Flag(import.meta.env.VITE_ORDER_V2_DEADLINE_ENABLED) && (
            <WorkCalendar />
          )}
        {data?.admin &&
          orderV2Flag(import.meta.env.VITE_ORDER_V2_PROGRESS_ENABLED) && (
            <ExpiryPreview />
          )}
        {Object.entries(queueFilters)
          .filter(([k]) => !data?.admin || !['MINE', 'INBOX'].includes(k))
          .map(([k, v]) => (
            <Button
              key={k}
              type={filter === k ? 'primary' : 'default'}
              onClick={() => {
                select(k)
                go(0)
                refresh()
              }}
            >
              {v[i]}
            </Button>
          ))}
      </Space>
      {error ? (
        <Alert
          type="error"
          message={['Không tải được hàng chờ.', 'Queue unavailable.'][i]}
        />
      ) : !data ? (
        <p>…</p>
      ) : (
        <>
          {!data.orders.length && (
            <p>{['Không có đơn phù hợp.', 'No matching orders.'][i]}</p>
          )}
          {data.orders.map((row) => (
            <div
              key={row.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
                padding: '12px 0',
                borderBottom: '1px solid #e7edf5',
              }}
            >
              <Button type="link" onClick={() => open(row)}>
                {row.code}
              </Button>
              <Tag color="blue">{workflowStages[row.stage]?.[i]}</Tag>
              {row.urgency && urgency[row.urgency] && (
                <Tag color={row.urgency === 'OVERDUE' ? 'red' : 'gold'}>
                  {urgency[row.urgency][i]}
                  {row.due_at && row.urgency !== 'PAUSED'
                    ? ' · ' + new Date(row.due_at).toLocaleString(lang)
                    : ''}
                </Tag>
              )}
              <span>{row.manager ?? ['Chưa phân công', 'Unassigned'][i]}</span>
              {row.recipient && <Tag color="orange">→ {row.recipient}</Tag>}
            </div>
          ))}
          <Space>
            <Button
              disabled={!page}
              onClick={() => {
                go(page - 1)
                refresh()
              }}
            >
              ←
            </Button>
            {page + 1}
            <Button
              disabled={data.orders.length < 25}
              onClick={() => {
                go(page + 1)
                refresh()
              }}
            >
              →
            </Button>
          </Space>
          {selected && (
            <IntakeDrawer
              data={data}
              row={selected}
              i={i}
              close={() => open(undefined)}
              refresh={refresh}
            />
          )}
        </>
      )}
    </Card>
  )
}

function IntakeDrawer({
  data,
  row,
  i,
  close,
  refresh,
}: {
  data: Page
  row: Row
  i: number
  close: () => void
  refresh: () => void
}) {
  const [target, pick] = useState('')
  const [reason, note] = useState('')
  const [busy, wait] = useState(false)
  const [error, fail] = useState(false)
  const [checks, check] = useState<string[]>([])
  const [similar, compare] = useState<Similar[]>()
  const [related, link] = useState('')
  const owner = row.manager_id === data.actor && !data.admin
  const initial = owner && row.stage === 'INITIAL_REVIEW'
  const path = base + '/' + encodeURIComponent(row.id)
  useEffect(() => {
    if (!initial) return
    const ctrl = new AbortController()
    void apiRequest<Similar[]>(path + '/comparison', { signal: ctrl.signal })
      .then(compare)
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true)
      })
    return () => ctrl.abort()
  }, [initial, path])
  async function send(action: keyof typeof labels) {
    wait(true)
    try {
      await apiRequest(path, {
        method: 'POST',
        timeoutMs: 20000,
        body: {
          operation: crypto.randomUUID(),
          action,
          version: row.version,
          workflowVersion: row.workflow_version,
          scope: row.scope,
          target: target || null,
          transfer: row.transfer,
          reason: reason.trim(),
          checks,
          related: related || null,
        },
      })
      refresh()
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  function button(action: keyof typeof labels, disabled = false) {
    return (
      <Button
        disabled={
          busy || error || disabled || (action !== 'CLAIM' && !reason.trim())
        }
        onClick={() => void send(action)}
      >
        {labels[action][i]}
      </Button>
    )
  }
  if (row.stage === 'READY_FOR_QUOTATION')
    return (
      <Drawer open title={row.code} onClose={close} width={520}>
        <p>{workflowStages[row.stage][i]}</p>
        {owner && (
          <a href={managerHref({ screen: 'orderReview', orderId: row.id })}>
            {['Xem chi tiết đơn', 'Open order'][i]}
          </a>
        )}
        {owner &&
          orderV2Flag(import.meta.env.VITE_ORDER_V2_LIVE_READINESS_ENABLED) && (
            <QuoteReadiness key={row.id} id={row.id} refresh={refresh} />
          )}
      </Drawer>
    )
  return (
    <Drawer open title={row.code} onClose={close} width={520}>
      <p>
        {row.objects} {['đối tượng', 'objects'][i]} · {row.preferred_date_from}{' '}
        – {row.preferred_date_to}
      </p>
      <p>
        {['Phụ trách', 'Assigned to'][i]} · {row.manager ?? '—'}
      </p>
      {owner && (
        <a href={managerHref({ screen: 'orderReview', orderId: row.id })}>
          {['Xem chi tiết đơn', 'Open order'][i]}
        </a>
      )}
      {owner && row.last_review && <p>{row.last_review}</p>}
      {(owner || data.admin) &&
        orderV2Flag(import.meta.env.VITE_ORDER_V2_DEADLINE_ENABLED) && (
          <WorkflowDeadlines key={'clock/' + row.id} id={row.id} />
        )}
      {(owner || data.admin) &&
        orderV2Flag(import.meta.env.VITE_ORDER_V2_CLOSURE_ENABLED) && (
          <OrderClosure
            key={'closure/' + row.id}
            id={row.id}
            refresh={refresh}
          />
        )}
      {owner &&
        orderV2Flag(import.meta.env.VITE_ORDER_V2_FIELD_REQUEST_ENABLED) && (
          <OrderSupplements
            key={row.id + '/supplements'}
            id={row.id}
            manager
            refresh={refresh}
          />
        )}
      {owner && row.stage === 'FEASIBILITY_REVIEW' && (
        <OrderFeasibility path={path} row={row} i={i} refresh={refresh} />
      )}
      {owner &&
        row.stage === 'SCOPE_PREPARATION' &&
        orderV2Flag(import.meta.env.VITE_ORDER_V2_PROPOSAL_ENABLED) && (
          <ManagerPlan
            key={row.id + row.scope}
            id={row.id}
            scope={row.scope}
            refresh={refresh}
          />
        )}
      {owner &&
        orderV2Flag(import.meta.env.VITE_ORDER_V2_LIVE_READINESS_ENABLED) &&
        row.stage === 'SCOPE_CONFIRMATION' && (
          <QuoteReadiness
            key={'gate/' + row.id}
            id={row.id}
            refresh={refresh}
          />
        )}
      {data.admin &&
        row.stage === 'WAITING_CUSTOMER_RESPONSE' &&
        row.request_kind === 'PROPOSAL' &&
        orderV2Flag(import.meta.env.VITE_ORDER_V2_OFFLINE_CONFIRMATION_ENABLED) && (
          <OfflineConfirmation key={row.id} id={row.id} refresh={refresh} />
        )}
      {owner && orderV2Flag(import.meta.env.VITE_ORDER_V2_OFFER_ENABLED) && (
        <ScopeOffers
          id={row.id}
          key={'offer/' + row.id}
          manager
          refresh={refresh}
        />
      )}
      {owner && row.stage === 'SURVEY' && (
        <SurveyTargets path={path} row={row} i={i} />
      )}
      {owner &&
        orderV2Flag(import.meta.env.VITE_ORDER_V2_REPORT_ENABLED) &&
        ['SURVEY', 'SCOPE_PREPARATION'].includes(row.stage) && (
          <SurveyReport key={row.id} id={row.id} manager refresh={refresh} />
        )}
      {row.transfer && (
        <p>
          {row.recipient} · {row.reason}
        </p>
      )}
      {initial && (
        <>
          <h4>{['Kiểm tra sơ bộ', 'Initial review'][i]}</h4>
          {Object.entries(groups).map(([k, n]) => (
            <p key={k}>
              <label>
                <input
                  type="checkbox"
                  checked={checks.includes(k)}
                  onChange={(e) =>
                    check(
                      e.target.checked
                        ? [...checks, k]
                        : checks.filter((x) => x !== k),
                    )
                  }
                />{' '}
                {n[i]}
              </label>
            </p>
          ))}
          <h4>
            {
              [
                'Cùng khách hàng và giao khu vực',
                'Same customer and overlapping area',
              ][i]
            }
          </h4>
          {similar?.length === 0 && (
            <p>{['Không có gợi ý trùng.', 'No matches.'][i]}</p>
          )}
          {similar?.map((s) => (
            <p key={s.id}>
              <label>
                <input
                  type="checkbox"
                  checked={related === s.id}
                  onChange={() => link(related === s.id ? '' : s.id)}
                />{' '}
                {s.code} · {s.preferred_date_from} – {s.preferred_date_to}{' '}
                {s.same_area && [' · Cùng vùng', ' · Same area'][i]}{' '}
                {s.same_purpose &&
                  [
                    ' · Chung mục đích hoặc dịch vụ',
                    ' · Shared purpose or service',
                  ][i]}
              </label>
            </p>
          ))}
        </>
      )}
      {(data.admin || owner) && (
        <p>
          <label>
            {['Manager theo số đơn đang xử lý', 'Managers by workload'][i]}
            <br />
            <select value={target} onChange={(e) => pick(e.target.value)}>
              <option value="">—</option>
              {data.managers
                .filter((m) => m.id !== row.manager_id)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {m.load}
                  </option>
                ))}
            </select>
          </label>
        </p>
      )}
      {(data.admin || row.manager_id) && (
        <p>
          <label>
            {['Căn cứ quyết định', 'Reason'][i]}
            <textarea
              className="ant-input"
              maxLength={500}
              rows={3}
              value={reason}
              onChange={(e) => note(e.target.value)}
            />
          </label>
        </p>
      )}
      {error && (
        <Alert
          type="warning"
          message={
            [
              'Cần tải lại trạng thái và kiểm tra quyền xử lý.',
              'Refresh and check permissions.',
            ][i]
          }
          action={<Button onClick={refresh}>{['Tải lại', 'Reload'][i]}</Button>}
        />
      )}
      <Space wrap>
        {data.admin
          ? button(row.manager_id ? 'OVERRIDE' : 'ASSIGN', !target)
          : !row.manager_id
            ? button('CLAIM')
            : owner
              ? row.transfer
                ? button('WITHDRAW')
                : button('OFFER', !target)
              : row.target_id === data.actor && (
                  <>
                    {button('ACCEPT')}
                    {button('DECLINE')}
                  </>
                )}
        {initial && (
          <>
            {button('CLARIFY')}
            {button('DUPLICATE', !related || checks.includes('DUPLICATION'))}
            {button('CLEAR', !similar || checks.length !== 7)}
          </>
        )}
      </Space>
    </Drawer>
  )
}
