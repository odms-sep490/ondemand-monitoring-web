import type {
  DifficultyLevelCreateRequest,
  DifficultyLevelInput,
  DifficultyLevelView,
  ItemPricingConfigRequest,
  ItemPricingParams,
  ObservationTypeCreateRequest,
  ObservationTypeInput,
  ObservationTypeView,
} from '../../../../api/itemPricingApi'

/** Sanity ceiling mirrored from the backend (money column limit); not a price. */
export const MAX_MONEY_VND = 1_000_000_000_000
export const MAX_NOTE_LENGTH = 500
export const MAX_NAME_LENGTH = 200
export const MAX_DESCRIPTION_LENGTH = 1000
export const MAX_TYPE_CODE_LENGTH = 60
export const MAX_LEVEL_CODE_LENGTH = 30

export type ParamKey = keyof ItemPricingParams

/** Field order, grouped as shown in the form. */
export const PARAM_GROUPS: ReadonlyArray<{
  group: 'order' | 'item'
  keys: ParamKey[]
}> = [
  {
    group: 'order',
    keys: ['deployFee', 'areaFreeHa', 'areaStepHa', 'areaStepPrice'],
  },
  {
    group: 'item',
    keys: [
      'heightFreeM',
      'heightPricePerM',
      'heightMaxM',
      'photoPrice',
      'photoMin',
      'clipPrice',
      'clipBlockSeconds',
      'clipBlockPrice',
    ],
  },
]

export const PARAM_KEYS: ParamKey[] = PARAM_GROUPS.flatMap((g) => g.keys)

export type ParamKind = 'money' | 'decimal' | 'integer'
export const PARAM_KIND: Record<ParamKey, ParamKind> = {
  deployFee: 'money',
  areaFreeHa: 'decimal',
  areaStepHa: 'decimal',
  areaStepPrice: 'money',
  heightFreeM: 'decimal',
  heightPricePerM: 'money',
  heightMaxM: 'decimal',
  photoPrice: 'money',
  photoMin: 'integer',
  clipPrice: 'money',
  clipBlockSeconds: 'integer',
  clipBlockPrice: 'money',
}

export type ConfigFormState = Record<ParamKey, string> & { changeNote: string }

export type FieldErrorCode =
  | 'required'
  | 'number'
  | 'negative'
  | 'notPositive'
  | 'notInteger'
  | 'tooLarge'
  | 'minOne'
  | 'maxBelowFree'
  | 'tooLong'
  | 'code'
  | 'coefficient'

export type FieldErrors<K extends string> = Partial<Record<K, FieldErrorCode>>

export function paramsToForm(
  params: ItemPricingParams,
  changeNote = '',
): ConfigFormState {
  const form = { changeNote } as ConfigFormState
  for (const key of PARAM_KEYS) form[key] = String(params[key])
  return form
}

export function emptyConfigForm(): ConfigFormState {
  const form = { changeNote: '' } as ConfigFormState
  for (const key of PARAM_KEYS) form[key] = ''
  return form
}

/** Parses a numeric text field; empty or non-finite input yields null. */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim().replace(',', '.')
  if (trimmed === '') return null
  const value = Number(trimmed)
  return Number.isFinite(value) ? value : null
}

function checkMoney(value: number): FieldErrorCode | undefined {
  if (value < 0) return 'negative'
  if (value > MAX_MONEY_VND) return 'tooLarge'
  if (!Number.isInteger(value)) return 'notInteger'
  return undefined
}

export function validateConfigForm(
  form: ConfigFormState,
): FieldErrors<ParamKey | 'changeNote'> {
  const errors: FieldErrors<ParamKey | 'changeNote'> = {}
  const values = {} as Record<ParamKey, number | null>
  for (const key of PARAM_KEYS) {
    const raw = form[key]
    const value = parseNumber(raw)
    values[key] = value
    if (raw.trim() === '') {
      errors[key] = 'required'
    } else if (value === null) {
      errors[key] = 'number'
    } else {
      const kind = PARAM_KIND[key]
      if (kind === 'money') errors[key] = checkMoney(value)
      else if (value < 0) errors[key] = 'negative'
      else if (kind === 'integer' && !Number.isInteger(value))
        errors[key] = 'notInteger'
    }
  }
  const positive: ParamKey[] = ['areaStepHa', 'heightMaxM', 'clipBlockSeconds']
  for (const key of positive) {
    const value = values[key]
    if (!errors[key] && value !== null && value <= 0) errors[key] = 'notPositive'
  }
  const photoMin = values.photoMin
  if (!errors.photoMin && photoMin !== null && photoMin < 1)
    errors.photoMin = 'minOne'
  const free = values.heightFreeM
  const max = values.heightMaxM
  if (
    !errors.heightMaxM &&
    !errors.heightFreeM &&
    free !== null &&
    max !== null &&
    max <= free
  )
    errors.heightMaxM = 'maxBelowFree'

  const note = form.changeNote.trim()
  if (note === '') errors.changeNote = 'required'
  else if (note.length > MAX_NOTE_LENGTH) errors.changeNote = 'tooLong'
  return errors
}

export function hasErrors(errors: object): boolean {
  return Object.values(errors).some(Boolean)
}

/** Maps a validated form to the POST /config body. Returns null when invalid. */
export function formToConfigRequest(
  form: ConfigFormState,
): Omit<ItemPricingConfigRequest, 'lineTemplates'> | null {
  if (hasErrors(validateConfigForm(form))) return null
  const params = {} as ItemPricingParams
  for (const key of PARAM_KEYS) params[key] = Number(parseNumber(form[key]))
  return { ...params, changeNote: form.changeNote.trim() }
}

export type ParamChange = { key: ParamKey; before: number; after: number }

