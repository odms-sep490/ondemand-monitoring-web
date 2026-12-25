import { apiRequest } from '../../../shared/api/httpClient'

const BASE = '/api/admin/item-pricing'

/** Global pricing parameters of one config version (amounts in whole VND). */
export type ItemPricingParams = {
  deployFee: number
  areaFreeHa: number
  areaStepHa: number
  areaStepPrice: number
  heightFreeM: number
  heightPricePerM: number
  heightMaxM: number
  photoPrice: number
  photoMin: number
  clipPrice: number
  clipBlockSeconds: number
  clipBlockPrice: number
}

/** Admin-configured texts of one kind of price line. */
export type LineTemplate = {
  labelVi: string
  labelEn: string
  unitVi: string
  unitEn: string
  specTemplateVi: string
  specTemplateEn: string
}

/** Keyed by line code; versions created before templates existed have `{}`. */
export type LineTemplates = Record<string, LineTemplate>

export type LineCodeInfo = {
  code: string
  lineCode: string
  description: string
  placeholders: { name: string; description: string }[]
}

/**
 * Rates for work added to an approved order (supplementary quotes). `null` means "same as the base rate";
 * for the deployment fee `null` means no extra deployment fee.
 */
export type SupplementaryRates = {
  deployFee: number | null
  areaStepPrice: number | null
  heightPricePerM: number | null
  photoPrice: number | null
  clipPrice: number | null
  clipBlockPrice: number | null
}

export type ItemPricingConfigRequest = ItemPricingParams & {
  changeNote?: string
  lineTemplates: LineTemplates
  supplementary?: SupplementaryRates | null
  /** Deposit taken when the invoice is issued, in percent; null uses the server default. */
  depositPercent?: number | null
}

export type ItemPricingConfigView = ItemPricingParams & {
  id: string
  configVersion: number
  active: boolean
  currency: string
  effectiveFrom: string
  effectiveTo: string | null
  changeNote: string | null
  changedBy: string | null
  lineTemplates: LineTemplates
  supplementary?: SupplementaryRates | null
  depositPercent?: number | null
}

export type ItemPricingConfigOverview = {
  current: ItemPricingConfigView | null
  versions: ItemPricingConfigView[]
}

export type ObservationTypeInput = {
  nameVi: string
  nameEn: string
  description: string | null
  basePrice: number
  sortOrder: number | null
  /** Base price of a new item of this type added by a supplementary quote; null = same as basePrice. */
  supplementaryBasePrice?: number | null
}

export type ObservationTypeCreateRequest = ObservationTypeInput & {
  code: string
}

export type ObservationTypeView = {
  id: string
  code: string
  nameVi: string
  nameEn: string
  description: string | null
  basePrice: number
  active: boolean
  sortOrder: number
  supplementaryBasePrice?: number | null
}

export type DifficultyLevelInput = {
  nameVi: string
  nameEn: string
  coefficient: number
  sortOrder: number | null
}

export type DifficultyLevelCreateRequest = DifficultyLevelInput & {
  code: string
}

export type DifficultyLevelView = {
  id: string
  code: string
  nameVi: string
  nameEn: string
  coefficient: number
  active: boolean
  sortOrder: number
}

const post = <T>(path: string, body?: unknown) =>
  apiRequest<T>(`${BASE}${path}`, { method: 'POST', body })

const segment = (id: string) => encodeURIComponent(id)

/** OpenStreetMap suggestions on the create-order map: on/off and the observation type per object kind. */
export type AreaSuggestionSettings = {
  enabled: boolean
  /** OSM category -> observation type code (null = let the customer choose). */
  mapping: Record<string, string | null>
}

export const itemPricingApi = {
  getAreaSuggestionSettings(signal?: AbortSignal) {
    return apiRequest<AreaSuggestionSettings>(`${BASE}/area-suggestions/settings`, { signal })
  },
  updateAreaSuggestionSettings(body: AreaSuggestionSettings) {
    return apiRequest<AreaSuggestionSettings>(`${BASE}/area-suggestions/settings`, { method: 'PUT', body })
  },
  getConfig(signal?: AbortSignal) {
    return apiRequest<ItemPricingConfigOverview>(`${BASE}/config`, { signal })
  },
  createConfigVersion(body: ItemPricingConfigRequest) {
    return post<ItemPricingConfigView>('/config', body)
  },
  getLineCodes(signal?: AbortSignal) {
    return apiRequest<LineCodeInfo[]>(`${BASE}/line-codes`, { signal })
  },

  listObservationTypes(signal?: AbortSignal) {
    return apiRequest<ObservationTypeView[]>(`${BASE}/observation-types`, {
      signal,
    })
  },
  createObservationType(body: ObservationTypeCreateRequest) {
    return post<ObservationTypeView>('/observation-types', body)
  },
  updateObservationType(id: string, body: ObservationTypeInput) {
    return apiRequest<ObservationTypeView>(
      `${BASE}/observation-types/${segment(id)}`,
      { method: 'PUT', body },
    )
  },
  setObservationTypeActive(id: string, active: boolean) {
    return post<ObservationTypeView>(
      `/observation-types/${segment(id)}/${active ? 'activate' : 'deactivate'}`,
    )
  },

  listDifficultyLevels(signal?: AbortSignal) {
    return apiRequest<DifficultyLevelView[]>(`${BASE}/difficulty-levels`, {
      signal,
    })
  },
  createDifficultyLevel(body: DifficultyLevelCreateRequest) {
    return post<DifficultyLevelView>('/difficulty-levels', body)
  },
  updateDifficultyLevel(id: string, body: DifficultyLevelInput) {
    return apiRequest<DifficultyLevelView>(
      `${BASE}/difficulty-levels/${segment(id)}`,
      { method: 'PUT', body },
    )
  },
  setDifficultyLevelActive(id: string, active: boolean) {
    return post<DifficultyLevelView>(
      `/difficulty-levels/${segment(id)}/${active ? 'activate' : 'deactivate'}`,
    )
  },
}
