import { useI18n } from '../../../../shared/i18n'
import { monitoringAuthorizationMessages } from '../../../customer/pages/CreateOrder/components/MonitoringAuthorizationSection.messages'
import type { OrderAuthorizationDocument } from '../../types/orders'
import { orderCustomerRequestDetailsMessages } from './OrderCustomerRequestDetails.messages'
import { OrderIcon } from './OrderIcon'
import './OrderAuthorizationDocuments.css'

export function OrderAuthorizationDocuments({ documents }: {
  documents?: OrderAuthorizationDocument[] | null
}) {
  const { t } = useI18n(orderCustomerRequestDetailsMessages)
  const { t: authorization } = useI18n(monitoringAuthorizationMessages)
  return <section className="odm-or-authorization" aria-label={authorization.docsTitle}>
    <h4><OrderIcon name="shield" size={18} />{authorization.docsTitle}</h4>
    {documents?.length ? <ul className="odm-or-authorization-list">
      {documents.map((document, index) => {
        const downloadable = /^data:(application\/pdf|image\/(jpeg|png));base64,/i.test(document.dataUrl ?? '')
        const status = document.verificationStatus ?? 'PENDING'
        return <li key={document.id || index}>
          <div className="odm-or-authorization-heading">
            <strong>{document.documentName || document.fileName}</strong>
            <span>{t.documentStatuses[status] ?? t.documentStatuses.PENDING}</span>
          </div>
          <p>{authorization.documentTypes[document.documentType] ?? authorization.documentTypes.OTHER}</p>
          {document.notes && <p className="odm-or-authorization-note">{document.notes}</p>}
          {downloadable ? <a href={document.dataUrl} download={document.fileName}>
            {t.downloadDocument}: {document.fileName}
          </a> : <span>{t.documentUnavailable}</span>}
        </li>
      })}
    </ul> : <p>{t.noAuthorizationDocuments}</p>}
    <p className="odm-or-authorization-hint">{t.authorizationReviewHint}</p>
  </section>
}
