import type { OperatorMission } from '../../../types/mission'
import { StatusBadge } from '../../../../../shared/components/odm/StatusBadge'
import { STATUS_TONE } from '../missionConstants'
import {
  missionStatusLabel,
  formatVnDate,
  locationLabel,
  formatCoord,
  missionCoverageRadius,
} from '../missionFormat'
import { InfoRow } from './InfoRow'
import { Icon } from '../../../../../shared/components/Icon'
import { CoverageMetricInfo } from '../../../../../shared/components/coverage/CoverageMetricInfo'

// ─── Mission info card ────────────────────────────────────────────────────────

export function MissionInfoCard({
  mission,
  compact = false,
  overview = false,
}: {
  mission: OperatorMission
  compact?: boolean
  overview?: boolean
}) {
  const radius = missionCoverageRadius(mission)
  const areaRows = radius
    ? [
        {
          icon: <Icon name="route" width={15} height={15} />,
          label: radius.label,
          value: `${radius.meters} m`,
          hint: <CoverageMetricInfo metric="radius" />,
        },
        {
          icon: <Icon name="leaf" width={15} height={15} />,
          label: 'Diện tích',
          value: radius.area,
          hint: <CoverageMetricInfo metric="area" />,
        },
        {
          icon: <Icon name="activity" width={15} height={15} />,
          label: 'Chu vi',
          value: radius.perimeter,
          hint: <CoverageMetricInfo metric="perimeter" />,
        },
      ]
    : []
  const overviewRows = [
    {
      icon: <Icon name="clock" width={15} height={15} />,
      label: 'Ngày bay',
      value: formatVnDate(mission.date),
    },
    {
      icon: <Icon name="clock" width={15} height={15} />,
      label: 'Khung giờ bay dự kiến',
      value:
        mission.startTime && mission.endTime
          ? `Từ ${mission.startTime} đến ${mission.endTime}`
          : mission.startTime
            ? `Bắt đầu lúc ${mission.startTime}`
            : mission.endTime
              ? `Kết thúc lúc ${mission.endTime}`
              : 'Chưa lên lịch',
    },
    {
      icon: <Icon name="map-pin" width={15} height={15} />,
      label: 'Địa điểm',
      value: locationLabel(mission.location),
    },
    ...areaRows,
    ...(mission.serviceLabel.trim()
      ? [
          {
            icon: <Icon name="clipboard" width={15} height={15} />,
            label: 'Dịch vụ',
            value: mission.serviceLabel,
          },
        ]
      : []),
  ]

  return (
    <section
      className={`odm-card${overview ? ' mds-overview-info' : ''}`}
      aria-labelledby="mission-info-heading"
    >
      <div className="odm-card-header">
        <h2 id="mission-info-heading" className="mds-card-heading">
          {compact
            ? 'Thông tin bổ sung'
            : overview
              ? 'Lịch & khu vực'
              : 'Thông tin nhiệm vụ'}
        </h2>
        {!compact && !overview ? (
          <StatusBadge
            tone={
              STATUS_TONE[
                (mission.backendStatus ??
                  mission.status) as OperatorMission['status']
              ]
            }
          >
            {missionStatusLabel(mission.backendStatus ?? mission.status)}
          </StatusBadge>
        ) : null}
      </div>
      <div className="odm-card-body" style={{ padding: '10px 14px' }}>
        {overview ? (
          <>
            {overviewRows.map((row) => (
              <InfoRow
                key={row.label}
                icon={row.icon}
                label={row.label}
                value={row.value}
                hint={'hint' in row ? row.hint : undefined}
              />
            ))}
          </>
        ) : null}
        {!compact && !overview ? (
          <>
            <InfoRow
              icon={<Icon name="file-text" width={15} height={15} />}
              label="Mã nhiệm vụ"
              value={mission.missionCode ?? mission.id}
            />
            <InfoRow
              icon={<Icon name="activity" width={15} height={15} />}
              label="Trạng thái hệ thống"
              value={missionStatusLabel(
                mission.backendStatus ?? mission.status,
              )}
            />
            <InfoRow
              icon={<Icon name="clock" width={15} height={15} />}
              label="Ngày bay"
              value={formatVnDate(mission.date)}
            />
            <InfoRow
              icon={<Icon name="clock" width={15} height={15} />}
              label="Giờ bắt đầu"
              value={mission.startTime || 'Chưa lên lịch'}
            />
            <InfoRow
              icon={<Icon name="clock" width={15} height={15} />}
              label="Giờ kết thúc"
              value={mission.endTime || 'Chưa lên lịch'}
            />
            <InfoRow
              icon={<Icon name="map-pin" width={15} height={15} />}
              label="Địa điểm"
              value={locationLabel(mission.location)}
            />
            {areaRows.length > 0 ? (
              areaRows.map((row) => (
                <InfoRow
                  key={row.label}
                  icon={row.icon}
                  label={row.label}
                  value={row.value}
                  hint={row.hint}
                />
              ))
            ) : (
              <InfoRow
                icon={<Icon name="route" width={15} height={15} />}
                label="Bán kính"
                value="—"
              />
            )}
          </>
        ) : null}
        <InfoRow
          icon={<Icon name="map-pin" width={15} height={15} />}
          label="Tọa độ GPS"
          value={`${formatCoord(mission.latitude)}, ${formatCoord(mission.longitude)}`}
        />
        {!compact && !overview ? (
          <InfoRow
            icon={<Icon name="clipboard" width={15} height={15} />}
            label="Loại nhiệm vụ"
            value={mission.serviceLabel}
          />
        ) : null}
      </div>
    </section>
  )
}
