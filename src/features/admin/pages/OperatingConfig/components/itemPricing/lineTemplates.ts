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
  'DEPLOY_EXTRA',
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

export const TEMPLATE_MAX: Record<TemplateField, number> = {
  labelVi: 200,
  labelEn: 200,
  unitVi: 50,
  unitEn: 50,
  specTemplateVi: 1000,
  specTemplateEn: 1000,
}

export type TemplateError =
  | { kind: 'required' }
  | { kind: 'tooLong'; max: number }
  | { kind: 'unknownPlaceholder'; names: string[] }
  | { kind: 'braces' }

/** Keyed like the backend's field errors, without the `lineTemplates.` prefix. */
export type TemplateErrors = Partial<
  Record<`${LineCode}.${TemplateField}`, TemplateError>
>

const PLACEHOLDER = /\{([A-Za-z0-9_]*)\}/g

/**
 * Mirrors the backend rules. `allowed` is undefined while the placeholder list
 * is not loaded; unknown names are then left to the server.
 */
export function validateTemplateText(
  value: string,
  max: number,
  allowed: readonly string[] | undefined,
): TemplateError | undefined {
  const text = value.trim()
  if (text === '') return { kind: 'required' }
  if (text.length > max) return { kind: 'tooLong', max }
  const unknown = allowed
    ? [...text.matchAll(PLACEHOLDER)]
        .filter((match) => !allowed.includes(match[1]))
        .map((match) => match[0])
    : []
  if (unknown.length > 0)
    return { kind: 'unknownPlaceholder', names: [...new Set(unknown)] }
  if (/[{}]/.test(text.replace(PLACEHOLDER, ''))) return { kind: 'braces' }
  return undefined
}

export function validateTemplates(
  form: TemplatesForm,
  placeholders: Partial<Record<string, readonly string[]>>,
): TemplateErrors {
  const errors: TemplateErrors = {}
  for (const code of LINE_CODES)
    for (const field of TEMPLATE_FIELDS) {
      const error = validateTemplateText(
        form[code][field],
        TEMPLATE_MAX[field],
        placeholders[code],
      )
      if (error) errors[`${code}.${field}`] = error
    }
  return errors
}

export function renderTemplate(
  template: string,
  values: Record<string, string>,
): string {
  return template.replace(
    PLACEHOLDER,
    (match, name: string) => values[name] ?? match,
  )
}

/**
 * How many line codes a version changed compared with the one before it, or
 * null when the version has no templates at all.
 */
export function changedCodeCount(
  version: LineTemplates | undefined,
  previous: LineTemplates | undefined,
): number | null {
  if (!version || Object.keys(version).length === 0) return null
  return new Set(
    diffTemplates(previous, templatesToForm(version)).map((c) => c.code),
  ).size
}
