import { Button } from 'antd'
import type { ColumnsType } from 'antd/es/table'

import { CardComponent, TableComponent } from '../../../../../shared/components/antd'
import { useI18n } from '../../../../../shared/i18n'
import { displayOrderCode } from '../../../../../shared/lib/orderCode'
import {
  orderStatusLabel,
  orderStatusLabelEn,
  orderStatusTone,
} from '../../../../../shared/lib/statusTone'
import { StatusTag } from '../../../components/common/StatusTag'
import { timeWindowLabel } from '../../../../customer/lib/createOrder/customPreferredTime'
import { managerHref } from '../../../routes'
import type { DepositStatus } from '../../../../finance/types'
import type { OrderCreateResponse } from '../../../types/orders'
import { orderQueuePageMessages } from '../OrderQueuePage.messages'

export type QueueTableMode = 'pending' | 'needsInfo' | 'approved' | 'completed' | 'ready' | 'cancelled' | 'all'

type Props = {
  rows: OrderCreateResponse[]
  total: number
  mode: QueueTableMode
  depositStatusByOrder?: Record<string, DepositStatus>
  missionPaymentDueByOrder?: Record<string, boolean>
  /** True when an APPROVED order already has a live mission. */
  isInProgress?: (order: OrderCreateResponse) => boolean
}

export function QueueTable({
  rows,
  total,
  mode,
  depositStatusByOrder = {},
}: Props) {
  const { t, locale, lang } = useI18n(orderQueuePageMessages)
  const labels = lang === 'en' ? orderStatusLabelEn : orderStatusLabel
  const actionLabel = mode === 'pending' ? t.review : mode === 'ready' ? t.plan : t.view
  const dateFormat = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric',
  })
  const submittedFormat = new Intl.DateTimeFormat(locale, {
    timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  })
  const formatPreferredDate = (value?: string | null) => {
    const date = new Date(value?.slice(0, 10) ?? '')
    return Number.isFinite(date.getTime()) ? dateFormat.format(date) : ''
  }

  const columns: ColumnsType<OrderCreateResponse> = [
    {
      title: t.columns.order,
      key: 'order',
      render: (_, row) => {
        const depositStatus = depositStatusByOrder[row.id]
        return (
          <span className="mgr-cell-stack">
            <span className="mgr-code" title={displayOrderCode(row.orderCode, row.id)}>
              {displayOrderCode(row.orderCode, row.id)}
            </span>
            <span className="mgr-cell-sub">{row.customerName}</span>
            {row.managerReview && row.serviceSummary && (
              <span className="mgr-cell-sub">
                {row.serviceSummary.objectCount} {lang === 'vi' ? 'đối tượng' : 'objects'} ·{' '}
                {row.serviceSummary.serviceApplicationCount} {lang === 'vi' ? 'lượt' : 'selections'} ·{' '}
                {row.serviceSummary.customRequestCount} {lang === 'vi' ? 'yêu cầu riêng' : 'custom'} ·{' '}
                <strong>{row.serviceSummary.managerReviewCount} {lang === 'vi' ? 'cần xem xét' : 'open'}</strong>
              </span>
            )}
            {depositStatus ? (
              <span>
                <StatusTag tone={depositStatus === 'DEPOSIT_PAID' ? 'success' : 'warning'}>
                  {depositStatus === 'DEPOSIT_PAID' ? t.depositPaid : t.depositWaiting}
                </StatusTag>
              </span>
            ) : null}
          </span>
        )
      },
    },
    { title: t.columns.service, dataIndex: 'serviceName', key: 'service', responsive: ['md'] },
    {
      title: t.columns.preferred,
      key: 'preferred',
      responsive: ['md'],
      render: (_, row) => {
        const from = formatPreferredDate(row.preferredDateFrom)
        const to = formatPreferredDate(row.preferredDateTo)
        return (
        <span className="mgr-cell-stack mgr-nowrap">
          <span>{from && to && from !== to ? `${from} – ${to}` : from || to || '—'}</span>
          <span className="mgr-cell-sub">{timeWindowLabel(row.preferredTimeStart, row.preferredTimeEnd) || '—'}</span>
        </span>
        )
      },
    },
    {
      title: t.columns.submitted,
      key: 'submitted',
      responsive: ['md'],
      render: (_, row) => {
        const submitted = new Date(row.createdAt)
        return <span className="mgr-nowrap">{Number.isFinite(submitted.getTime()) ? submittedFormat.format(submitted) : '—'}</span>
      },
    },
    {
      title: t.columns.status,
      key: 'status',
      render: (_, row) => {
        return (
          <StatusTag
            tone={orderStatusTone[row.orderStatus] ?? 'gray'}
          >
            {labels[row.orderStatus] ?? row.orderStatus}
          </StatusTag>
        )
      },
    },
    {
      title: t.columns.action,
      key: 'action',
      align: 'right',
      render: (_, row) => (
        <Button
          className="mgr-queue-row-action"
          size="small"
          type={mode === 'all' ? 'default' : 'primary'}
          style={mode === 'all' ? undefined : { color: '#fff' }}
          href={managerHref({
            screen: row.orderStatus === 'COMPLETED' ? 'orderResults' : 'orderReview',
            orderId: row.id,
          })}
        >
          {actionLabel}
        </Button>
      ),
    },
  ]

  return (
    <CardComponent styles={{ body: { padding: 0 } }}>
      <TableComponent<OrderCreateResponse>
        rowKey="id"
        columns={columns}
        dataSource={rows}
      />
      <div className="mgr-table-foot">{t.resultCount(rows.length, total)}</div>
    </CardComponent>
  )
}
