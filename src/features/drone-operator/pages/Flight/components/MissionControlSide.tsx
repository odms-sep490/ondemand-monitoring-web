import { TelemetryPanel } from './TelemetryPanel'
import { MissionInfoPanel } from './MissionInfoPanel'
import { RealMiniMap } from './RealMiniMap'
import type { ControlStatus } from '../inFlightTypes'
import type { Mission } from '../../../types/omss'

export function MissionControlSide({
  controlStatus,
  mission,
  view = 'overview',
}: {
  controlStatus: ControlStatus | null
  mission: Mission
  view?: 'overview' | 'minimap'
}) {
  return (
    <aside
      className="mission-control-side"
      style={{
        minWidth: 0,
        minHeight: 0,
        height: '100%',
        maxHeight: '100%',
        overflowX: 'hidden',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        paddingRight: 4,
        scrollbarGutter: 'stable',
      }}
    >
      {view === 'overview' && (
        <>
          <TelemetryPanel status={controlStatus} />
          <MissionInfoPanel mission={mission} />
        </>
      )}
      <RealMiniMap status={controlStatus} mission={mission} />
    </aside>
  )
}
