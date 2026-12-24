import { describe, expect, it } from 'vitest'

import {
  LINE_CODES,
  TEMPLATE_FIELDS,
  renderTemplate,
  templatesToForm,
  validateTemplates,
  validateTemplateText,
} from './lineTemplates'
import { sampleLine } from './lineTemplateSample'
import { LEVEL_HARD, PARAMS, TYPE_ROOF } from './testFixtures'

const input = {
  params: PARAMS,
  type: TYPE_ROOF,
  level: LEVEL_HARD,
  clipDescriptions: ['a', 'b'],
}

describe('line templates', () => {
  it('mirrors the backend placeholder, brace and length rules', () => {
    const check = (text: string) => validateTemplateText(text, 10, ['amount'])
    expect(check('{amount}')).toBeUndefined()
    expect(check('  ')).toEqual({ kind: 'required' })
    expect(check('12345678901')).toEqual({ kind: 'tooLong', max: 10 })
    expect(check('{x}{}')).toEqual({
      kind: 'unknownPlaceholder',
      names: ['{x}', '{}'],
    })
    expect(check('a}')).toEqual({ kind: 'braces' })
    expect(check('{ amount}')).toEqual({ kind: 'braces' })
  })

  it('requires every field of every code', () => {
    const errors = validateTemplates(templatesToForm({}), {})
    expect(Object.keys(errors)).toHaveLength(LINE_CODES.length * TEMPLATE_FIELDS.length)
  })

  it('renders the example line of each kind from the current numbers', () => {
    const difficulty = sampleLine('DIFFICULTY_SURCHARGE', input)
    // (200 base + 45 height) * 0.5, rounded up
    expect(difficulty.amount).toBe(123)
    expect(
      renderTemplate('{typeName} {difficultyName} {amount}', difficulty.en),
    ).toBe('Roof Hard 123 đ')
    const extra = sampleLine('CLIP_DURATION_EXTRA', input)
    expect(
      renderTemplate('{previousTotalSeconds}>{totalSeconds}:{blocks}', extra.vi),
    ).toBe('60>120:2')
    expect(renderTemplate('{areaHa}', sampleLine('AREA_SURCHARGE', input).vi)).toBe(
      '0.8',
    )
  })
})
