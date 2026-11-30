import { CameraFeed } from './CameraFeed'
import { Icon } from './Icon'
import { CameraStatusPanel } from './CameraStatusPanel'
import { ThermalPanel } from './ThermalPanel'
import { BatteryWarningBanner } from './BatteryWarningBanner'
import { CommandStatusBadge } from './CommandStatusBadge'
import { GeofenceBanner } from './GeofenceBanner'
import { getLanguage } from '../../../../../shared/i18n'
import type { ControlStatus, GeofenceStatus, WeatherPreset } from '../inFlightTypes'

const BAD_WEATHER_INFO: Partial<
  Record<
    WeatherPreset,
    {
      severity: 'warning' | 'danger'
      titleVi: string
      titleEn: string
      descVi: string
      descEn: string
    }
  >
> = {
  FOGGY: {
    severity: 'warning',
    titleVi: 'CẢNH BÁO THỜI TIẾT XẤU · SƯƠNG MÙ',
    titleEn: 'BAD WEATHER WARNING · FOGGY',
    descVi: 'Tầm nhìn giảm mạnh — giảm tốc độ bay và theo dõi cảm biến chặt chẽ.',
    descEn: 'Low visibility — reduce flight speed and monitor sensors closely.',
  },
  WINDY: {
    severity: 'warning',
    titleVi: 'CẢNH BÁO THỜI TIẾT XẤU · GIÓ MẠNH',
    titleEn: 'BAD WEATHER WARNING · STRONG WIND',
    descVi: 'Gió lớn ảnh hưởng độ ổn định và tiêu hao pin nhanh — giữ độ cao an toàn.',
    descEn: 'High wind affects stability and battery drain — maintain safe altitude.',
  },
  LIGHT_RAIN: {
    severity: 'warning',
    titleVi: 'CẢNH BÁO THỜI TIẾT XẤU · MƯA',
    titleEn: 'BAD WEATHER WARNING · RAIN',
    descVi: 'Mưa làm giảm tầm nhìn & ảnh hưởng cảm biến — cân nhắc quay về điểm xuất phát.',
    descEn: 'Rain degrades visibility and sensors — consider returning to base.',
  },
  HEAVY_RAIN: {
    severity: 'danger',
    titleVi: 'CẢNH BÁO NGUY HIỂM · MƯA TO',
    titleEn: 'CRITICAL WEATHER ALERT · HEAVY RAIN',
    descVi: 'Không an toàn để tiếp tục bay — khuyến nghị quay về hoặc hạ cánh khẩn cấp ngay!',
    descEn: 'Unsafe to continue flight — return to base or perform emergency landing!',
  },
}

