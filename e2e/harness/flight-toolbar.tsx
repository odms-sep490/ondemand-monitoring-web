import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { FlightControls } from '../../src/features/drone-operator/pages/Flight/components/FlightControls'

import { missionApi } from '../../src/features/mission/api/missionApi'

// Local harness only. The cockpit unlocks once the mission has started.
missionApi.getMissionById = async (id) => ({
  id,
  cockpitUsageStartedAt: new Date().toISOString(),
} as Awaited<ReturnType<typeof missionApi.getMissionById>>)

function ToolbarQa() {
  const [action, setAction] = useState('')
  return <main style={{ height: '100vh', boxSizing: 'border-box', padding: 16, display: 'flex', alignItems: 'end', background: '#0b1220' }}>
    <output aria-label="QA action" style={{ position: 'absolute', top: 16, color: 'white' }}>{action}</output>
    <FlightControls missionId="qa-flight" canFly busyCommand={null}
      status={{ online: true }} onCommand={setAction}
      onFinishFlight={() => setAction('finish')} canFinishFlight
      onReferenceCapture={() => setAction('reference')} onFailMission={() => setAction('failure')} />
  </main>
}
createRoot(document.getElementById('root')!).render(<ToolbarQa />)
