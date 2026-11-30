import { useState } from 'react'
import { Button, Modal } from 'antd'
import { deliveryOptionsCardMessages } from '../../../customer/pages/CreateOrder/components/DeliveryOptionsCard.messages'
import type { OrderReviewMessages } from '../../pages/OrderReview/OrderReviewPage.messages'
import type { OrderDetail } from '../../types/orders'
import { useI18n } from '../../../../shared/i18n'
import { orderCustomerRequestDetailsMessages } from './OrderCustomerRequestDetails.messages'
import { OrderIcon } from './OrderIcon'
import { humanizeMediaRequirement } from './format'
import { type DetailItem } from './requestDetailTypes'
import {
  visibleItems,
  text,
  resultFormatsFromDeliverables,
  list,
  deliverableSummary,
  addOnItems,
  dateOnly,
  dateTime,
} from './requestDetailHelpers'
import { FactSection } from './FactSection'
import { OrderAttachmentsCard } from './OrderAttachmentsCard'
import { OrderAuthorizationDocuments } from './OrderAuthorizationDocuments'
import { OrderAreaFilesSection } from './OrderSiteVerificationCard'

export function OrderCustomerRequestDetails({
  order,
  t,
  includeAttachments = false,
}: {
  order: OrderDetail
  t: OrderReviewMessages
  includeAttachments?: boolean
}) {
  const { t: m, lang } = useI18n(orderCustomerRequestDetailsMessages)
  const { t: terms } = useI18n(deliveryOptionsCardMessages)
  const [termsOpen, setTermsOpen] = useState(false)
  const contact =
    [order.siteContactName, order.siteContactPhone]
      .filter(Boolean)
      .join(' · ') || null
  const permit = [
    text(order.permitStatus),
    order.permitNumber,
    order.permitZoneName,
  ]
    .filter(Boolean)
    .join(' · ')
  const resultFormats =
    resultFormatsFromDeliverables(order) ?? list(order.resultFormats)
  const deliverableFacts: DetailItem[] =
    order.deliverables?.map((deliverable, index) => ({
      label: (
        <strong>
          {deliverable.deliverableTypeName || t.mediaN(index + 1)}
        </strong>
      ),
      value:
        deliverableSummary(
          deliverable.requirement,
          deliverable.deliverableTypeName,
        ).join(' · ') || t.noData,
    })) ??
    order.mediaRequirements?.map((requirement, index) => ({
      label: t.mediaN(index + 1),
      value: humanizeMediaRequirement(requirement.label, t),
    })) ??
    []
  const deliverableAddOns =
    order.deliverables?.flatMap((deliverable) =>
      addOnItems(deliverable.requirement),
    ) ?? []

  const scopeFacts: DetailItem[] = [
    {
      label: t.flightPurpose,
      value: text(order.flightPurpose),
    },
    {
      label: t.flightAltitude,
      value: order.altitudeM != null ? `${order.altitudeM} m` : null,
    },
    {
      label: t.estimatedLength,
      value:
        order.estimatedLengthM != null ? `${order.estimatedLengthM} m` : null,
    },
  ]

  const siteFacts: DetailItem[] = [
    { label: t.siteContact, value: contact },
    { label: t.accessNotes, value: order.accessNotes },
    {
      label: m.siteRelationship,
      value: text(order.monitoringRelationship),
    },
    {
      label: m.monitoringAuthorization,
      value:
        order.monitoringAuthorizationConfirmed == null
          ? null
          : order.monitoringAuthorizationConfirmed
            ? m.confirmed
            : m.notConfirmed,
    },
  ]
  const weatherFallback = text(order.weatherFallback)

  const hasPermitInformation =
    order.permitRequired === true ||
    Boolean(
      (order.permitStatus && order.permitStatus !== 'NONE') ||
      order.permitNumber ||
      order.permitZoneName ||
      order.permitExpiresOn ||
      order.permitDocuments?.length,
    )
  const permitFacts: DetailItem[] = hasPermitInformation ? [
    {
      label: m.permitRequired,
      value:
        order.permitRequired ? m.required : null,
    },
    {
      label: m.permitStatus,
      value:
        permit || null,
    },
    { label: m.validUntil, value: dateOnly(order.permitExpiresOn) },
    {
      label: m.permitFiles,
      value:
        order.permitDocuments && order.permitDocuments.length > 0 ? (
          <span className="odm-or-req-files">
            {order.permitDocuments.map((file) => (
              <a
                key={file.id}
                href={file.dataUrl}
                download={file.fileName}
                title={file.fileName}
              >
                {file.fileName}
              </a>
            ))}
          </span>
        ) : order.permitRequired ? (
          m.notProvided
        ) : null,
    },
  ] : []

  const resultFacts: DetailItem[] = [
    ...deliverableFacts,
    {
      label: t.resultDeadline,
      value: dateOnly(order.resultDeadline),
    },
    {
      label: t.resultFormats,
      // A deliverable card below already shows the output format and its
      // requirement details, so repeating the format here adds no information.
      value: order.deliverables?.length ? null : resultFormats,
    },
    {
      label: t.deliveryMethods,
      value: list(order.deliveryMethods),
    },
    {
      label: t.dataRetention,
      value:
        order.dataRetentionDays != null
          ? m.days(order.dataRetentionDays)
          : null,
    },
  ]

  const termsFacts: DetailItem[] = [
    {
      label: m.submittedAt,
      value: dateTime(order.submittedAt),
    },
    {
      label: m.termsAcceptedAt,
      value: dateTime(order.termsAcceptedAt),
    },
  ]

  const hasSummary = Boolean(order.title || order.description)
  const hasDetails =
    hasSummary ||
    visibleItems([
      ...scopeFacts,
      ...siteFacts,
      ...permitFacts,
      ...resultFacts,
      ...termsFacts,
    ]).length > 0 ||
    (order.deliverables != null && order.deliverables.length > 0) ||
    (order.mediaRequirements != null && order.mediaRequirements.length > 0)

  if (!hasDetails && order.monitoringAuthorizationDocuments == null) return null

  return (
    <section className="odm-or-card odm-or-req">
      <header className="odm-or-card-head">
        <span className="odm-or-card-title">
          <OrderIcon name="file" size={18} />
          {t.customerRequestDetails}
        </span>
      </header>
      <Modal
        title={terms.termsHeading}
        open={termsOpen}
        onCancel={() => setTermsOpen(false)}
        footer={<Button onClick={() => setTermsOpen(false)}>{m.closeTerms}</Button>}
        width={720}
      >
        <p>{terms.termsLabel}</p>
        <p>{terms.termsPrivacyNotice}</p>
        <ul style={{ paddingInlineStart: 20, lineHeight: 1.7 }}>
          {[terms.commitmentUse, terms.commitmentRetention, terms.commitmentResponsibility, terms.commitmentPermit, terms.commitmentPrivacy].map((content) => (
            <li key={content} style={{ marginBottom: 12 }}>{content}</li>
          ))}
        </ul>
      </Modal>
      <div className="odm-or-card-body odm-or-req-body">
        {hasSummary ? (
          <div className="odm-or-req-hero">
            <div className="odm-or-req-hero-text">
              {order.title ? <h3>{order.title}</h3> : null}
              {order.description ? (
                <div className="odm-or-req-customer-note">
                  <strong>{m.customerNote}</strong>
                  <p>{order.description}</p>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="odm-or-req-section-grid">
          <FactSection
            title={m.scopeSection}
            icon="target"
            items={scopeFacts}
          />
          <FactSection
            title={m.siteSection}
            icon="pin"
            items={siteFacts}
          />
          <FactSection
            title={m.permitSection}
            icon="shield"
            items={permitFacts}
          />
          <FactSection
            title={m.resultSection}
            icon="database"
            items={resultFacts}
          >
            {deliverableAddOns.length > 0 ? (
              <div className="odm-or-addon-list">
                <span>{m.addOns}</span>
                {deliverableAddOns.map((item) => (
                  <p key={item}>{item}</p>
                ))}
              </div>
            ) : null}
          </FactSection>
          <FactSection
            title={m.termsSection}
            icon="check"
            items={termsFacts}
          >
            {order.termsAcceptedAt ? (
              <Button type="link" style={{ paddingInline: 0 }} onClick={() => setTermsOpen(true)}>
                {m.viewTerms}
              </Button>
            ) : null}
          </FactSection>
        </div>

        {weatherFallback ? (
          <aside className="odm-or-req-fallback" aria-label={t.weatherFallback}>
            <span className="odm-or-req-fallback-icon" aria-hidden="true">
              <OrderIcon name="alert" size={22} />
            </span>
            <span className="odm-or-req-fallback-label">
              {t.weatherFallback}
            </span>
            <strong>{weatherFallback}</strong>
          </aside>
        ) : null}

        {(() => {
          const areaCount = order.areaFiles?.length ?? 0
          const authCount = order.monitoringAuthorizationDocuments?.length ?? 0
          const attCount = includeAttachments ? (order.attachments?.length ?? 0) : 0
          const showDocsGroup =
            areaCount > 0 ||
            order.monitoringAuthorizationDocuments != null ||
            attCount > 0
          if (!showDocsGroup) return null
          const totalFiles = areaCount + authCount + attCount
          const docsTitle =
            lang === 'en' ? 'Documents & attachments' : 'Hồ sơ & tệp đính kèm'
          const countText =
            lang === 'en'
              ? `${totalFiles} ${totalFiles === 1 ? 'file' : 'files'}`
              : `${totalFiles} tệp`
          return (
            <section className="odm-or-req-docs-group" aria-label={docsTitle}>
              <header className="odm-or-req-docs-head">
                <span className="odm-or-req-docs-title">
                  <OrderIcon name="file" size={16} />
                  <strong>{docsTitle}</strong>
                </span>
                {totalFiles > 0 ? (
                  <span className="odm-or-req-docs-count">{countText}</span>
                ) : null}
              </header>
              <div className="odm-or-req-docs-body">
                <OrderAreaFilesSection
                  areaFiles={order.areaFiles}
                  downloadLabel={t.download}
                />

                <OrderAuthorizationDocuments documents={order.monitoringAuthorizationDocuments} />

                {includeAttachments && order.attachments?.length ? (
                  <OrderAttachmentsCard order={order} t={t} embedded />
                ) : null}
              </div>
            </section>
          )
        })()}

      </div>
    </section>
  )
}
