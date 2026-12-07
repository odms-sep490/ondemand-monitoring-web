import { memo } from 'react'
import type { Mission } from '../../../types/omss'
import { useRenderDiagnostics } from '../useRenderDiagnostics'
import { useI18n } from '../../../../../shared/i18n'
import { inFlightControlMessages } from './InFlightControl.messages'
import { GlassPanel } from './GlassPanel'
import { FlightPlanGuide } from './FlightPlanGuide'

function formatMissionTime(
  mission: Mission,
  locale: string,
  labels: { date: string; timeWindow: string },
) {
  const dateFrom = mission.orderPreferredDateFrom
  const dateTo = mission.orderPreferredDateTo
  const formatDate = (value: string) => {
    const date = new Date(`${value}T12:00:00+07:00`)
    return Number.isNaN(date.getTime())
      ? value
      : new Intl.DateTimeFormat(locale, {
          dateStyle: 'long',
          timeZone: 'Asia/Ho_Chi_Minh',
        }).format(date)
  }
  const dateRange = dateFrom
    ? dateTo && dateTo !== dateFrom
      ? `${formatDate(dateFrom)} – ${formatDate(dateTo)}`
      : formatDate(dateFrom)
    : dateTo
      ? formatDate(dateTo)
      : ''
  const startTime = mission.orderPreferredTimeStart?.slice(0, 5)
  const endTime = mission.orderPreferredTimeEnd?.slice(0, 5)
  const timeRange =
    startTime && endTime
      ? `${startTime} – ${endTime}`
      : mission.orderPreferredTimeName || ''

  if (dateRange || timeRange) {
    return [
      dateRange ? `${labels.date}: ${dateRange}` : '',
      timeRange ? `${labels.timeWindow}: ${timeRange}` : '',
    ]
      .filter(Boolean)
      .join('\n')
  }
  if (!mission.scheduledAt) return '—'

  const scheduledAt = new Date(mission.scheduledAt)
  return Number.isNaN(scheduledAt.getTime())
    ? mission.scheduledAt
    : new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Ho_Chi_Minh',
      }).format(scheduledAt)
}

export const MissionInfoPanel = memo(function MissionInfoPanel({
  mission,
}: {
  mission: Mission
}) {
  useRenderDiagnostics('MissionInfo')
  const { t, locale } = useI18n(inFlightControlMessages)
  const missionTime = formatMissionTime(mission, locale, {
    date: t.missionInfo.date,
    timeWindow: t.missionInfo.timeWindow,
  })
  const gpsPoint =
    Number.isFinite(mission.lat) &&
    Number.isFinite(mission.lng) &&
    (mission.lat !== 0 || mission.lng !== 0)
      ? `${mission.lat.toFixed(6)}, ${mission.lng.toFixed(6)}`
      : '—'
  const routePoints = (mission.routePoints ?? [])
    .slice()
    .sort((a, b) => a.sequence - b.sequence)

  return (
    <GlassPanel
      style={{
        width: '100%',
        height: 'auto',
        minHeight: 'fit-content',
        flexShrink: 0,
        overflow: 'hidden',
        padding: 10,
      }}
    >
      <div
        style={{
          fontSize: 12,
          fontWeight: 950,
          color: '#cbd5e1',
          marginBottom: 8,
          letterSpacing: '.08em',
          textTransform: 'uppercase',
        }}
      >
        {t.missionInfo.title}
      </div>
      {(
        [
          {
            id: 'mission',
            label: t.missionInfo.missionCode,
            value: mission.missionCode || mission.id,
            mono: false,
          },
          {
            id: 'gpsPoint',
            label: t.missionInfo.gpsPoint,
            value: gpsPoint,
            mono: true,
          },
          {
            id: 'location',
            label: t.missionInfo.location,
            value: mission.location || '—',
            mono: false,
          },
          {
            id: 'requestedAltitude',
            label: t.missionInfo.requestedAltitude,
            value:
              Number.isFinite(mission.maxAltitudeM) && mission.maxAltitudeM > 0
                ? `${mission.maxAltitudeM} m`
                : '—',
            mono: false,
          },
          {
            id: 'scheduled',
            label: t.missionInfo.scheduled,
            value: missionTime,
            mono: false,
          },
        ] as const
      ).map(({ id, label, value, mono }) => {
        const isTimeWindow = id === 'scheduled'
        return (
          <div
            key={id}
            style={{
              display: 'flex',
              flexDirection: isTimeWindow ? 'column' : 'row',
              alignItems: isTimeWindow ? 'stretch' : 'center',
              justifyContent: 'space-between',
              gap: isTimeWindow ? 4 : 12,
              marginBottom: 4,
            }}
          >
            <span style={{ color: '#94a3b8', fontSize: 11 }}>{label}</span>
            <strong
              style={{
                minWidth: 0,
                color: '#e5edf8',
                fontSize: 12,
                fontFamily: mono ? 'var(--font-data)' : 'var(--font-ui)',
                overflow: isTimeWindow ? 'visible' : 'hidden',
                textOverflow: isTimeWindow ? 'clip' : 'ellipsis',
                whiteSpace: isTimeWindow ? 'pre-line' : 'nowrap',
                textAlign: isTimeWindow ? 'left' : 'right',
                lineHeight: isTimeWindow ? 1.45 : undefined,
              }}
            >
              {value}
            </strong>
          </div>
        )
      })}
      <FlightPlanGuide routePoints={routePoints} />
    </GlassPanel>
  )
})
