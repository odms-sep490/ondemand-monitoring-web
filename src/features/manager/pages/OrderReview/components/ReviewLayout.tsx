import { useState, type ReactNode } from 'react'

import '../../../components/layout/mgrLayout.css'
import { OrderAttachmentsCard } from '../../../components/common/OrderAttachmentsCard'
import { OrderCustomerCard } from '../../../components/common/OrderCustomerCard'
import { OrderSiteVerificationCard } from '../../../components/common/OrderSiteVerificationCard'
import { useI18n } from '../../../../../shared/i18n'
import type { OrderDetail } from '../../../types/orders'
import { orderReviewPageMessages } from '../OrderReviewPage.messages'
import type { ReviewStep } from '../reviewTypes'
import { ReviewActionsSlot } from './ReviewActionsSlot'

/**
 * Detail layout of the review stages. Intake keeps customer information in the
 * sidebar and places actions after the request details; later stages use the
 * full workspace with actions below.
 */
export function ReviewLayout({
  order,
  wide = false,
  reviewStep,
  children,
}: {
  order: OrderDetail
  wide?: boolean
  reviewStep?: ReviewStep
  children: ReactNode
}) {
  const { t } = useI18n(orderReviewPageMessages)
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const actionTarget = <div ref={setSlot} className="mgr-actions-slot" />
  const actionsBelowContent = !wide && reviewStep === 1
  const showCustomerInSidebar = !wide && reviewStep === 1
  const showCustomerInMain =
    !wide && !showCustomerInSidebar && reviewStep !== 2 && reviewStep !== 3
  const showSiteVerificationInConditions = reviewStep === 3
  const hasAttachments = Boolean(order.attachments?.length)
  const showAttachmentsInMain =
    hasAttachments &&
    !showCustomerInSidebar &&
    reviewStep !== 2 &&
    reviewStep !== 4 &&
    !showSiteVerificationInConditions
  const showExtraInMain = showCustomerInMain || showAttachmentsInMain
  const sidebar = (
    <aside className="mgr-detail-side">
      {showCustomerInSidebar ? (
        <OrderCustomerCard order={order} t={t} hideEmpty />
      ) : null}
      {!wide && !actionsBelowContent ? actionTarget : null}
    </aside>
  )
  const main = (
    <div className="mgr-detail-main">
      {children}
      {showSiteVerificationInConditions ? (
        <OrderSiteVerificationCard order={order} t={t} />
      ) : null}
      {wide ? actionTarget : null}
      {showExtraInMain ? (
        <div
          className={`mgr-detail-extra${
            showCustomerInMain && showAttachmentsInMain ? '' : ' is-single'
          }`}
        >
          {showCustomerInMain ? (
            <OrderCustomerCard order={order} t={t} hideEmpty />
          ) : null}
          {showAttachmentsInMain ? <OrderAttachmentsCard order={order} t={t} /> : null}
        </div>
      ) : null}
    </div>
  )
  return (
    <ReviewActionsSlot.Provider value={slot}>
      <div
        className={[
          'mgr-detail-grid',
          wide ? 'is-wide' : '',
          reviewStep && reviewStep < 4
            ? `is-review-step-${reviewStep}`
            : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {wide ? (
          main
        ) : (
          <>
            {main}
            {sidebar}
            {actionsBelowContent ? actionTarget : null}
          </>
        )}
      </div>
    </ReviewActionsSlot.Provider>
  )
}
