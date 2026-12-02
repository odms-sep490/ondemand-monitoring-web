import { OrderCriteriaTab } from './components/OrderCriteriaTab'
import { useState } from 'react'

import { useApiQuery } from '../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../shared/i18n'
import { adminApi } from '../../api/adminApi'
import { MockDataBadge } from '../../../../shared/components/ui'
import { PageHeader } from '../../../../shared/components/ui'
import { NoFlyZonesTab } from './components/NoFlyZonesTab'
import { PolicyTab } from './components/PolicyTab'
import { BaseChecklistPricingTab } from './components/BaseChecklistPricingTab'
import { CustomerAddedChecklistPricingTab } from './components/CustomerAddedChecklistPricingTab'
import { baseChecklistPricingApi } from '../../api/baseChecklistPricingApi'
import { operatingConfigPageMessages } from './OperatingConfigPage.messages'

type Tab = 'policy' | 'pricing' | 'customPricing' | 'nfz' | 'criteria'

export function OperatingConfigPage() {
  const { t } = useI18n(operatingConfigPageMessages)
  const [tab, setTab] = useState<Tab>('policy')
  const { data: policyData } = useApiQuery(
    (signal) => adminApi.listPolicies(signal),
    [],
  )
  const { data: weightsData } = useApiQuery(
    (signal) => adminApi.listWeights(signal),
    [],
  )
  const { data: nfzData } = useApiQuery(
    (signal) => adminApi.listNoFlyZones(signal),
    [],
  )

  const { data: pricingData } = useApiQuery(
    (signal) => baseChecklistPricingApi.list(signal),
    [],
  )

  const counts: Record<Tab, number> = {
    criteria: 0,
    customPricing: 0,
    policy: (policyData?.items.length ?? 0) + (weightsData?.items.length ?? 0),
    nfz: nfzData?.items.length ?? 0,
    pricing: pricingData?.length ?? 0,
  }
  const tabs: Array<{ key: Tab; label: string }> = [
    { key: 'criteria', label: 'Tiêu chí duyệt đơn' },
    { key: 'policy', label: t.policyTab },
    { key: 'pricing', label: 'Định giá' },
    { key: 'customPricing', label: t.customPricingTab },
    { key: 'nfz', label: t.nfzTab },
  ]

  return (
    <div>
      <PageHeader
        title={t.title}
        subtitle={t.subtitle}
        actions={<MockDataBadge />}
      />
      <div className="adm-tabs" role="tablist">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => setTab(item.key)}
            className={`adm-tab${tab === item.key ? ' is-active' : ''}`}
          >
            {item.label}
            {item.key !== 'criteria' && item.key !== 'customPricing' && (
              <span className="adm-tab-count odm-mono">{counts[item.key]}</span>
            )}
          </button>
        ))}
      </div>
      {tab === 'criteria' && <OrderCriteriaTab />}
      {tab === 'policy' && <PolicyTab />}
      {tab === 'pricing' && <BaseChecklistPricingTab />}
      {tab === 'customPricing' && <CustomerAddedChecklistPricingTab />}
      {tab === 'nfz' && <NoFlyZonesTab />}
    </div>
  )
}
