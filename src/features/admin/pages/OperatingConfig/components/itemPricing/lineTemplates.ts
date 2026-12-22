import type {
  LineTemplate,
  LineTemplates,
} from '../../../../api/itemPricingApi'

/** Line codes the backend requires a template for, in its order. */
export const LINE_CODES = [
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
] as const

export type LineCode = (typeof LINE_CODES)[number]

export const TEMPLATE_FIELDS = [
  'labelVi',
  'labelEn',
  'unitVi',
  'unitEn',
  'specTemplateVi',
  'specTemplateEn',
] as const

export type TemplateField = (typeof TEMPLATE_FIELDS)[number]

export type TemplatesForm = Record<LineCode, LineTemplate>

function mapCodes(build: (code: LineCode) => LineTemplate): TemplatesForm {
  return Object.fromEntries(
    LINE_CODES.map((code) => [code, build(code)]),
  ) as TemplatesForm
}

function mapFields(read: (field: TemplateField) => string): LineTemplate {
  return Object.fromEntries(
    TEMPLATE_FIELDS.map((field) => [field, read(field)]),
  ) as LineTemplate
}

/** Missing codes (old versions) become blank fields the admin has to fill. */
export function templatesToForm(
  templates: LineTemplates | undefined,
): TemplatesForm {
  return mapCodes((code) =>
    mapFields((field) => templates?.[code]?.[field] ?? ''),
  )
}

/** The backend trims every text, so the request does the same. */
export function templatesToRequest(form: TemplatesForm): LineTemplates {
  return mapCodes((code) => mapFields((field) => form[code][field].trim()))
}

export type TemplateChange = {
  code: LineCode
  field: TemplateField
  before: string
  after: string
}

export function diffTemplates(
  current: LineTemplates | undefined,
  form: TemplatesForm,
): TemplateChange[] {
  return LINE_CODES.flatMap((code) =>
    TEMPLATE_FIELDS.flatMap((field) => {
      const before = current?.[code]?.[field] ?? ''
      const after = form[code][field].trim()
      return before.trim() === after ? [] : [{ code, field, before, after }]
    }),
  )
}
