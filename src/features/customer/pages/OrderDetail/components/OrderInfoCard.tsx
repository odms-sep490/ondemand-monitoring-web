import { DownOutlined } from '@ant-design/icons'
import { Button, Dropdown, Modal } from 'antd'
import { OrderTermsLink } from '../../../components/common/OrderTermsLink'
import { Children, useState, type ReactNode } from 'react'

import { Card } from '../../../components/common/ui'
import { useI18n } from '../../../../../shared/i18n'
import { OrderIcon, type OrderIconName } from '../../../../manager/components/common/OrderIcon'
import { useTimeslotLabel } from '../../../hooks/usePreferredTimes'
import { localizeServiceName } from '../../../lib/i18n/serviceNames'
import { fmtDateTime } from '../../../lib/orderStatus'
import { formatDateRange } from '../../../lib/orders/format'
import {
  coverageAreaMetrics,
  formatAreaM2,
  formatLengthM,
} from '../../../lib/createOrder/coverageGeometry'
import type { CoverageAreaGeometry } from '../../../lib/createOrder/types'
import type { OrderDetailView } from '../../../lib/orders/types'
import { CardTitle } from './CardTitle'
import { LocationCorrectionForm } from './LocationCorrectionForm'
import { orderInfoCardMessages } from './OrderInfoCard.messages'
import { OrderSectionEditor, type EditableOrderSection } from './OrderSectionEditor'

const DASH = '—'

function Field({
  icon,
  label,
  value,
  num,
  wide,
}: {
  icon: OrderIconName
  label: string
  value: ReactNode
  num?: boolean
  wide?: boolean
}) {
  return (
    <div className={wide ? 'od-field is-wide' : 'od-field'}>
      <span className="od-field-icon">
        <OrderIcon name={icon} size={16} />
      </span>
      <div className="od-field-body">
        <dt>{label}</dt>
        <dd className={num ? 'od-num' : undefined}>{value}</dd>
      </div>
    </div>
  )
}

function Section({
  icon,
  title,
  wide,
  onSupplement,
  editor,
  children,
}: {
  icon: OrderIconName
  title: string
  wide?: boolean
  onSupplement?: () => void
  editor?: ReactNode
  children: ReactNode
}) {
  const { t } = useI18n(orderInfoCardMessages)
  const empty = Children.toArray(children).length === 0
  return (
    <section className={wide ? 'od-info-section is-wide' : 'od-info-section'}>
      <div className="od-info-section-heading">
        <h3 className="od-info-section-title">
          <span className="od-card-icon">
            <OrderIcon name={icon} size={16} />
          </span>
          {title}
        </h3>
        {onSupplement ? (
          <Button type="link" size="small" className="od-info-edit" onClick={onSupplement}>
            {t.edit}
          </Button>
        ) : null}
      </div>
      {editor ??
        (empty ? <p className="od-hint od-info-empty">{t.noInfo}</p> : <dl className="od-info-list">{children}</dl>)}
    </section>
  )
}

