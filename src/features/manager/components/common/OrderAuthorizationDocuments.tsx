import { useI18n } from '../../../../shared/i18n'
import { monitoringAuthorizationMessages } from '../../../customer/pages/CreateOrder/components/MonitoringAuthorizationSection.messages'
import type { OrderAuthorizationDocument } from '../../types/orders'
import { orderCustomerRequestDetailsMessages } from './OrderCustomerRequestDetails.messages'
import { OrderIcon } from './OrderIcon'
import './OrderAuthorizationDocuments.css'

const SAFE_DATA_URL_RE = /^data:(application\/pdf|image\/(jpeg|png));base64,/i
const IMAGE_DATA_URL_RE = /^data:image\/(jpeg|png);base64,/i

function formatBytes(sizeBytes?: number | null): string | null {
  if (!sizeBytes || sizeBytes <= 0) return null
  if (sizeBytes < 1024) return `${sizeBytes} B`
  if (sizeBytes < 1024 * 1024) return `${(sizeBytes / 1024).toFixed(1).replace(/\.0$/, '')} KB`
  return `${(sizeBytes / (1024 * 1024)).toFixed(2).replace(/\.?0+$/, '')} MB`
}

function resolveFileBadge(contentType?: string | null, fileName?: string | null) {
  const mime = (contentType ?? '').toLowerCase()
  const lowerName = (fileName ?? '').toLowerCase()
  if (mime.includes('pdf') || lowerName.endsWith('.pdf')) {
    return { label: 'PDF', tone: 'is-pdf' }
  }
  if (mime.includes('png') || lowerName.endsWith('.png')) {
    return { label: 'PNG', tone: 'is-image' }
  }
  if (mime.includes('jpeg') || mime.includes('jpg') || lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) {
    return { label: 'JPG', tone: 'is-image' }
  }
  return { label: 'DOC', tone: 'is-doc' }
}

function resolveStatusTone(status: string): string {
  switch (status) {
    case 'VERIFIED':
      return 'is-verified'
    case 'NEEDS_MORE_INFORMATION':
      return 'is-needs-info'
    case 'REJECTED':
      return 'is-rejected'
    default:
      return 'is-pending'
  }
}

export function OrderAuthorizationDocuments({
  documents,
}: {
  documents?: OrderAuthorizationDocument[] | null
}) {
  const { t, lang } = useI18n(orderCustomerRequestDetailsMessages)
  const { t: authorization } = useI18n(monitoringAuthorizationMessages)
  const list = documents ?? []

  return (
    <section className="odm-or-authorization" aria-label={authorization.docsTitle}>
      <div className="odm-or-auth-header">
        <div className="odm-or-auth-title-wrap">
          <span className="odm-or-auth-icon" aria-hidden="true">
            <OrderIcon name="shield" size={18} />
          </span>
          <h4>{authorization.docsTitle}</h4>
        </div>
        {list.length > 0 && (
          <span className="odm-or-auth-count">
            {list.length} {lang === 'en' ? (list.length === 1 ? 'document' : 'documents') : 'tài liệu'}
          </span>
        )}
      </div>

      {list.length > 0 ? (
        <ul className="odm-or-authorization-list">
          {list.map((document, index) => {
            const downloadable = SAFE_DATA_URL_RE.test(document.dataUrl ?? '')
            const isImagePreview = downloadable && IMAGE_DATA_URL_RE.test(document.dataUrl ?? '')
            const status = document.verificationStatus ?? 'PENDING'
            const statusLabel = t.documentStatuses[status] ?? t.documentStatuses.PENDING
            const statusTone = resolveStatusTone(status)
            const badge = resolveFileBadge(document.contentType, document.fileName)
            const sizeText = formatBytes(document.sizeBytes)
            const displayName = document.documentName || document.fileName
            const showSeparateFileName =
              Boolean(document.documentName && document.fileName && document.documentName !== document.fileName)
            const docTypeLabel =
              authorization.documentTypes[document.documentType] ?? authorization.documentTypes.OTHER

            return (
              <li key={document.id || index} className="odm-or-auth-card">
                <div className="odm-or-auth-card-main">
                  <div className={`odm-or-auth-file-badge ${badge.tone}`} aria-hidden="true">
                    {isImagePreview ? (
                      <img src={document.dataUrl} alt="" className="odm-or-auth-thumb" />
                    ) : (
                      <>
                        <OrderIcon name="doc" size={16} />
                        <span>{badge.label}</span>
                      </>
                    )}
                  </div>

                  <div className="odm-or-auth-info">
                    <div className="odm-or-authorization-heading">
                      <strong className="odm-or-auth-name" title={displayName}>
                        {displayName}
                      </strong>
                      <span className={`odm-or-auth-status ${statusTone}`}>
                        <span className="odm-or-auth-status-dot" aria-hidden="true" />
                        {statusLabel}
                      </span>
                    </div>

                    <div className="odm-or-auth-meta">
                      <span className="odm-or-auth-type-chip">
                        <OrderIcon name="tag" size={12} />
                        <span>{docTypeLabel}</span>
                      </span>
                      {sizeText && (
                        <span className="odm-or-auth-meta-item">
                          {badge.label} · {sizeText}
                        </span>
                      )}
                      {showSeparateFileName && (
                        <span className="odm-or-auth-filename" title={document.fileName}>
                          {document.fileName}
                        </span>
                      )}
                    </div>
                  </div>

                  {downloadable && (
                    <div className="odm-or-auth-actions">
                      <a
                        className="odm-or-auth-download"
                        href={document.dataUrl}
                        download={document.fileName}
                        aria-label={`${t.downloadDocument}: ${document.fileName}`}
                        title={document.fileName}
                      >
                        <OrderIcon name="download" size={14} />
                        <span>{t.downloadDocument}</span>
                      </a>
                    </div>
                  )}
                </div>

                {document.notes && (
                  <div className="odm-or-auth-note-box">
                    <span className="odm-or-auth-note-icon" aria-hidden="true">
                      <OrderIcon name="file" size={13} />
                    </span>
                    <p className="odm-or-authorization-note">{document.notes}</p>
                  </div>
                )}

                {!downloadable && (
                  <div className="odm-or-auth-unavailable">
                    <OrderIcon name="alert" size={14} />
                    <span>{t.documentUnavailable}</span>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="odm-or-auth-empty">
          <OrderIcon name="doc" size={18} />
          <p>{t.noAuthorizationDocuments}</p>
        </div>
      )}

      <div className="odm-or-authorization-hint">
        <span className="odm-or-auth-hint-icon" aria-hidden="true">
          <OrderIcon name="info" size={15} />
        </span>
        <p>{t.authorizationReviewHint}</p>
      </div>
    </section>
  )
}
