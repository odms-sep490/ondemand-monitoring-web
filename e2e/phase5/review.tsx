import '@ant-design/v5-patch-for-react-19'
import { createRoot } from 'react-dom/client'
import { ScopeOffers } from '../../src/shared/components/ScopeOffers'
import { OfflineConfirmation } from '../../src/shared/components/OfflineConfirmation'
import { WorkCalendar } from '../../src/shared/components/WorkCalendar'
import { WorkflowDeadlines } from '../../src/shared/components/WorkflowDeadlines'
import { QuoteReadiness } from '../../src/shared/components/QuoteReadiness'
import { ExpiryPreview } from '../../src/shared/components/WorkflowProgress'
import { setHttpTransport } from '../../src/shared/api/httpClient'
import { setLanguage } from '../../src/shared/i18n'
setLanguage('vi')
setHttpTransport((url, init) => fetch(url, init))
const role = location.search.slice(1)
createRoot(document.getElementById('root')!).render(
  role === 'offline' ? (
    <OfflineConfirmation id="demo" />
  ) : role === 'calendar' ? (
    <WorkCalendar />
  ) : role === 'deadline' ? (
    <WorkflowDeadlines id="demo" />
  ) : role === 'manager' ? (
    <QuoteReadiness id="demo" refresh={() => {}} />
  ) : role === 'admin' ? (
    <ExpiryPreview />
  ) : (
    <ScopeOffers id="demo" manager={false} />
  ),
)