/** Parameters whose value differs between the current version and the form. */
export function diffParams(
  current: ItemPricingParams | null,
  next: ItemPricingParams,
): ParamChange[] {
  return PARAM_KEYS.flatMap((key) =>
    current === null || current[key] !== next[key]
      ? [{ key, before: current?.[key] ?? Number.NaN, after: next[key] }]
      : [],
  )
}

// ---- observation types ----

export type TypeFormState = {
  code: string
  nameVi: string
  nameEn: string
  description: string
  basePrice: string
  /** Empty = same as the base price. */
  supplementaryBasePrice: string
  sortOrder: string
}

export type TypeField = keyof TypeFormState

export const emptyTypeForm: TypeFormState = {
  code: '',
  nameVi: '',
  nameEn: '',
  description: '',
  basePrice: '',
  supplementaryBasePrice: '',
  sortOrder: '',
}

export function typeToForm(type: ObservationTypeView): TypeFormState {
  return {
    code: type.code,
    nameVi: type.nameVi,
    nameEn: type.nameEn,
    description: type.description ?? '',
    basePrice: String(type.basePrice),
    supplementaryBasePrice: type.supplementaryBasePrice == null ? '' : String(type.supplementaryBasePrice),
    sortOrder: String(type.sortOrder),
  }
}

export const CODE_PATTERN = /^[A-Z0-9_]+$/

export function normalizeCode(code: string): string {
  return code.trim().toUpperCase()
}

function validateName(
  form: { nameVi: string; nameEn: string },
  errors: FieldErrors<string>,
) {
  for (const key of ['nameVi', 'nameEn'] as const) {
    const value = form[key].trim()
    if (value === '') errors[key] = 'required'
    else if (value.length > MAX_NAME_LENGTH) errors[key] = 'tooLong'
  }
}

function validateSortOrder(text: string, errors: FieldErrors<string>) {
  if (text.trim() === '') return
  const value = parseNumber(text)
  if (value === null) errors.sortOrder = 'number'
  else if (!Number.isInteger(value)) errors.sortOrder = 'notInteger'
}

function validateCode(
  raw: string,
  maxLength: number,
  errors: FieldErrors<string>,
) {
  const code = normalizeCode(raw)
  if (code === '') errors.code = 'required'
  else if (code.length > maxLength || !CODE_PATTERN.test(code))
    errors.code = 'code'
}

export function validateTypeForm(
  form: TypeFormState,
  mode: 'create' | 'edit',
): FieldErrors<TypeField> {
  const errors: FieldErrors<TypeField> = {}
  if (mode === 'create') validateCode(form.code, MAX_TYPE_CODE_LENGTH, errors)
  validateName(form, errors)
  if (form.description.trim().length > MAX_DESCRIPTION_LENGTH)
    errors.description = 'tooLong'
  if (form.basePrice.trim() === '') errors.basePrice = 'required'
  else {
    const price = parseNumber(form.basePrice)
    errors.basePrice = price === null ? 'number' : checkMoney(price)
  }
  if (form.supplementaryBasePrice.trim() !== '') {
    const price = parseNumber(form.supplementaryBasePrice)
    errors.supplementaryBasePrice = price === null ? 'number' : checkMoney(price)
  }
  validateSortOrder(form.sortOrder, errors)
  return errors
}

export function formToTypeInput(form: TypeFormState): ObservationTypeInput {
  const description = form.description.trim()
  return {
    nameVi: form.nameVi.trim(),
    nameEn: form.nameEn.trim(),
    description: description === '' ? null : description,
    basePrice: Number(parseNumber(form.basePrice)),
    supplementaryBasePrice: parseNumber(form.supplementaryBasePrice),
    sortOrder: parseNumber(form.sortOrder),
  }
}

export function formToTypeCreate(
  form: TypeFormState,
): ObservationTypeCreateRequest {
  return { code: normalizeCode(form.code), ...formToTypeInput(form) }
}

// ---- difficulty levels ----

export type LevelFormState = {
  code: string
  nameVi: string
  nameEn: string
  coefficient: string
  sortOrder: string
}

export type LevelField = keyof LevelFormState

export const emptyLevelForm: LevelFormState = {
  code: '',
  nameVi: '',
  nameEn: '',
  coefficient: '',
  sortOrder: '',
}

export function levelToForm(level: DifficultyLevelView): LevelFormState {
  return {
    code: level.code,
    nameVi: level.nameVi,
    nameEn: level.nameEn,
    coefficient: String(level.coefficient),
    sortOrder: String(level.sortOrder),
  }
}

export function validateLevelForm(
  form: LevelFormState,
  mode: 'create' | 'edit',
): FieldErrors<LevelField> {
  const errors: FieldErrors<LevelField> = {}
  if (mode === 'create') validateCode(form.code, MAX_LEVEL_CODE_LENGTH, errors)
  validateName(form, errors)
  if (form.coefficient.trim() === '') errors.coefficient = 'required'
  else {
    const value = parseNumber(form.coefficient)
    if (value === null) errors.coefficient = 'number'
    else if (value < 1) errors.coefficient = 'coefficient'
  }
  validateSortOrder(form.sortOrder, errors)
  return errors
}

export function formToLevelInput(form: LevelFormState): DifficultyLevelInput {
  return {
    nameVi: form.nameVi.trim(),
    nameEn: form.nameEn.trim(),
    coefficient: Number(parseNumber(form.coefficient)),
    sortOrder: parseNumber(form.sortOrder),
  }
}

export function formToLevelCreate(
  form: LevelFormState,
): DifficultyLevelCreateRequest {
  return { code: normalizeCode(form.code), ...formToLevelInput(form) }
}
