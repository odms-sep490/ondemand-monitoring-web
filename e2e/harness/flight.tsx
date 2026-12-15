import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { SatelliteFlightMap } from '../../src/features/drone-operator/pages/Flight/components/SatelliteFlightMap'
import { useControlStatus } from '../../src/features/drone-operator/pages/Flight/useControlStatus'
import { useFlightTelemetry } from '../../src/features/drone-operator/pages/Flight/useFlightTelemetry'
import type { ControlStatus } from '../../src/features/drone-operator/pages/Flight/inFlightTypes'
import '../../src/features/drone-operator/pages/Flight/components/SatelliteFlightMap.css'

function FlightTelemetryHarness() {
  const [controlStatus, setControlStatus] = useState<ControlStatus | null>(null)
  const [, setIsOnline] = useState(false)
  const [, setStreamRevision] = useState(0)
  useControlStatus({ setControlStatus, setIsOnline, setStreamRevision })
  const { cameraTelemetry } = useFlightTelemetry({ controlStatus })
  return <main className="satellite-flight-screen">
    <SatelliteFlightMap missionId="MS-1" target={{ latitude: 10.83, longitude: 106.70 }}
      drone={controlStatus?.positionGps ?? null} />
    <output data-testid="camera-latitude">{cameraTelemetry?.latitude}</output>
  </main>
}

createRoot(document.getElementById('root')!).render(<FlightTelemetryHarness />)
