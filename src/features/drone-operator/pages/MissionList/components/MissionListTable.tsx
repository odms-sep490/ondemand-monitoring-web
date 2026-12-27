import { StatusBadge } from '../../../../../shared/components/odm/StatusBadge'
import { useI18n } from '../../../../../shared/i18n'
import { setActiveMissionId } from '../../../api/liveMission'
import { formatDeviceLabel } from '../../../lib/deviceLabel'
import { formatDeadline } from '../../../lib/formatDeadline'
import { operatorHref } from '../../../routes'
import type { OperatorMission } from '../../../types/mission'
import { missionListTableMessages } from './MissionListTable.messages'
import { missionDetailPageMessages } from '../../MissionDetail/MissionDetailPage.messages'
import {
  actionFor,
  weekdayDdMm,
  STATUS_TONE,
  MANAGER_SUBMISSION_TONE,
} from '../missionTableHelpers'

export function MissionListTable({
  missions,
  now,
  showSubmission = true,
  showDeadline = true,
}: {
  missions: OperatorMission[]
  now: Date
  /** The "sent to manager" column only matters once a Mission is finished. */
  showSubmission?: boolean
  showDeadline?: boolean
}) {
  const { t, lang, locale } = useI18n(missionListTableMessages)
  const today = now.toISOString().slice(0, 10)

  if (missions.length === 0) {
    return (
      <div
        className="odm-card"
        style={{ borderTop: 0, borderRadius: '0 0 var(--mgr-radius) var(--mgr-radius)' }}
      >
        <div
          className="odm-card-body"
          style={{ padding: '48px 24px', textAlign: 'center' }}
        >
          <div style={{ fontWeight: 600, marginBottom: 6 }}>{t.emptyTitle}</div>
          <div style={{ color: 'var(--tx3)' }}>{t.emptyBody}</div>
        </div>
      </div>
    )
  }

  return (
    <div
      className="odm-card odm-opr-mission-table-scroll"
      style={{ borderTop: 0, borderRadius: '0 0 var(--mgr-radius) var(--mgr-radius)', overflowX: 'auto' }}
      role="region"
      aria-label={
        lang === 'vi'
          ? 'Bảng nhiệm vụ, cuộn ngang để xem đầy đủ thông tin'
          : 'Mission table, scroll horizontally to see all details'
      }
      tabIndex={0}
    >
      <table className="odm-table odm-opr-mission-table">
        <thead>
          <tr>
            <th className="odm-opr-mission-code">{t.columns.code}</th>
            <th className="odm-opr-mission-job">{t.columns.job}</th>
            <th className="odm-opr-mission-time">{t.columns.time}</th>
            <th className="odm-opr-mission-device">{t.columns.drone}</th>
            <th className="odm-opr-mission-status">{t.columns.status}</th>
            {showSubmission && (
              <th className="odm-opr-mission-manager">
                {t.columns.managerSubmission}
              </th>
            )}
            {showDeadline && <th className="odm-opr-mission-deadline">{t.columns.deadline}</th>}
            <th className="odm-opr-mission-action" />
          </tr>
        </thead>
        <tbody>
          {missions.map((mission) => {
            const declined = mission.status === 'REJECTED'
            const currentStatus = declined ? mission.status : mission.backendStatus ?? mission.status
            const baseAction = declined
              ? { label: t.action.details, cls: '', href: operatorHref({ screen: 'missionDetail', missionId: mission.id }) }
              : actionFor(mission, t)
            const action =
              mission.status === 'PENDING' &&
              baseAction.label === t.action.details
                ? { ...baseAction, label: 'Xem & phản hồi', cls: 'odm-btn-p' }
                : baseAction
            const deviceLabel = formatDeviceLabel(mission)
            const title = mission.title.trim()
            const rawService = mission.serviceLabel.trim()
            const service = rawService === '—' ? '' : rawService
            const missionCode = (mission.missionCode ?? mission.id).trim()
            const objects = mission.monitoringObjects ?? []
            const objectNames = objects
              .map((obj) => obj.name?.trim())
              .filter((name): name is string => Boolean(name))
            const totalChecklistItems = objects.reduce(
              (sum, obj) => sum + (obj.checklistCount ?? 0),
              0,
            )
            const objectSummary =
              objectNames.length > 2
                ? `${objectNames.slice(0, 2).join(', ')} +${objectNames.length - 2}`
                : objectNames.join(', ')
            const fallbackJobTitle =
              title.toLowerCase() === missionCode.toLowerCase()
                ? service
                : title || service
            const jobTitle = objectSummary || fallbackJobTitle || '—'
            const waitingForHandover = currentStatus === 'PENDING_CONFIRMATION' &&
              mission.deviceAssignmentStatus === 'READY_TO_FLY' &&
              (mission.acceptedStaffCount ?? 0) >= (mission.assignedStaffCount ?? 0)
            const preflightPassed = mission.deviceCheckStatus === 'PASSED' ||
              mission.deviceAssignmentStatus === 'READY_TO_FLY'
            const needsPreflight = currentStatus === 'PENDING_CONFIRMATION' &&
              (mission.myResponseStatus === 'ACCEPTED' ||
                mission.status === 'ACCEPTED' ||
                mission.deviceReplacementCompleted) &&
              Boolean(deviceLabel) &&
              !preflightPassed
            return (
              <tr key={mission.id}>
                <td>
                  <a
                    className="odm-mono"
                    href={operatorHref({
                      screen: 'missionDetail',
                      missionId: mission.id,
                    })}
                    onClick={() => setActiveMissionId(mission.id)}
                    style={{
                      fontWeight: 600,
                      color: 'var(--blue)',
                      textDecoration: 'none',
                    }}
                  >
                    {mission.missionCode ?? mission.id}
                  </a>
                </td>
                <td className="odm-opr-mission-job">
                  {jobTitle && <div className="odm-opr-mission-title">{jobTitle}</div>}
                  {mission.location && (
                    <div className="odm-opr-mission-location">{mission.location}</div>
                  )}
                  {(totalChecklistItems > 0 || (service && service.toLowerCase() !== jobTitle.toLowerCase())) && (
                    <div className="odm-opr-mission-chips">
                      {totalChecklistItems > 0 && (
                        <span className="odm-opr-chip">
                          {lang === 'vi'
                            ? `${totalChecklistItems} hạng mục`
                            : `${totalChecklistItems} items`}
                        </span>
                      )}
                      {service && service.toLowerCase() !== jobTitle.toLowerCase() ? (
                        <span className="odm-opr-chip is-muted">{service}</span>
                      ) : null}
                    </div>
                  )}
                </td>
                <td>
                  <div className="odm-tn">
                    {weekdayDdMm(mission.date, today, t, locale)}
                  </div>
                  <div
                    className="odm-tn"
                    style={{ color: 'var(--tx3)', fontSize: 11.5 }}
                  >
                    {mission.startTime && mission.endTime
                      ? `${mission.startTime}–${mission.endTime}`
                      : '—'}
                  </div>
                </td>
                <td className="odm-opr-mission-device">
                  {deviceLabel ? (
                    deviceLabel
                  ) : (
                    <span style={{ color: 'var(--tx3)' }}>{t.unassigned}</span>
                  )}
                </td>
                <td className="odm-opr-mission-status-cell">
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      gap: 5,
                    }}
                  >
                    {!mission.deviceReplacementRequested || declined ? <StatusBadge
                      tone={
                        STATUS_TONE[
                          currentStatus as keyof typeof STATUS_TONE
                        ] ?? 'gray'
                      }
                    >
                      {waitingForHandover ? missionDetailPageMessages[lang].statusHandover : needsPreflight ? t.preflightRequired : (t.statusLabel as Record<string, string>)[
                        currentStatus
                      ] ?? currentStatus}
                    </StatusBadge> : null}
                    {!declined && mission.deviceReplacementRequested ? (
                      <span
                        className="odm-opr-mission-replacement-request"
                        style={{
                          color: 'var(--red-fg)',
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        {t.replacementRequestPending}
                      </span>
                    ) : !declined && mission.deviceReplacementCompleted && !preflightPassed ? (
                      <StatusBadge tone="green">
                        {t.replacementCompleted}
                      </StatusBadge>
                    ) : null}
                  </div>
                </td>
                {showSubmission && (
                  <td>
                    {currentStatus === 'COMPLETED' ||
                    currentStatus === 'FAILED' ? (
                      <StatusBadge
                        tone={
                          currentStatus === 'FAILED'
                            ? 'red'
                            : MANAGER_SUBMISSION_TONE[
                                mission.managerSubmissionStatus ?? 'NEEDS_SUBMIT'
                              ]
                        }
                      >
                        {currentStatus === 'FAILED'
                          ? t.managerSubmissionLabel.FAILED
                          : t.managerSubmissionLabel[
                              mission.managerSubmissionStatus ?? 'NEEDS_SUBMIT'
                            ]}
                      </StatusBadge>
                    ) : (
                      <span style={{ color: 'var(--tx3)' }}>—</span>
                    )}
                  </td>
                )}
                {showDeadline && (
                  <td>
                    <span className="odm-tn" style={{ fontWeight: 500 }}>
                      {declined ? '—' : formatDeadline(mission, now, lang)}
                    </span>
                  </td>
                )}
                <td style={{ textAlign: 'right' }}>
                  {action ? (
                    <a
                      className={`odm-btn odm-btn-sm ${action.cls}`}
                      href={action.href}
                      onClick={() => setActiveMissionId(mission.id)}
                    >
                      {action.label}
                    </a>
                  ) : null}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
