import { OrderCriteriaTab } from './components/OrderCriteriaTab'
import { FlightScheduleTab } from './components/FlightScheduleTab'
import { OperatingAreasTab } from './components/OperatingAreasTab'
import { useState } from 'react'

import { useApiQuery } from '../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../shared/i18n'
import { MockDataBadge } from '../../../../shared/components/ui'
import { PageHeader } from '../../../../shared/components/ui'
import { PolicyTab } from './components/PolicyTab'
import { BaseChecklistPricingTab } from './components/BaseChecklistPricingTab'
import { CustomerAddedChecklistPricingTab } from './components/CustomerAddedChecklistPricingTab'
import { baseChecklistPricingApi } from '../../api/baseChecklistPricingApi'
import { operatingConfigPageMessages } from './OperatingConfigPage.messages'

import { ContractTemplateTab } from './components/ContractTemplateTab'

type Tab = 'templates' | 'policy' | 'pricing' | 'customPricing' | 'criteria' | 'schedule' | 'operatingAreas'

export function OperatingConfigPage() {
  const { t, lang } = useI18n(operatingConfigPageMessages)
  const [tab, setTab] = useState<Tab>('policy')

  const { data: pricingData } = useApiQuery(
    (signal) => baseChecklistPricingApi.list(signal),
    [],
  )

  const tabs: Array<{ key: Tab; label: string }> = [
    { key: 'criteria', label: 'Tiêu chí duyệt đơn' },
    { key: 'policy', label: t.policyTab },
    { key: 'schedule', label: t.scheduleTab },
    { key: 'operatingAreas', label: lang === 'vi' ? 'Vùng hoạt động' : 'Operating areas' },
    { key: 'pricing', label: 'Định giá' },
    { key: 'customPricing', label: t.customPricingTab },
    { key: 'templates', label: lang === 'vi' ? 'Mẫu hợp đồng' : 'Contract templates' },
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
            {item.key === 'pricing' && (
              <span className="adm-tab-count odm-mono">
                {pricingData?.length ?? 0}
              </span>
            )}
          </button>
        ))}
      </div>
      {tab === 'templates' && <ContractTemplateTab />}
      {tab === 'criteria' && <OrderCriteriaTab />}
      {tab === 'policy' && <PolicyTab />}
      {tab === 'schedule' && <FlightScheduleTab />}
      {tab === 'operatingAreas' && <OperatingAreasTab />}
      {tab === 'pricing' && <BaseChecklistPricingTab />}
      {tab === 'customPricing' && <CustomerAddedChecklistPricingTab />}
    </div>
  )
}
