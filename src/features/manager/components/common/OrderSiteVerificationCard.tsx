import { useState } from 'react'
import { useI18n } from '../../../../shared/i18n'
import type { OrderReviewMessages } from '../../pages/OrderReview/OrderReviewPage.messages'
import type { OrderAttachment, OrderDetail } from '../../types/orders'
import { OrderAuthorizationDocuments } from './OrderAuthorizationDocuments'
import { orderCustomerRequestDetailsMessages } from './OrderCustomerRequestDetails.messages'
import { OrderIcon, type OrderIconName } from './OrderIcon'
import { dateOnly, text } from './requestDetailHelpers'
import './OrderSiteVerificationCard.css'

function areaFileBadge(att: OrderAttachment) {
  const lower = (att.name ?? '').toLowerCase()
  const mime = (att.mimeType ?? '').toLowerCase()
  if (lower.endsWith('.kml') || mime.includes('kml')) {
    return { label: 'KML', tone: 'is-geo', isImage: false }
  }
  if (lower.endsWith('.geojson') || lower.endsWith('.json') || mime.includes('geo+json')) {
    return { label: 'GEO', tone: 'is-geo', isImage: false }
  }
  if (lower.endsWith('.dxf') || mime.includes('dxf')) {
    return { label: 'DXF', tone: 'is-geo', isImage: false }
  }
  if (lower.endsWith('.pdf') || mime.includes('pdf')) {
    return { label: 'PDF', tone: 'is-pdf', isImage: false }
  }
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(lower)) {
    const ext = lower.split('.').pop()?.toUpperCase() || 'IMG'
    return { label: ext === 'JPEG' ? 'JPG' : ext, tone: 'is-image', isImage: true }
  }
  return { label: 'FILE', tone: 'is-doc', isImage: false }
}

