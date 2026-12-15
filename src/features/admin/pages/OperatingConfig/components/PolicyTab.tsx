import { useI18n } from '../../../../../shared/i18n'
import { OrderExpirationSettings } from './OrderExpirationSettings'
import { policyTabMessages } from './PolicyTab.messages'

export function PolicyTab() {
  const { t } = useI18n(policyTabMessages)
  return (
    <div className="adm-stack">
      <section>
        <h2 className="adm-section-title">{t.expirationTimeouts}</h2>
        <OrderExpirationSettings />
      </section>
    </div>
  )
}
