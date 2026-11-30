import { useEffect, useState } from 'react'
import { missionApi } from '../../../../mission/api/missionApi'
import { cloneElement, type CSSProperties, type ReactElement } from 'react'
import { toolbarGroupStyle, buttonStyle } from './flightControlStyles'
import { flightControls } from './flightControlItems'
import { Icon } from './Icon'
import { inFlightControlMessages } from './InFlightControl.messages'
import { useI18n } from '../../../../../shared/i18n'
import type { FlightCommand, IconName } from '../inFlightTypes'

const quickButtonLayout: CSSProperties = {
  boxSizing: 'border-box',
  width: '100%',
  minWidth: 0,
  height: 'auto',
  minHeight: 58,
  padding: '6px 4px',
  fontSize: 10,
  lineHeight: 1.2,
  whiteSpace: 'normal',
  overflowWrap: 'normal',
  gap: 4,
}

export function FlightControlsHeader({
  onStartedChange,
  missionId,
  controlButton,
  onCommand,
  commandDisabled,
}: {
  onStartedChange: (started: boolean) => void
  missionId?: string
  controlButton: (item: {
    command: FlightCommand
    labelKey:
      | 'takeoff'
      | 'forward'
      | 'back'
      | 'left'
      | 'right'
      | 'land'
      | 'photo'
      | 'telemetry'
      | 'autoPlan'
      | 'eStop'
      | 'ascend'
      | 'descend'
      | 'yawLeft'
      | 'yawRight'
      | 'speedDown'
      | 'speedUp'
      | 'camera'
      | 'video'
      | 'lidar'
      | 'safety'
    icon: IconName
    tone?: 'danger' | 'amber' | undefined
  }) => ReactElement
  onCommand: (command: FlightCommand) => void
  commandDisabled: (command: FlightCommand) => boolean
}) {
  const [started, setStarted] = useState(false)
  const [starting, setStarting] = useState(false)
  const [checkingStart, setCheckingStart] = useState(true)
  useEffect(() => {
    let active = true
    setStarted(false)
    setCheckingStart(true)
    onStartedChange(false)
    if (missionId) void missionApi.getMissionById(missionId).then(result => {
      if (active) {
        const value = Boolean((result as unknown as { cockpitUsageStartedAt?: string }).cockpitUsageStartedAt)
        setStarted(value)
        onStartedChange(value)
        setCheckingStart(false)
      }
    }).catch(() => undefined)
    return () => { active = false }
  }, [missionId, onStartedChange])
  const { t } = useI18n(inFlightControlMessages)
  return (
    <div style={{ ...toolbarGroupStyle, alignContent: 'center' }}>
      <div
        style={{
          width: '100%',
          color: '#94a3b8',
          fontSize: 10,
          fontWeight: 850,
          marginBottom: 2,
        }}
      >
        {t.toolbar.quickActions}
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
          width: '100%',
          gap: 6,
        }}
      >
        <button
          type="button"
          data-flight-start="true"
          disabled={!missionId || checkingStart || starting || started}
          style={{ ...buttonStyle(), ...quickButtonLayout, background: '#075985', color: '#e0f2fe' }}
          onClick={async () => {
            if (!missionId || checkingStart || starting || started) return
            setStarting(true)
            try {
              await missionApi.openCockpitUsageSession(missionId)
              setStarted(true)
              onStartedChange(true)
            } catch (error) {
              window.alert(error instanceof Error ? error.message : 'Không thể bắt đầu chuyến bay')
            } finally { setStarting(false) }
          }}
        >{checkingStart ? 'Đang kiểm tra…' : started ? 'Đang tính giờ' : starting ? 'Đang bắt đầu…' : 'Bắt đầu chuyến bay'}</button>
        {flightControls.map((item) => {
          const button = controlButton(item) as ReactElement<{
            style?: CSSProperties
          }>
          return cloneElement(button, {
            style: { ...button.props.style, ...quickButtonLayout },
          })
        })}
        <button
          onClick={() => onCommand('stop')}
          disabled={commandDisabled('stop')}
          style={{
            ...buttonStyle(),
            ...quickButtonLayout,
            background: 'rgba(20,83,45,.82)',
            color: '#86efac',
          }}
          title={t.toolbar.hover}
        >
          <Icon name="joystick" size={14} />
          <span>{t.toolbar.hover}</span>
        </button>
      </div>
    </div>
  )
}
