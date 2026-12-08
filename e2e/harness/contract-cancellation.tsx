import { createRoot } from 'react-dom/client'
import { OrderContractPanel } from '../../src/features/contract/OrderContractPanel'
import { setLanguage } from '../../src/shared/i18n'

import { setHttpTransport } from '../../src/shared/api/httpClient'

setHttpTransport((url, init) => fetch(new URL(url).pathname + new URL(url).search, init))
setLanguage('vi')
createRoot(document.getElementById('root')!).render(
  <main style={{ maxWidth: 1200, margin: '24px auto', padding: 16, fontFamily: 'Arial, sans-serif' }}>
    <OrderContractPanel orderId="cancel-qa" mode="manager" />
  </main>,
)
