import type {
  DifficultyLevelView,
  ItemPricingConfigView,
  ItemPricingParams,
  LineCodeInfo,
  LineTemplates,
  ObservationTypeView,
} from '../../../../api/itemPricingApi'

const LINE_CODES = [
  'DEPLOY',
  'AREA_SURCHARGE',
  'ITEM_BASE',
  'HEIGHT_SURCHARGE',
  'DIFFICULTY_SURCHARGE',
  'PHOTOS',
  'PHOTOS_EXTRA',
  'CLIPS',
  'CLIPS_EXTRA',
  'CLIP_DURATION',
  'CLIP_DURATION_EXTRA',
  'AREA_EXPANSION',
  'DEPLOY_EXTRA',
] as const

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

export const LINE_CODE_INFOS: LineCodeInfo[] = LINE_CODES.map((code) => ({
  code,
  lineCode: code.replace('_EXTRA', ''),
  description: `Mô tả ${code}`,
  placeholders: [
    ...(code.startsWith('CLIP') ? ['clipDescriptions', 'totalSeconds'] : []),
    ...(code === 'ITEM_BASE' ? ['typeName'] : []),
    'quantity',
    'unitPrice',
    'amount',
  ].map((name) => ({ name, description: `Biến ${name}` })),
}))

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