export function MissionControlCamera({
  streamUrl,
  isOnline,
  handleOnline,
  handleOffline,
  controlStatus,
  thermalEnabled,
  thermalRows,
  showBatteryWarning,
  geofenceAlertActive,
  batteryState,
  batteryDisplay,
  lastCommand,
  geofenceTone,
  geofenceStatus,
  geofenceMessage,
  weatherPreset,
}: {
  streamUrl: string
  isOnline: boolean
  handleOnline: () => void
  handleOffline: () => void
  controlStatus: ControlStatus | null
  thermalEnabled: boolean
  thermalRows: string[][]
  showBatteryWarning: boolean
  geofenceAlertActive: boolean
  batteryState: 'NORMAL' | 'LOW' | 'CRITICAL' | 'EMERGENCY'
  batteryDisplay: string
  lastCommand: string
  geofenceTone: string
  geofenceStatus: GeofenceStatus
  geofenceMessage: string
  weatherPreset?: WeatherPreset
}) {
  const weatherAlert = weatherPreset ? BAD_WEATHER_INFO[weatherPreset] : undefined
  const isEn = getLanguage() === 'en'
  const isDangerWeather = weatherAlert?.severity === 'danger'

  return (
    <section
      className="mission-control-primary"
      style={{
        minWidth: 0,
        minHeight: 0,
        height: '100%',
        display: 'grid',
      }}
    >
      <div
        className="mission-control-camera-card"
        style={{
          position: 'relative',
          minWidth: 0,
          minHeight: 350,
          height: '100%',
          overflow: 'hidden',
          borderRadius: 10,
          border: weatherAlert
            ? isDangerWeather
              ? '1.5px solid rgba(248, 113, 113, 0.85)'
              : '1.5px solid rgba(251, 191, 36, 0.78)'
            : '1px solid rgba(59, 130, 246, 0.32)',
          background: '#020617',
          boxShadow: weatherAlert
            ? isDangerWeather
              ? '0 0 0 2px rgba(239, 68, 68, 0.28), 0 18px 45px rgba(0, 0, 0, 0.28)'
              : '0 0 0 2px rgba(245, 158, 11, 0.22), 0 18px 45px rgba(0, 0, 0, 0.24)'
            : '0 18px 45px rgba(0, 0, 0, 0.24)',
        }}
      >
        <CameraFeed
          streamUrl={streamUrl}
          isOnline={isOnline}
          onOnline={handleOnline}
          onOffline={handleOffline}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background:
              'radial-gradient(circle at center, transparent 0 42%, rgba(2,6,23,.08) 72%, rgba(2,6,23,.34) 100%)',
          }}
        />

        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: 78,
            height: 78,
            transform: 'translate(-50%,-50%)',
            color: 'rgba(226,232,240,.68)',
            pointerEvents: 'none',
          }}
        >
          <Icon name="crosshair" size={78} />
        </div>

        <CameraStatusPanel status={controlStatus} />

        {weatherAlert && (
          <div
            role="alert"
            aria-live="assertive"
            style={{
              position: 'absolute',
              top: 14,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 8,
              maxWidth: 'calc(100% - 28px)',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '9px 14px',
              borderRadius: 10,
              backdropFilter: 'blur(10px)',
              background: isDangerWeather
                ? 'rgba(127, 29, 29, 0.92)'
                : 'rgba(120, 53, 15, 0.90)',
              border: isDangerWeather
                ? '1px solid rgba(252, 165, 165, 0.85)'
                : '1px solid rgba(253, 224, 71, 0.72)',
              boxShadow: isDangerWeather
                ? '0 8px 24px rgba(185, 28, 28, 0.45)'
                : '0 8px 24px rgba(180, 83, 9, 0.38)',
              color: '#fff',
              pointerEvents: 'none',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 28,
                height: 28,
                borderRadius: 8,
                flexShrink: 0,
                background: isDangerWeather
                  ? 'rgba(239, 68, 68, 0.32)'
                  : 'rgba(245, 158, 11, 0.28)',
                color: isDangerWeather ? '#fecaca' : '#fde68a',
              }}
            >
              <Icon name="alert" size={16} />
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <strong
                style={{
                  fontSize: 11.5,
                  fontWeight: 800,
                  letterSpacing: '0.03em',
                  color: isDangerWeather ? '#fee2e2' : '#fef3c7',
                }}
              >
                {isEn ? weatherAlert.titleEn : weatherAlert.titleVi}
              </strong>
              <span
                style={{
                  fontSize: 11,
                  lineHeight: 1.35,
                  color: 'rgba(255, 255, 255, 0.92)',
                }}
              >
                {isEn ? weatherAlert.descEn : weatherAlert.descVi}
              </span>
            </div>
          </div>
        )}

        {thermalEnabled && (
          <ThermalPanel
            controlStatus={controlStatus}
            thermalRows={thermalRows}
          />
        )}

        {showBatteryWarning && (
          <BatteryWarningBanner
            geofenceAlertActive={geofenceAlertActive}
            batteryState={batteryState}
            batteryDisplay={batteryDisplay}
          />
        )}

        <CommandStatusBadge
          lastCommand={lastCommand}
        />

        {geofenceAlertActive && (
          <GeofenceBanner
            geofenceTone={geofenceTone}
            geofenceStatus={geofenceStatus}
            geofenceMessage={geofenceMessage}
          />
        )}
      </div>
    </section>
  )
}
