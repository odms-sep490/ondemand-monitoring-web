import {
  formatIssueType,
  formatTicketTitle,
} from '../../../../manager/lib/ticketText'
import { maintenanceDeviceLabel } from '../maintenanceHelpers'
import { maintenancePageMessages } from '../MaintenancePage.messages'
import { useI18n } from '../../../../../shared/i18n'
import { getTicketSeverityLabel } from '../../../../../shared/lib/statusTone'
import type { TicketSeverity } from '../../../../../shared/types/domain'
import type { MaintenanceTicketDto } from '../../../api/maintenanceTicketApi'
import type { Dispatch, SetStateAction } from 'react'
import './TicketCard.css'

const BARCODE_WIDTHS = [2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2]

export function TicketCard({
  ticket,
  setSelectedTicket,
  setError,
}: {
  ticket: MaintenanceTicketDto
  setSelectedTicket: Dispatch<SetStateAction<MaintenanceTicketDto | null>>
  setError: Dispatch<SetStateAction<string | null>>
}) {
  const { t, locale, lang } = useI18n(maintenancePageMessages)
  const isResolved = ticket.status === 'RESOLVED' || ticket.status === 'CLOSED'
  const severity = (ticket.severity || 'MEDIUM').toUpperCase()
  const themeClass = isResolved
    ? 'is-resolved'
    : severity === 'CRITICAL'
      ? 'is-critical'
      : severity === 'HIGH'
        ? 'is-high'
        : severity === 'LOW'
          ? 'is-low'
          : 'is-medium'

  const severityLabel =
    getTicketSeverityLabel(
      (ticket.severity || 'MEDIUM') as TicketSeverity,
      lang,
    ) ?? t.severityUnknown

  return (
    <article className={`mnt-ticket ${themeClass}`}>
      <div className="mnt-ticket-band" aria-hidden="true" />

      <div className="mnt-ticket-head">
        <div className="mnt-ticket-serial-group">
          <span className="mnt-ticket-kicker">
            <span className="mnt-ticket-kicker-dot" aria-hidden="true" />
            {lang === 'en' ? 'MAINTENANCE TICKET' : 'PHIẾU BẢO TRÌ'}
          </span>
          <span className="mnt-ticket-code" title={ticket.ticketCode}>
            {ticket.ticketCode}
          </span>
        </div>
        <span className="mnt-ticket-severity">{severityLabel}</span>
      </div>

      <div className="mnt-ticket-body">
        <h3 className="mnt-ticket-title">
          {formatTicketTitle(
            ticket.description ||
              formatIssueType(ticket.issueType ?? '') ||
              t.defaultIssue,
            maintenanceDeviceLabel(ticket),
          )}
        </h3>

        <div className="mnt-ticket-meta-grid">
          <div className="mnt-ticket-meta-cell">
            <span className="mnt-ticket-meta-label">
              {t.droneLabel.replace(/:$/, '')}
            </span>
            <span
              className="mnt-ticket-meta-value is-mono"
              title={maintenanceDeviceLabel(ticket)}
            >
              {maintenanceDeviceLabel(ticket)}
            </span>
          </div>
          <div className="mnt-ticket-meta-cell">
            <span className="mnt-ticket-meta-label">
              {t.technicianLabel.replace(/:$/, '')}
            </span>
            <span
              className="mnt-ticket-meta-value"
              title={ticket.assignedTechnicianName || t.unassigned}
            >
              {ticket.assignedTechnicianName || t.unassigned}
            </span>
          </div>
        </div>

        {ticket.resolutionNotes && (
          <div className="mnt-ticket-report">
            <b>{t.reportLabel}</b> {ticket.resolutionNotes}
          </div>
        )}
      </div>

      <div className="mnt-ticket-perforation" aria-hidden="true">
        <div className="mnt-ticket-perforation-line" />
      </div>

      <div className="mnt-ticket-stub">
        <div className="mnt-ticket-stub-left">
          <div className="mnt-ticket-barcode" aria-hidden="true">
            {BARCODE_WIDTHS.map((w, idx) => (
              <span key={idx} style={{ width: w }} />
            ))}
          </div>
          <div className="mnt-ticket-date">
            <span className="mnt-ticket-date-label">
              {lang === 'en' ? 'OPENED' : 'NGÀY MỞ'}
            </span>
            <span className="mnt-ticket-date-val">
              {ticket.openedAt
                ? new Date(ticket.openedAt).toLocaleDateString(locale)
                : '—'}
            </span>
          </div>
        </div>

        {isResolved ? (
          <span className="mnt-ticket-resolved-stamp">
            <span className="mnt-ticket-resolved-dot" aria-hidden="true" />
            {t.resolved}
          </span>
        ) : (
          <button
            type="button"
            className="odm-btn odm-btn-p mnt-ticket-cta"
            onClick={() => {
              setSelectedTicket(ticket)
              setError(null)
            }}
          >
            {t.updateAndRestore}
          </button>
        )}
      </div>
    </article>
  )
}
