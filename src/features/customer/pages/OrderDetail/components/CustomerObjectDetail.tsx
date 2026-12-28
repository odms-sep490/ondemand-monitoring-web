import { SubmittedObjects } from './SubmittedObjects'
import { useState, type ReactNode } from 'react'
import { OrderWorkflowTimeline } from '../../../../../shared/components/OrderWorkflowTimeline'
import { Tabs, Button, type TabsProps } from 'antd'
import {
  EnvironmentOutlined,
  NodeIndexOutlined,
  ToolOutlined,
  HistoryOutlined,
} from '@ant-design/icons'
import type { CustomerOrderParts } from '../../../../../shared/components/ObjectServiceOrder'
import { useLanguage } from '../../../../../shared/i18n'
import { Card } from '../../../components/common/ui'
import type { OrderDetailView } from '../../../lib/orders/types'
import { OrderHeader } from './OrderHeader'
import { OrderInfoCard } from './OrderInfoCard'
import { ReadonlyOrderMap } from './OrderOverviewVisualCard'
import './CustomerObjectDetail.css'

export function CustomerObjectDetail({
  order,
  parts,
  refresh,
  activeTab,
  onTabChange,
  sharedTabs,
  financePanel,
  acknowledgeQuote,
}: {
  order: OrderDetailView
  parts: CustomerOrderParts
  refresh: () => void
  activeTab: string
  onTabChange: (tab: string) => void
  sharedTabs: NonNullable<TabsProps['items']>
  financePanel: ReactNode
  acknowledgeQuote: () => void
}) {
  const { lang } = useLanguage()
  const tr = (vi: string, en: string) => (lang === 'vi' ? vi : en)
  const [expanded, expand] = useState(false)
  const monitoring = (
    <>
      {' '}
      {order.scopeRevisionId && (
        <SubmittedObjects
          key={
            order.id +
            '/' +
            order.scopeRevisionId +
            '/' +
            order.checklistRevision
          }
          order={order.id}
          scope={order.scopeRevisionId}
          revision={order.checklistRevision}
        />
      )}
    </>
  )
  const overview = (
    <div className="oco-main">
      {parts.progress && (
        <Card
          className={expanded ? 'oco-progress is-expanded' : 'oco-progress'}
          actions={
            <Button
              type="link"
              className="oco-toggle"
              aria-expanded={expanded}
              onClick={() => expand(!expanded)}
            >
              {expanded
                ? tr('Thu gọn', 'Collapse')
                : tr('Xem các bước', 'Show steps')}
            </Button>
          }
          icon={<NodeIndexOutlined />}
          title={tr('Tiến độ đơn hàng', 'Order progress')}
        >
          {parts.progress}
          <div className="oco-edit">{parts.edit}</div>
        </Card>
      )}

      {parts.survey}
      {order.workflow && (
        <Card
          className="oco-tools"
          title={tr('Trao đổi với quản lý', 'Manager updates')}
          icon={<ToolOutlined />}
        >
          {parts.tools}
        </Card>
      )}

      <div className="oco-columns">
        <OrderInfoCard order={order} canEdit={false} compact />
        <aside className="oco-aside">
          {' '}
          {order.latitude != null && order.longitude != null && (
            <Card
              title={tr('Khu vực giám sát', 'Monitoring area')}
              icon={<EnvironmentOutlined />}
              flush
            >
              <div className="od-map-panel">
                <ReadonlyOrderMap
                  order={order}
                  layerLabels={{
                    street: tr('Bản đồ', 'Map'),
                    satellite: tr('Vệ tinh', 'Satellite'),
                  }}
                />
              </div>
            </Card>
          )}
        </aside>
      </div>
    </div>
  )
  const history = (
    <div className="oco-main">
      {order.workflow && (
        <Card
          icon={<HistoryOutlined />}
          title={tr('Lịch sử xử lý đơn', 'Order history')}
        >
          <OrderWorkflowTimeline
            key={order.id + '/' + order.workflow.workflowVersion}
            order={order.id}
            renderScope={(event) => (
              <SubmittedObjects
                key={event.scopeRevisionId}
                order={order.id}
                scope={event.scopeRevisionId}
                revision={event.checklistRevision}
              />
            )}
          />
        </Card>
      )}
      {!order.workflow && (
        <Card
          icon={<HistoryOutlined />}
          title={tr('Lịch sử xử lý đơn', 'Order history')}
        >
          <p>
            {tr(
              'Chưa có cập nhật cho đơn hàng này.',
              'No updates for this order yet.',
            )}
          </p>
        </Card>
      )}
    </div>
  )
  return (
    <div className="cus-page od-page od-customer-objects">
      <OrderHeader
        order={order}
        onRefresh={refresh}
        orderAction={parts.closure}
        objectBased
      />
      <Tabs
        key={order.id}
        className="od-tabs oco-tabs"
        activeKey={activeTab}
        onChange={onTabChange}
        onTabClick={(key) => {
          if (key === 'finance') acknowledgeQuote()
        }}
        aria-label={tr('Chi tiết đơn hàng', 'Order details')}
        items={[
          {
            key: 'order',

            label: tr('Tổng quan', 'Overview'),
            children: overview,
          },
          ...(order.scopeRevisionId
            ? [
                {
                  key: 'monitoring',

                  label: tr('Đối tượng và dịch vụ', 'Objects and services'),
                  children: monitoring,
                },
              ]
            : []),
          ...sharedTabs,
          {
            key: 'history',

            label: tr('Lịch sử', 'History'),
            children: history,
          },
        ]}
      />
      {financePanel}
    </div>
  )
}
