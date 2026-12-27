import { Alert } from 'antd'
import { useEffect, useState } from 'react'
import type { OrderReviewMessages } from '../OrderReviewPage.messages'
import type { LegalReviewStatus, OrderDetail } from '../../../types/orders'
import { OrderIcon } from '../../../components/common/OrderIcon'
import { OrderLocationCard } from './OrderLocationCard'
import { OrderAreaFilesSection } from '../../../components/common/OrderSiteVerificationCard'
import { resolveOrderGpsCenter } from '../../../components/common/orderGps'
import { areaReviewFromOrder } from '../areaHelpers'
import { useCachedAreaAssessment } from '../useCachedAreaAssessment'
import { AreaReviewDialog } from './AreaReviewDialog'
import { AreaAssessmentBody } from './AreaAssessmentBody'
import { ScopeHistory } from '../../../../../shared/components/ScopeHistory'
import { ChecklistHistory } from '../../../../../shared/components/ChecklistHistory'
import { ManagerAreaReview } from './ManagerAreaReview'
import { useI18n } from '../../../../../shared/i18n'
import { orderAreaCheckMessages } from './OrderAreaCheck.messages'
import { objectServices } from '../../../../../shared/lib/orderServices'
import {
  ManagerObjectScopeCard,
  type ManagerScopeSnapshot,
} from './ManagerObjectScopeCard'

export function OrderAreaCheck({
  order,
  t,
  scopeSnapshot = null,
  onReviewSaved,
}: {
  order: OrderDetail
  t: OrderReviewMessages
  scopeSnapshot?: ManagerScopeSnapshot | null
  onReviewSaved?: (status: LegalReviewStatus) => void
}) {
  const { t: ta, lang } = useI18n(orderAreaCheckMessages)
  const areaFileCount = order.areaFiles?.length ?? 0
  const [review, setReview] = useState(() => areaReviewFromOrder(order))
  const [reviewOpen, setReviewOpen] = useState(false)
  useEffect(() => {
    setReview(areaReviewFromOrder(order))
  }, [
    order.id,
    order.legalReviewStatus,
    order.requestedScopeFeasible,
    order.flightAreaReviewReason,
    order.flightAreaReviewNote,
    order.flightAreaReviewedByName,
    order.flightAreaReviewedAt,
    order.updatedAt,
  ])
  const resolved = resolveOrderGpsCenter(order.center)
  const latitude = resolved?.center.lat
  const longitude = resolved?.center.lon
  const radiusM = order.radiusM ?? 0
  const altitudeM = order.altitudeM ?? undefined
  const assessment = useCachedAreaAssessment({
    latitude,
    longitude,
    radiusM,
    altitudeM,
    coverageArea: order.coverageArea,
  })

  const data = assessment.data
  const ministryViolatedZones = data?.ministryFlightBan?.available
    ? data.ministryFlightBan.violatedZones
    : []
  const hasMinistryViolations = ministryViolatedZones.length > 0

  return (
    <section className="odm-or-area-check" aria-label={ta.title}>
      <div className="odm-or-area-check-head">
        <div>
          <h2>{ta.title}</h2>
          <p>{ta.intro}</p>
        </div>
      </div>

      {order.monitoringAreaWarning && (
        <Alert type="warning" showIcon message={order.monitoringAreaWarning === 'RESTRICTED'
          ? (lang === 'vi' ? 'Khi gửi đơn, vùng giám sát giao với vùng hạn chế. Kiểm tra phạm vi và giấy phép.' : 'Restriction detected at submission. Check coverage and permits.')
          : (lang === 'vi' ? 'Chưa xác minh được vùng bay khi gửi đơn. Vui lòng kiểm tra lại.' : 'Airspace unverified at submission. Please recheck.')} />
      )}
      {scopeSnapshot ? (
        <ManagerObjectScopeCard scope={scopeSnapshot} mode="area" />
      ) : (
        !objectServices(order) && (
          <>
            <ChecklistHistory order={order.id} legacy />
            {order.scopeRevisionId && (
              <ScopeHistory key={order.scopeRevisionId} order={order.id} current={order.scopeRevisionId} />
            )}
          </>
        )
      )}
      <div className="odm-or-area-check-grid">
        <OrderLocationCard
          order={order}
          t={t}
          showAreaAddress
          showAreaFiles={false}
          scopeSnapshot={scopeSnapshot}
        />
        <section className="odm-or-card odm-or-area-result-card">
          <header className="odm-or-card-head">
            <span className="odm-or-card-title odm-or-area-title">
              <span className="odm-or-area-title-icon" aria-hidden="true">
                <OrderIcon name="chart" size={20} />
              </span>
              {ta.resultTitle}
            </span>
            {order.status === 'UNDER_REVIEW' && assessment.canCheck ? (
              <button
                type="button"
                className={`odm-or-area-refresh${assessment.loading ? ' is-loading' : ''}`}
                onClick={assessment.reload}
                disabled={assessment.loading}
                aria-label={assessment.loading ? ta.checking : ta.recheck}
                title={assessment.loading ? ta.checking : ta.recheck}
              >
                <OrderIcon name="refresh" size={18} />
              </button>
            ) : null}
          </header>
          <div
            className="odm-or-card-body odm-or-area-results"
            role="region"
            aria-label={ta.resultTitle}
            tabIndex={0}
          >
            {!assessment.canCheck ? (
              <p className="odm-or-empty">{ta.missingCoords}</p>
            ) : assessment.loading && !data ? (
              <p className="odm-or-empty">{ta.analyzing}</p>
            ) : data ? (
              <AreaAssessmentBody
                data={data}
                hasMinistryViolations={hasMinistryViolations}
                ministryViolatedZones={ministryViolatedZones}
              />
            ) : null}
            <ManagerAreaReview
              order={order}
              review={review}
              onEdit={() => setReviewOpen(true)}
            />
          </div>
        </section>
      </div>
      {areaFileCount > 0 && (
        <details key={order.id} className="odm-or-req-docs-group">
          <summary className="odm-or-req-docs-head">
            <span className="odm-or-req-docs-title">
              <OrderIcon name="area" size={16} />
              <strong>{lang === 'en' ? 'Area files' : 'Tệp khu vực'}</strong>
              <span className="odm-or-req-docs-count">{areaFileCount}</span>
            </span>
            <span className="odm-or-req-docs-controls">
              <span className="odm-or-req-docs-expand">{lang === 'en' ? 'Expand' : 'Mở'}</span>
              <span className="odm-or-req-docs-collapse">{lang === 'en' ? 'Collapse' : 'Thu gọn'}</span>
            </span>
          </summary>
          <div className="odm-or-req-docs-body">
            <OrderAreaFilesSection
              areaFiles={order.areaFiles}
              downloadLabel={t.download}
              showHeading={false}
            />
          </div>
        </details>
      )}
      {reviewOpen ? (
        <AreaReviewDialog
          order={order}
          initial={review}
          zoneCount={ministryViolatedZones.length}
          onClose={() => setReviewOpen(false)}
          onSaved={(next) => {
            setReview(next)
            setReviewOpen(false)
            onReviewSaved?.(next.status)
          }}
        />
      ) : null}
    </section>
  )
}