export function OrderInfoCard({
  compact = false,
  order,
  canEdit,
  onUpdated,
}: {
  order: OrderDetailView
  canEdit?: boolean
  compact?: boolean
  onUpdated?: () => void
}) {
  const [editing, setEditing] = useState<EditableOrderSection | null>(null)
  const [editingLocation, setEditingLocation] = useState(false)
  const { t, locale, lang } = useI18n(orderInfoCardMessages)
  const timeLabel = useTimeslotLabel()
  const label = (value: string | null) => (value ? (t.values[value] ?? value) : DASH)
  const time =
    order.timeName || order.timeId ? timeLabel({ id: order.timeId, name: order.timeName }) : null
  const schedule = formatDateRange(order.dateFrom, order.dateTo, locale)
  const primaryService =
    order.serviceName ||
    order.serviceSummary?.serviceNames?.filter(Boolean).join(', ') ||
    null
  const serviceName = primaryService
    ? localizeServiceName(order.serviceId ?? primaryService, lang, primaryService)
    : DASH
  const preferredSchedule = [schedule, time].filter(Boolean).join(' · ') || DASH
  const coordinates =
    order.latitude != null && order.longitude != null
      ? compact ? `${order.latitude.toFixed(6)}, ${order.longitude.toFixed(6)}` : `${order.latitude}, ${order.longitude}`
      : DASH
  const editable = canEdit ?? ['PENDING', 'NEEDS_INFO', 'APPROVED'].includes(order.status)
  const area = order.coverageArea
  const areaMetrics = area?.type === 'Polygon' && Array.isArray(area.coordinates)
    ? coverageAreaMetrics(area as CoverageAreaGeometry)
    : null
  const areaM2 = areaMetrics?.areaM2
  const radiusM = areaM2 && Number.isFinite(areaM2)
    ? Math.sqrt(areaM2 / Math.PI)
    : null

  return (
    <div className={compact ? 'od-info-stack od-order-panel' : 'od-info-stack'}>
    <Card title={<CardTitle icon="doc">{compact ? t.summary : t.title}</CardTitle>}>
      {!compact && <p className="od-info-subtitle">{t.subtitle}</p>}
      <section className="od-order-summary" aria-label={t.summary}>
        <div className="od-order-summary-head">
          {!compact && <h3>{t.summary}</h3>}
          {editable ? (
            <div className="od-order-summary-actions">
              <Dropdown
                trigger={['click']}
                placement="bottomRight"
                menu={{
                  items: [
                    { key: 'general', label: t.sectionGeneral, disabled: editing === 'general' },
                    { key: 'location', label: t.editLocationArea },
                  ],
                  onClick: ({ key }) => {
                    if (key === 'location') setEditingLocation(true)
                    else setEditing('general')
                  },
                }}
              >
                <Button type="link" size="small" className="od-info-edit">
                  {t.edit} <DownOutlined />
                </Button>
              </Dropdown>
            </div>
          ) : null}
        </div>
        <dl>
          <div className="od-order-summary-item">
            <dt>{t.service}</dt>
            <dd>
              <OrderIcon name="stack" size={15} />
              {serviceName}
            </dd>
          </div>
          <div className="od-order-summary-item">
            <dt>{t.address}</dt>
            <dd>
              <OrderIcon name="pin" size={15} />
              {order.address || DASH}
            </dd>
          </div>
          <div className="od-order-summary-item">
            <dt>{t.schedule}</dt>
            <dd>
              <OrderIcon name="calendar" size={15} />
              {preferredSchedule}
            </dd>
          </div>
          {order.createdAt ? (
            <div className="od-order-summary-item">
              <dt>{t.createdAt}</dt>
              <dd>
                <OrderIcon name="clock" size={15} />
                <span className="od-num">{fmtDateTime(order.createdAt, locale)}</span>
              </dd>
            </div>
          ) : null}
        </dl>
        {editing === 'general' ? (
          <div className="od-order-summary-editor">
            <OrderSectionEditor
              section="general"
              order={order}
              onCancel={() => setEditing(null)}
              onSaved={() => {
                setEditing(null)
                onUpdated?.()
              }}
            />
          </div>
        ) : null}
      </section>
    </Card>
    <div className="od-balanced-details">
    <Card>
      <div className="od-info-sections">
        <Section icon="drone" title={t.sectionScope} onSupplement={editable ? () => setEditing('scope') : undefined} editor={editing === 'scope' ? <OrderSectionEditor section="scope" order={order} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); onUpdated?.() }} /> : undefined}>
          {order.flightPurpose && <Field icon="target" label={t.flightPurpose} value={label(order.flightPurpose)} />}
          {coordinates !== DASH && <Field icon="locate" label={t.coordinates} value={coordinates} num />}
          {areaM2 != null && <Field icon="target" label={t.area} value={formatAreaM2(areaM2)} num />}
          {radiusM != null && <Field icon="target" label={t.radius} value={`${Math.round(radiusM).toLocaleString(locale)} m`} num />}
          {areaMetrics?.perimeterM != null && <Field icon="target" label={t.perimeter} value={formatLengthM(areaMetrics.perimeterM)} num />}
          {order.altitudeM != null && <Field icon="altitude" label={t.altitude} value={`${order.altitudeM} m`} num />}
        </Section>
        <Section icon="pin" title={t.sectionSite} onSupplement={editable ? () => setEditing('site') : undefined} editor={editing === 'site' ? <OrderSectionEditor section="site" order={order} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); onUpdated?.() }} /> : undefined}>
          {(order.siteContactName || order.siteContactPhone) && <Field icon="user" label={t.siteContact} value={[order.siteContactName, order.siteContactPhone].filter(Boolean).join(' · ')} />}
          {order.accessNotes && <Field icon="info" label={t.accessNotes} value={order.accessNotes} />}
          {order.monitoringRelationship && <Field icon="shield" label={t.relationship} value={label(order.monitoringRelationship)} />}
          <Field
            icon="shield"
            label={t.authorization}
            value={order.monitoringAuthorizationConfirmed ? (
              <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px' }}>
                <span>{t.confirmed}</span>
                <OrderTermsLink authorization />
              </span>
            ) : t.notConfirmed}
          />
          {order.monitoringAuthorizationDocuments.length > 0 && <Field icon="file" label={t.siteFiles} value={order.monitoringAuthorizationDocuments.map((file) => [file.otherDocumentType, file.documentName || file.fileName].filter(Boolean).join(' · ')).join(', ')} />}
          {!!order.areaFileNames?.length && <Field icon="file" label={t.areaFiles} value={order.areaFileNames.join(', ')} />}
        </Section>
        {(editable || order.description || Boolean(order.attachmentNames?.length)) && (
          <Section icon="file" title={t.description} onSupplement={editable ? () => setEditing('description') : undefined} editor={editing === 'description' ? <OrderSectionEditor section="description" order={order} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); onUpdated?.() }} /> : undefined}>
            {order.description && <Field icon="file" label={t.description} value={<span className="od-desc-text">{order.description}</span>} />}
            {Boolean(order.attachmentNames?.length) && (
              <Field icon="file" label={t.attachments} value={order.attachmentNames?.join(', ')} />
            )}
          </Section>
        )}
        <Section
          // Sits beside the description; takes the whole row when there is none.
          wide={!(editable || order.description || order.attachmentNames?.length)}
          icon="shield"
          title={t.sectionConfirmations}
        >
          <Field
            icon="check"
            label={t.terms}
            wide
            value={
              <OrderTermsLink receipt={order.policyAcceptance} acceptedAt={order.termsAcceptedAt} />
            }
          />
        </Section>
      </div>
    </Card>
    </div>
    <Modal
      title={t.editLocationArea}
      open={editingLocation}
      onCancel={() => setEditingLocation(false)}
      footer={null}
      width={1100}
      destroyOnHidden
    >
      <LocationCorrectionForm
        order={order}
        onSaved={() => {
          setEditingLocation(false)
          onUpdated?.()
        }}
      />
    </Modal>
    </div>
  )
}
