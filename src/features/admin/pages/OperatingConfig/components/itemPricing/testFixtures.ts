import type {
  DifficultyLevelView,
  ItemPricingConfigView,
  ItemPricingParams,
  LineTemplates,
  ObservationTypeView,
} from '../../../../api/itemPricingApi'
import { LINE_CODES } from './lineTemplates'

/** Small synthetic numbers used only by tests; they are not real prices. */
export const PARAMS: ItemPricingParams = {
  deployFee: 100,
  areaFreeHa: 0.5,
  areaStepHa: 0.25,
  areaStepPrice: 20,
  heightFreeM: 30,
  heightPricePerM: 3,
  heightMaxM: 120,
  photoPrice: 2,
  photoMin: 5,
  clipPrice: 7,
  clipBlockSeconds: 30,
  clipBlockPrice: 11,
}

export const LINE_TEMPLATES: LineTemplates = Object.fromEntries(
  LINE_CODES.map((code) => [
    code,
    {
      labelVi: `Nhãn ${code}`,
      labelEn: `Label ${code}`,
      unitVi: 'đv',
      unitEn: 'unit',
      specTemplateVi: 'Số lượng {quantity}',
      specTemplateEn: 'Quantity {quantity}',
    },
  ]),
)

export const CONFIG_V1: ItemPricingConfigView = {
  ...PARAMS,
  id: 'cfg-1',
  configVersion: 1,
  active: true,
  currency: 'VND',
  effectiveFrom: '2026-01-01T00:00:00Z',
  effectiveTo: null,
  changeNote: 'Initial',
  changedBy: 'admin@example.com',
  lineTemplates: LINE_TEMPLATES,
}

export const TYPE_ROOF: ObservationTypeView = {
  id: 'type-1',
  code: 'ROOF',
  nameVi: 'Mái nhà',
  nameEn: 'Roof',
  description: null,
  basePrice: 200,
  active: true,
  sortOrder: 1,
}

export const LEVEL_BASIC: DifficultyLevelView = {
  id: 'lvl-1',
  code: 'BASIC',
  nameVi: 'Cơ bản',
  nameEn: 'Basic',
  coefficient: 1,
  active: true,
  sortOrder: 1,
}

export const LEVEL_HARD: DifficultyLevelView = {
  id: 'lvl-2',
  code: 'HARD',
  nameVi: 'Khó',
  nameEn: 'Hard',
  coefficient: 1.5,
  active: true,
  sortOrder: 2,
}
