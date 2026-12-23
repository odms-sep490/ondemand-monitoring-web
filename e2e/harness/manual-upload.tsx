import { createRoot } from 'react-dom/client'
import '../../src/styles/global.css'
import '../../src/styles/odm.css'
import { authSession } from '../../src/features/auth/api/authSession'
import { setHttpTransport } from '../../src/shared/api/httpClient'
import { MissionExecutionPage } from '../../src/features/mission/execution/MissionExecutionPage'

authSession.clear()
setHttpTransport((input, init) => window.fetch(input, init))
createRoot(document.getElementById('root')!).render(<MissionExecutionPage missionId="laptop-test" />)
