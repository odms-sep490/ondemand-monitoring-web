import { Input, InputNumber } from 'antd'
import { exampleFor, fieldHint } from './objectExamples'
import type { Answer, Field, Item, Selection, Tr, Value } from './draft'

const HEIGHT_CODES = ['HEIGHT', 'TREE_HEIGHT'] as const
const DEFAULT_MAX_HEIGHT_M: Record<(typeof HEIGHT_CODES)[number], number> = {
  HEIGHT: 120,
  TREE_HEIGHT: 120,
}

export function findHeightField(catalog: Selection, typeCode: string) {
  const type = catalog.types.find((t) => t.code === typeCode)
  const binding = type?.fields.find((b) =>
    HEIGHT_CODES.includes(b.fieldCode as (typeof HEIGHT_CODES)[number]),
  )
  const field = binding
    ? catalog.fields.find((f) => f.code === binding.fieldCode)
    : undefined
  return field ? { binding, field } : undefined
}

export function heightBounds(field: Field) {
  const code = field.code as (typeof HEIGHT_CODES)[number]
  const cap = DEFAULT_MAX_HEIGHT_M[code] ?? 120
  const min = field.minimum ?? 0
  const max =
    field.maximum != null && field.maximum < cap ? field.maximum : cap
  return { min, max }
}

export type HeightValidation = {
  missing: boolean
  invalidMessage: string | null
  rangeInvalid: boolean
}

export function validateHeightAnswer(
  field: Field | undefined,
  answer: Answer | undefined,
  tr: Tr,
): HeightValidation {
  if (!field) {
    return { missing: false, invalidMessage: null, rangeInvalid: false }
  }
  const value = answer?.value
  if (answer?.unknown || value == null || value === '') {
    return {
      missing: true,
      invalidMessage: tr(
        'Vui lòng nhập chiều cao ước tính để phục vụ xin phép bay.',
        'Please enter an estimated height for flight permit review.',
      ),
      rangeInvalid: false,
    }
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return {
      missing: false,
      invalidMessage: tr(
        'Chiều cao ước tính không hợp lệ.',
        'Estimated height is invalid.',
      ),
      rangeInvalid: true,
    }
  }
  const { min, max } = heightBounds(field)
  if (value < min) {
    return {
      missing: false,
      invalidMessage: tr(
        `Chiều cao ước tính phải từ ${min} m trở lên.`,
        `Estimated height must be at least ${min} m.`,
      ),
      rangeInvalid: true,
    }
  }
  if (value > max) {
    return {
      missing: false,
      invalidMessage: tr(
        `Chiều cao ước tính quá lớn (tối đa ${max} m).`,
        `Estimated height is too high (maximum ${max} m).`,
      ),
      rangeInvalid: true,
    }
  }
  return { missing: false, invalidMessage: null, rangeInvalid: false }
}

export function objectValidationState(
  item: Item,
  catalog: Selection,
  tr: Tr,
) {
  const missingName = !item.name.trim()
  const missingDescription = !item.description.trim()
  const height = findHeightField(catalog, item.typeCode)
  const heightCheck = validateHeightAnswer(
    height?.field,
    height ? item.answers[height.field.code] : undefined,
    tr,
  )
  const type = catalog.types.find((t) => t.code === item.typeCode)
  const missingOtherRequired =
    type?.fields.some(
      (b) =>
        b.required &&
        !HEIGHT_CODES.includes(b.fieldCode as (typeof HEIGHT_CODES)[number]) &&
        !item.answers[b.fieldCode],
    ) ?? false
  const hasAnyError =
    missingName ||
    missingDescription ||
    heightCheck.invalidMessage != null ||
    missingOtherRequired
  const missingFields: string[] = []
  if (missingName) missingFields.push(tr('Tên', 'Name'))
  if (missingDescription) missingFields.push(tr('Mô tả', 'Description'))
  if (heightCheck.missing) missingFields.push(tr('Chiều cao', 'Height'))
  if (missingOtherRequired) {
    missingFields.push(tr('Thông tin bắt buộc', 'Required fields'))
  }
  const statusParts: string[] = []
  if (missingFields.length) {
    statusParts.push(tr('Thiếu: ', 'Missing: ') + missingFields.join(', '))
  }
  if (heightCheck.rangeInvalid && heightCheck.invalidMessage) {
    statusParts.push(heightCheck.invalidMessage)
  }
  return {
    missingName,
    missingDescription,
    heightField: height?.field,
    heightCheck,
    missingOtherRequired,
    immediateHeightError: heightCheck.rangeInvalid
      ? heightCheck.invalidMessage
      : null,
    statusLabel: statusParts.join(' · ') || null,
    hasAnyError,
  }
}

/**
 * Simplified object metadata form: Object Name *, Description *, and Estimated Height (m) *.
 * Name, Description, and numeric Estimated Height are mandatory for every object.
 */
