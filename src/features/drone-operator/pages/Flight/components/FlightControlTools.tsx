import type { ReactElement } from 'react'
import { toolbarGroupStyle, buttonStyle } from './flightControlStyles'
import { Icon } from './Icon'
import { useI18n } from '../../../../../shared/i18n'
import { mediaCaptureControls } from './flightControlItems'
import { inFlightControlMessages } from './InFlightControl.messages'
import type { FlightCommand, IconName } from '../inFlightTypes'

export function FlightControlTools({
  busyCommand,
  onFinishFlight,
  commandDisabled,
  finishFlightBusy,
  onFailMission,
  failMissionBusy,
  missionFailureRequested,
  canFinishFlight,
  finishFlightBlockedReason,
  controlButton,
}: {
  onReviewMedia?: (() => void) | undefined
  busyCommand: FlightCommand | null
  onReferenceCapture?: (() => void) | undefined
  referenceBusy?: boolean | undefined
  onFinishFlight: (() => void) | undefined
  commandDisabled: (command: FlightCommand) => boolean
  finishFlightBusy: boolean | undefined
  onFailMission?: () => void
  failMissionBusy?: boolean
  missionFailureRequested?: boolean
  canFinishFlight: boolean
  finishFlightBlockedReason?: string
  onCommand?: (command: FlightCommand) => void
  thermalEnabled?: boolean
  thermalLabel?: string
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
      | 'autoPlan'
      | 'eStop'
      | 'ascend'
      | 'descend'
      | 'yawLeft'
      | 'yawRight'
      | 'speedDown'
      | 'speedUp'
      | 'video'
      | 'lidar'
    icon: IconName
    tone?: 'danger' | 'amber' | undefined
  }) => ReactElement
}) {
  const { t } = useI18n(inFlightControlMessages)
  return (
    <div
      style={{
        ...toolbarGroupStyle,
        alignContent: 'center',
      }}
    >
      <div
        style={{
          width: '100%',
          color: '#94a3b8',
          fontSize: 10,
          fontWeight: 850,
          marginBottom: 2,
        }}
      >
        {t.toolbar.cameraTools}
      </div>
      {mediaCaptureControls.map(controlButton)}
      {onFinishFlight && (
        <button
          onClick={onFinishFlight}
          disabled={
            commandDisabled('return_to_base') ||
            finishFlightBusy ||
            !canFinishFlight
          }
          style={{
            ...buttonStyle(),
            width: 86,
            background: 'rgba(20,83,45,.82)',
            color: '#86efac',
          }}
          title={
            canFinishFlight
              ? t.toolbar.finishFlightTitle
              : finishFlightBlockedReason
          }
        >
          <Icon name="check" size={14} />
          <span>
            {finishFlightBusy ? t.toolbar.sending : t.toolbar.finishFlight}
          </span>
        </button>
      )}
      {onFailMission && (
        <button
          type="button"
          className="mctl-failure-action"
          onClick={onFailMission}
          disabled={busyCommand !== null || failMissionBusy || missionFailureRequested}
          aria-busy={failMissionBusy}
          style={{
            ...buttonStyle('danger'),
            width: 132,
            height: 38,
            borderRadius: 10,
            border: '1px solid rgba(252,165,165,.9)',
            background:
              'linear-gradient(180deg, rgba(185,28,28,.96), rgba(127,29,29,.94))',
            color: '#fff1f2',
            fontSize: 9,
            boxShadow:
              '0 4px 14px rgba(127,29,29,.32), inset 0 1px 0 rgba(255,255,255,.12)',
            cursor:
              busyCommand !== null || failMissionBusy || missionFailureRequested
                ? 'not-allowed'
                : 'pointer',
          }}
          title={
            missionFailureRequested
              ? t.toolbar.failureRequested
              : t.toolbar.failureTitle
          }
        >
          <Icon name="alert" size={14} />
          <span>
            {failMissionBusy
              ? t.toolbar.sending
              : missionFailureRequested
                ? t.toolbar.failureRequested
                : t.toolbar.failureAction}
          </span>
        </button>
      )}
    </div>
  )
}
