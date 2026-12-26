import { useI18n } from '../../../../shared/i18n'
import type { CustomerChecklistReportItem } from '../../api/customerMissionReportApi'
import { customerReportMessages } from './messages'

// Preserve free-form notes. Only break at field boundaries from the postflight template.
const fieldBoundary =
  /(?<=\.)\s+(?=(?:Checklist công trình|Kiểm tra trước bay|Thời tiết|Kiểm tra sau bay|Work acceptance checklist|Precheck|Weather|Postcheck|Media): )/u

export function MissionResultSummary({
  items,
  summary,
}: {
  items: CustomerChecklistReportItem[]
  summary: string | null
}) {
  const { t } = useI18n(customerReportMessages)
  const counts = { passed: 0, failed: 0, unverified: 0, pending: 0 }
  for (const item of items) {
    if (item.status === 'UNABLE_TO_VERIFY') counts.unverified++
    else if (item.status !== 'COMPLETED') counts.pending++
    else if (item.assessment === 'COMPLIANT') counts.passed++
    else if (item.assessment === 'NON_COMPLIANT') counts.failed++
    else counts.pending++
  }

  const lines = summary?.trim().split(fieldBoundary) ?? []
  const notes = lines.map((line, index) => (
    <p key={index} className="cr-copy">
      {line}
    </p>
  ))
  if (!items.length)
    return summary?.trim() ? notes : <p className="cr-copy">{t.noSummary}</p>

  return (
    <div className="cr-outcome">
      <div className="cr-score">
        <strong>
          {counts.passed}/{items.length}
        </strong>
        <span>{t.passedItems}</span>
      </div>
      <div className="cr-meter" aria-hidden="true">
        <span style={{ width: `${(100 * counts.passed) / items.length}%` }} />
      </div>
      {counts.failed > 0 && (
        <div className="cr-failed">
          {t.assessment.NON_COMPLIANT} · {counts.failed}
        </div>
      )}
      {counts.unverified > 0 && (
        <div>
          {t.execution.UNABLE_TO_VERIFY} · {counts.unverified}
        </div>
      )}
      {counts.pending > 0 && (
        <div>
          {t.assessment.NOT_ASSESSED} · {counts.pending}
        </div>
      )}
      {lines.length > 1 || (summary?.length ?? 0) > 180 ? (
        <details>
          <summary>{t.flightDetails}</summary>
          {notes}
        </details>
      ) : (
        notes
      )}
    </div>
  )
}