export function OrderAreaFilesSection({
  areaFiles,
  downloadLabel,
}: {
  areaFiles?: OrderAttachment[] | null
  downloadLabel?: string
}) {
  const { lang } = useI18n(orderCustomerRequestDetailsMessages)
  const list = areaFiles ?? []
  if (list.length === 0) return null

  const title = lang === 'en' ? 'Area files' : 'Tệp khu vực'
  const dlLabel = downloadLabel ?? (lang === 'en' ? 'Download' : 'Tải tệp')

  return (
    <div className="odm-or-site-area-files">
      <div className="odm-or-site-permit-head">
        <OrderIcon name="area" size={15} />
        <span>{title}</span>
        <span className="odm-or-site-area-count">{list.length}</span>
      </div>
      <ul className="odm-or-site-area-list">
        {list.map((file) => {
          const badge = areaFileBadge(file)
          const canPreview = badge.isImage || badge.label === 'PDF'
          return (
            <li key={`${file.name}:${file.url}`} className="odm-or-site-area-item">
              <span className={`odm-or-site-area-badge ${badge.tone}`} aria-hidden="true">
                {badge.isImage && file.url ? (
                  <img src={file.url} alt="" className="odm-or-site-area-thumb" />
                ) : (
                  badge.label
                )}
              </span>
              <div className="odm-or-site-area-info">
                <strong title={file.name}>{file.name}</strong>
                <span>
                  {badge.label}
                  {file.sizeLabel ? ` · ${file.sizeLabel}` : ''}
                </span>
              </div>
              <div className="odm-or-site-area-actions">
                {canPreview && file.url && (
                  <a
                    className="odm-or-site-area-btn is-ghost"
                    href={file.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={file.name}
                    title={file.name}
                  >
                    <OrderIcon name="external" size={13} />
                  </a>
                )}
                <a
                  className="odm-or-site-area-btn is-primary"
                  href={file.url}
                  download={file.name}
                  title={file.name}
                >
                  <OrderIcon name="download" size={13} />
                  <span>{dlLabel}</span>
                </a>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

type SiteTile = {
  key: string
  label: string
  value: string
  icon: OrderIconName
  wide?: boolean
}

export function OrderSiteVerificationCard({
  order,
  t,
}: {
  order: OrderDetail
  t: OrderReviewMessages
}) {
  const { t: m, lang } = useI18n(orderCustomerRequestDetailsMessages)
  const [expanded, setExpanded] = useState(false)

  const contact =
    [order.siteContactName, order.siteContactPhone]
      .filter(Boolean)
      .join(' · ') || null

  const tiles: SiteTile[] = [
    contact
      ? {
          key: 'contact',
          label: t.siteContact,
          value: contact,
          icon: 'user',
        }
      : null,
    text(order.monitoringRelationship)
      ? {
          key: 'relationship',
          label: m.siteRelationship,
          value: text(order.monitoringRelationship)!,
          icon: 'building',
        }
      : null,
    text(order.flightPurpose)
      ? {
          key: 'purpose',
          label: t.flightPurpose,
          value: text(order.flightPurpose)!,
          icon: 'target',
        }
      : null,
    order.addressText
      ? {
          key: 'address',
          label: t.location,
          value: order.addressText,
          icon: 'pin',
          wide: Boolean(order.accessNotes) ? false : true,
        }
      : null,
    order.accessNotes
      ? {
          key: 'access',
          label: t.accessNotes,
          value: order.accessNotes,
          icon: 'info',
          wide: Boolean(order.addressText) ? false : true,
        }
      : null,
  ].filter((item): item is SiteTile => item !== null)

  const permitSummary = [
    text(order.permitStatus),
    order.permitNumber,
    order.permitZoneName,
  ]
    .filter(Boolean)
    .join(' · ')
  const permitExpiry = dateOnly(order.permitExpiresOn)
  const permitDocuments = order.permitDocuments ?? []
  const areaFiles = order.areaFiles ?? []
  const authDocCount = order.monitoringAuthorizationDocuments?.length ?? 0
  const totalDocs = authDocCount + permitDocuments.length + areaFiles.length
  const hasPermitInfo =
    order.permitRequired === true ||
    Boolean(
      (order.permitStatus && order.permitStatus !== 'NONE') ||
        order.permitNumber ||
        order.permitZoneName ||
        order.permitExpiresOn ||
        permitDocuments.length > 0,
    )

  const toggleText = expanded
    ? lang === 'en'
      ? 'Collapse'
      : 'Thu gọn'
    : lang === 'en'
      ? 'View details'
      : 'Xem chi tiết'

  return (
    <section
      className={`odm-or-card odm-or-site-card${expanded ? ' is-open' : ''}`}
    >
      <button
        type="button"
        className="odm-or-card-head odm-or-site-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
      >
        <span className="odm-or-card-title">
          <OrderIcon name="pin" size={18} />
          {m.siteSection}
        </span>

        <span className="odm-or-site-head-right">
          {totalDocs > 0 && (
            <span className="odm-or-site-doc-pill">
              <OrderIcon name="doc" size={13} />
              {totalDocs}{' '}
              {lang === 'en'
                ? totalDocs === 1
                  ? 'document'
                  : 'documents'
                : 'tài liệu'}
            </span>
          )}
          {order.monitoringAuthorizationConfirmed != null && (
            <span
              className={`odm-or-site-auth-pill ${
                order.monitoringAuthorizationConfirmed ? 'is-ok' : 'is-warn'
              }`}
            >
              <span className="odm-or-site-auth-dot" aria-hidden="true" />
              {order.monitoringAuthorizationConfirmed
                ? m.confirmed
                : m.notConfirmed}
            </span>
          )}
          <span className="odm-or-site-chevron-pill">
            <span>{toggleText}</span>
            <span
              className={`odm-or-site-chevron${expanded ? ' is-open' : ''}`}
              aria-hidden="true"
            >
              <OrderIcon name="chevron-right" size={15} />
            </span>
          </span>
        </span>
      </button>

      {expanded && (
        <div className="odm-or-card-body odm-or-site-body">
          {tiles.length > 0 && (
            <div className="odm-or-site-grid">
              {tiles.map((tile) => (
                <div
                  key={tile.key}
                  data-key={tile.key}
                  className={`odm-or-site-tile${tile.wide ? ' is-wide' : ''}`}
                >
                  <span className="odm-or-site-tile-label">
                    <OrderIcon name={tile.icon} size={14} />
                    {tile.label}
                  </span>
                  <span className="odm-or-site-tile-value">{tile.value}</span>
                </div>
              ))}
            </div>
          )}

          {hasPermitInfo && (
            <div className="odm-or-site-permit">
              <div className="odm-or-site-permit-head">
                <OrderIcon name="shield" size={15} />
                <span>{m.permitSection}</span>
              </div>
              <div className="odm-or-site-permit-meta">
                {order.permitRequired && (
                  <span className="odm-or-site-permit-chip is-required">
                    {m.permitRequired}: {m.required}
                  </span>
                )}
                {permitSummary && (
                  <span className="odm-or-site-permit-chip">
                    {permitSummary}
                  </span>
                )}
                {permitExpiry && (
                  <span className="odm-or-site-permit-chip">
                    {m.validUntil}: {permitExpiry}
                  </span>
                )}
              </div>
              {permitDocuments.length > 0 && (
                <div className="odm-or-site-permit-files">
                  {permitDocuments.map((file) => (
                    <a
                      key={file.id}
                      className="odm-or-site-permit-file"
                      href={file.dataUrl}
                      download={file.fileName}
                      title={file.fileName}
                    >
                      <OrderIcon name="download" size={13} />
                      <span>{file.fileName}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          <OrderAreaFilesSection
            areaFiles={order.areaFiles}
            downloadLabel={t.download}
          />

          <div className="odm-or-site-docs">
            <OrderAuthorizationDocuments
              documents={order.monitoringAuthorizationDocuments}
            />
          </div>
        </div>
      )}
    </section>
  )
}
