import { describe, expect, it } from 'vitest'

import {
  diffParams,
  emptyLevelForm,
  emptyTypeForm,
  formToConfigRequest,
  formToLevelCreate,
  formToTypeCreate,
  formToTypeInput,
  MAX_MONEY_VND,
  MAX_NOTE_LENGTH,
  paramsToForm,
  validateConfigForm,
  validateLevelForm,
  validateTypeForm,
} from './itemPricingForm'
import { PARAMS } from './testFixtures'

const validForm = () => paramsToForm(PARAMS, 'Adjust prices')

describe('validateConfigForm', () => {
  it('accepts a complete valid form', () => {
    expect(validateConfigForm(validForm())).toEqual({})
  })

  it('requires every field and the change note', () => {
    const errors = validateConfigForm({
      ...validForm(),
      deployFee: '',
      changeNote: '  ',
    })
    expect(errors.deployFee).toBe('required')
    expect(errors.changeNote).toBe('required')
  })

  it('rejects negative, fractional and oversized money', () => {
    expect(validateConfigForm({ ...validForm(), deployFee: '-1' }).deployFee).toBe('negative')
    expect(validateConfigForm({ ...validForm(), photoPrice: '1.5' }).photoPrice).toBe('notInteger')
    expect(
      validateConfigForm({ ...validForm(), clipPrice: String(MAX_MONEY_VND + 1) }).clipPrice,
    ).toBe('tooLarge')
  })

  it('allows a fractional free area but requires a positive step', () => {
    const form = validForm()
    expect(validateConfigForm({ ...form, areaFreeHa: '0.35' }).areaFreeHa).toBeUndefined()
    expect(validateConfigForm({ ...form, areaFreeHa: '-0.1' }).areaFreeHa).toBe('negative')
    expect(validateConfigForm({ ...form, areaStepHa: '0' }).areaStepHa).toBe('notPositive')
  })

  it('requires max height above free height', () => {
    const form = validForm()
    expect(
      validateConfigForm({ ...form, heightFreeM: '50', heightMaxM: '50' }).heightMaxM,
    ).toBe('maxBelowFree')
    expect(validateConfigForm({ ...form, heightMaxM: '0' }).heightMaxM).toBe('notPositive')
  })

  it('requires integer minimum photos of at least one and positive block seconds', () => {
    const form = validForm()
    expect(validateConfigForm({ ...form, photoMin: '0' }).photoMin).toBe('minOne')
    expect(validateConfigForm({ ...form, photoMin: '2.5' }).photoMin).toBe('notInteger')
    expect(validateConfigForm({ ...form, clipBlockSeconds: '0' }).clipBlockSeconds).toBe(
      'notPositive',
    )
  })

  it('limits the change note length', () => {
    const errors = validateConfigForm({
      ...validForm(),
      changeNote: 'x'.repeat(MAX_NOTE_LENGTH + 1),
    })
    expect(errors.changeNote).toBe('tooLong')
  })
})

describe('formToConfigRequest', () => {
  it('maps text fields to numbers and trims the note', () => {
    const request = formToConfigRequest({ ...validForm(), changeNote: '  Adjust  ' })
    expect(request).toEqual({ ...PARAMS, changeNote: 'Adjust' })
  })

  it('accepts a decimal comma', () => {
    const request = formToConfigRequest({ ...validForm(), areaFreeHa: '0,75' })
    expect(request?.areaFreeHa).toBe(0.75)
  })

  it('returns null while invalid', () => {
    expect(formToConfigRequest({ ...validForm(), changeNote: '' })).toBeNull()
  })
})

describe('diffParams', () => {
  it('lists only changed keys', () => {
    const changes = diffParams(PARAMS, { ...PARAMS, photoPrice: 9, clipPrice: 8 })
    expect(changes).toEqual([
      { key: 'photoPrice', before: PARAMS.photoPrice, after: 9 },
      { key: 'clipPrice', before: PARAMS.clipPrice, after: 8 },
    ])
  })

  it('lists every key when there is no current version', () => {
    expect(diffParams(null, PARAMS)).toHaveLength(12)
  })
})

describe('observation type form', () => {
  const filled = {
    ...emptyTypeForm,
    code: ' roof_1 ',
    nameVi: ' Mái ',
    nameEn: ' Roof ',
    basePrice: '15',
    sortOrder: '',
  }

  it('validates create and edit modes', () => {
    expect(validateTypeForm(filled, 'create')).toEqual({})
    expect(validateTypeForm({ ...filled, code: 'bad code' }, 'create').code).toBe('code')
    expect(validateTypeForm({ ...filled, code: 'bad code' }, 'edit').code).toBeUndefined()
    expect(validateTypeForm({ ...filled, basePrice: '-3' }, 'edit').basePrice).toBe('negative')
    expect(validateTypeForm({ ...filled, nameVi: '' }, 'edit').nameVi).toBe('required')
    expect(validateTypeForm({ ...filled, sortOrder: '1.5' }, 'edit').sortOrder).toBe('notInteger')
  })

  it('maps to API payloads with normalized code and nulls for blanks', () => {
    expect(formToTypeCreate(filled)).toEqual({
      code: 'ROOF_1',
      nameVi: 'Mái',
      nameEn: 'Roof',
      description: null,
      basePrice: 15,
      supplementaryBasePrice: null,
      sortOrder: null,
    })
    expect(formToTypeInput({ ...filled, description: ' d ', sortOrder: '4' })).toEqual({
      nameVi: 'Mái',
      nameEn: 'Roof',
      description: 'd',
      basePrice: 15,
      supplementaryBasePrice: null,
      sortOrder: 4,
    })
  })
})

describe('difficulty level form', () => {
  const filled = {
    ...emptyLevelForm,
    code: 'hard',
    nameVi: 'Khó',
    nameEn: 'Hard',
    coefficient: '1.5',
  }

  it('requires a coefficient of at least one', () => {
    expect(validateLevelForm(filled, 'create')).toEqual({})
    expect(validateLevelForm({ ...filled, coefficient: '0.9' }, 'edit').coefficient).toBe(
      'coefficient',
    )
    expect(validateLevelForm({ ...filled, coefficient: '' }, 'edit').coefficient).toBe('required')
  })

  it('maps to the create payload', () => {
    expect(formToLevelCreate(filled)).toEqual({
      code: 'HARD',
      nameVi: 'Khó',
      nameEn: 'Hard',
      coefficient: 1.5,
      sortOrder: null,
    })
  })
})