export function DynamicFields({
  catalog,
  item,
  patch,
  tr,
  showErrors = false,
}: {
  catalog: Selection
  item: Item
  patch: (changes: Partial<Item>) => void
  tr: Tr
  showErrors?: boolean
}) {
  const whole = item.typeCode === 'WHOLE_AREA'
  const height = findHeightField(catalog, item.typeCode)
  const heightField = height?.field

  function changeHeight(value: Value | null) {
    if (!heightField) return
    const answers = { ...item.answers }
    if (value == null || (typeof value === 'string' && !value.trim())) {
      delete answers[heightField.code]
    } else {
      answers[heightField.code] = { unknown: false, value }
    }
    patch({ answers })
  }

  const heightAnswer = heightField ? item.answers[heightField.code] : undefined
  const heightLabel = tr('Chiều cao ước tính (m)', 'Estimated height (m)')
  const bounds = heightField ? heightBounds(heightField) : undefined
  const baseHint = heightField
    ? tr(heightField.hintVi, heightField.hintEn) ||
      fieldHint(heightField.code, tr)
    : tr('Từ mặt đất đến điểm cao nhất.', 'From ground to highest point.')
  const heightHint = bounds
    ? tr(
        `${baseHint.replace(/\.$/, '')} (từ ${bounds.min} đến ${bounds.max} m, phục vụ xin phép bay).`,
        `${baseHint.replace(/\.$/, '')} (${bounds.min}–${bounds.max} m, required for flight permit).`,
      )
    : baseHint
  const nameLabel = whole
    ? tr('Tên khu vực', 'Area name')
    : tr('Tên đối tượng', 'Object name')
  const { missingName, missingDescription, heightCheck } =
    objectValidationState(item, catalog, tr)
  const nameMissing = showErrors && missingName
  const descMissing = showErrors && missingDescription
  const showHeightError = Boolean(
    heightField &&
      heightCheck.invalidMessage &&
      (heightCheck.rangeInvalid || showErrors),
  )

  return (
    <>
      <label>
        <span className="od-field-label">
          {nameLabel}
          <span className="od-required-star" aria-hidden="true">
            {' '}
            *
          </span>
        </span>
        <Input
          required
          maxLength={150}
          status={nameMissing ? 'error' : undefined}
          value={item.name}
          onChange={(e) => patch({ name: e.target.value })}
        />
        {nameMissing ? (
          <small className="od-field-error">
            {whole
              ? tr('Vui lòng nhập tên khu vực.', 'Please enter the area name.')
              : tr(
                  'Vui lòng nhập tên đối tượng.',
                  'Please enter the object name.',
                )}
          </small>
        ) : null}
      </label>
      <label>
        <span className="od-field-label">
          {tr('Mô tả', 'Description')}
          <span className="od-required-star" aria-hidden="true">
            {' '}
            *
          </span>
        </span>
        <Input.TextArea
          placeholder={
            whole
              ? tr(
                  'Ví dụ: Ưu tiên khu nhà chính và sân phía trước',
                  'Example: Focus on the main building and front yard',
                )
              : item.typeCode === 'OTHER'
                ? tr(
                    'Bạn muốn giám sát gì và ở đâu?',
                    'What would you like monitored and where?',
                  )
                : exampleFor(item.typeCode, tr).description
          }
          required
          maxLength={1000}
          status={descMissing ? 'error' : undefined}
          autoSize={{ minRows: 2, maxRows: 5 }}
          value={item.description}
          onChange={(e) => patch({ description: e.target.value })}
        />
        {descMissing ? (
          <small className="od-field-error">
            {whole
              ? tr(
                  'Vui lòng nhập mô tả khu vực cần thực hiện.',
                  'Please describe the monitoring area.',
                )
              : tr(
                  'Vui lòng nhập mô tả đối tượng cần thực hiện.',
                  'Please describe the monitoring object.',
                )}
          </small>
        ) : null}
      </label>
      {heightField ? (
        <div className="od-field od-height-field">
          <span className="od-field-label">
            {heightLabel}
            <span className="od-required-star" aria-hidden="true">
              {' '}
              *
            </span>
          </span>
          <InputNumber
            aria-label={heightLabel}
            style={{ width: '100%' }}
            changeOnBlur={false}
            status={showHeightError ? 'error' : undefined}
            value={
              !heightAnswer?.unknown && typeof heightAnswer?.value === 'number'
                ? heightAnswer.value
                : null
            }
            placeholder={tr('Ví dụ: 12', 'Example: 12')}
            onChange={(value) => changeHeight(value)}
          />
          {showHeightError ? (
            <small className="od-field-error">
              {heightCheck.invalidMessage}
            </small>
          ) : heightHint ? (
            <small>{heightHint}</small>
          ) : null}
        </div>
      ) : null}
    </>
  )
}
