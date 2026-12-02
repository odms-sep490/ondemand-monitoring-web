import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { FlightControls } from '../../src/features/drone-operator/pages/Flight/components/FlightControls'

function ToolbarQa() {
  const [moreOpen, setMoreOpen] = useState(false)
  const [action, setAction] = useState('')
  return <main style={{ height: '100vh', boxSizing: 'border-box', padding: 16, display: 'flex', alignItems: 'end', background: '#0b1220' }}>
    <output aria-label="QA action" style={{ position: 'absolute', top: 16, color: 'white' }}>{action}</output>
    <FlightControls canFly busyCommand={null} lidarDetailsOpen={false} moreOpen={moreOpen}
      status={{ online: true }} onCommand={setAction} onWeatherPreset={setAction}
      onToggleMore={() => setMoreOpen(value => !value)} onReviewMedia={() => setAction('review')}
      onFinishFlight={() => setAction('finish')} canFinishFlight
      onReferenceCapture={() => setAction('reference')} onFailMission={() => setAction('failure')} />
  </main>
}
createRoot(document.getElementById('root')!).render(<ToolbarQa />)
