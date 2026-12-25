import { useApiQuery } from '../../../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../../../shared/i18n'
import { itemPricingApi } from '../../../../api/itemPricingApi'
import { AreaSuggestionSettingsSection } from './AreaSuggestionSettingsSection'
import { ConfigSection } from './ConfigSection'
import { DifficultyLevelsSection } from './DifficultyLevelsSection'
import { ObservationTypesSection } from './ObservationTypesSection'
import { itemPricingMessages } from './ItemPricingTab.messages'
import './itemPricing.css'

export function ItemPricingTab() {
  const { t } = useI18n(itemPricingMessages)
  const types = useApiQuery((signal) => itemPricingApi.listObservationTypes(signal), [])
  const levels = useApiQuery((signal) => itemPricingApi.listDifficultyLevels(signal), [])

  return (
    <div className="adm-ip">
      <header className="adm-ip-intro">
        <h2>{t.title}</h2>
        <p>{t.description}</p>
      </header>
      <ConfigSection types={types.data ?? []} levels={levels.data ?? []} />
      <ObservationTypesSection
        types={types.data}
        loading={types.loading}
        failed={Boolean(types.error)}
        reload={types.reload}
      />
      <DifficultyLevelsSection
        levels={levels.data}
        loading={levels.loading}
        failed={Boolean(levels.error)}
        reload={levels.reload}
      />
      <AreaSuggestionSettingsSection types={types.data ?? []} />
    </div>
  )
}
