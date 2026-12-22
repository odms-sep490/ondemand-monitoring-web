import { useLayoutEffect, useRef, useState } from 'react'

import { Button } from '../../../../../../shared/components/ui'
import { useI18n } from '../../../../../../shared/i18n'
import { formatVnd } from '../../../../../../shared/lib/formatVnd'
import type {
  DifficultyLevelView,
  ItemPricingParams,
  LineCodeInfo,
  ObservationTypeView,
} from '../../../../api/itemPricingApi'
import { DEFAULT_DIFFICULTY_CODE } from './constants'
import {
  LINE_CODES,
  renderTemplate,
  TEMPLATE_FIELDS,
  TEMPLATE_MAX,
  type LineCode,
  type TemplateField,
  type TemplatesForm,
} from './lineTemplates'
import { sampleLine, type SampleInput } from './lineTemplateSample'
import { lineTemplateMessages } from './LineTemplatesSection.messages'

type Props = {
  templates: TemplatesForm
  onChange: (code: LineCode, field: TemplateField, value: string) => void
  /** Error text of one input, already localized; undefined when fine. */
  errorOf: (code: LineCode, field: TemplateField) => string | undefined
  lineCodes: LineCodeInfo[] | undefined
  lineCodesFailed: boolean
  reloadLineCodes: () => void
  /** Parsed current form numbers, or null while they have errors. */
  params: ItemPricingParams | null
  types: ObservationTypeView[]
  levels: DifficultyLevelView[]
}

export function LineTemplatesSection({
  templates,
  onChange,
  errorOf,
  lineCodes,
  lineCodesFailed,
  reloadLineCodes,
  params,
  types,
  levels,
}: Props) {
  const { t } = useI18n(lineTemplateMessages)
  const activeLevels = levels.filter((level) => level.active)
  const type = types.find((item) => item.active)
  const basic = activeLevels.find((l) => l.code === DEFAULT_DIFFICULTY_CODE)
  const raised = activeLevels.find((l) => l.coefficient > 1)
  const sample: SampleInput | null = params
    ? {
        params,
        type,
        level: raised ?? basic ?? activeLevels[0],
        clipDescriptions: t.sampleClips,
      }
    : null

  return (
    <section className="adm-ip-templates" aria-labelledby="ip-templates-title">
      <h4 id="ip-templates-title">{t.title}</h4>
      <p className="adm-ip-muted">{t.intro}</p>
      {lineCodesFailed ? (
        <p role="alert" className="adm-ip-actions">
          <span>{t.lineCodesError}</span>
          <Button variant="secondary" size="sm" onClick={reloadLineCodes}>
            {t.retry}
          </Button>
        </p>
      ) : null}
      <div className="adm-ip-template-list">
        {LINE_CODES.map((code) => (
          <TemplateCard
            key={code}
            code={code}
            info={lineCodes?.find((item) => item.code === code)}
            value={templates[code]}
            onChange={onChange}
            errorOf={errorOf}
            sample={sample}
          />
        ))}
      </div>
    </section>
  )
}

type CardProps = Pick<Props, 'onChange' | 'errorOf'> & {
  code: LineCode
  info: LineCodeInfo | undefined
  value: TemplatesForm[LineCode]
  sample: SampleInput | null
}

type Editor = HTMLInputElement | HTMLTextAreaElement

function TemplateCard({
  code,
  info,
  value,
  onChange,
  errorOf,
  sample,
}: CardProps) {
  const { t, locale } = useI18n(lineTemplateMessages)
  const vietnamese = locale === 'vi-VN'
  const editors = useRef<Partial<Record<TemplateField, Editor | null>>>({})
  const [target, setTarget] = useState<TemplateField>(
    vietnamese ? 'specTemplateVi' : 'specTemplateEn',
  )
  const caret = useRef<{ field: TemplateField; at: number } | null>(null)

  useLayoutEffect(() => {
    if (!caret.current) return
    const { field, at } = caret.current
    caret.current = null
    const editor = editors.current[field]
    editor?.focus()
    editor?.setSelectionRange(at, at)
  }, [value])

  function insert(name: string) {
    const editor = editors.current[target]
    const text = value[target]
    const start = editor?.selectionStart ?? text.length
    const end = editor?.selectionEnd ?? start
    const chip = `{${name}}`
    caret.current = { field: target, at: start + chip.length }
    onChange(code, target, text.slice(0, start) + chip + text.slice(end))
  }

  const line = sample ? sampleLine(code, sample) : null

  return (
    <fieldset className="adm-ip-template" data-testid={`ip-template-${code}`}>
      <legend>
        {t.codes[code].title} <span className="odm-mono">{code}</span>
      </legend>
      <p className="adm-ip-muted">
        {vietnamese && info ? info.description : t.codes[code].description}
      </p>
      {info ? (
        <div className="adm-ip-chips" role="group" aria-label={t.chips}>
          {info.placeholders.map(({ name, description }) => (
            <button
              key={name}
              type="button"
              className="adm-ip-chip odm-mono"
              title={vietnamese ? description : t.placeholders[name]}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => insert(name)}
            >
              {`{${name}}`}
            </button>
          ))}
        </div>
      ) : null}
      <div className="adm-ip-template-fields">
        {TEMPLATE_FIELDS.map((field) => {
          const id = `ip-tpl-${code}-${field}`
          const error = errorOf(code, field)
          const shared = {
            id,
            value: value[field],
            'aria-invalid': Boolean(error),
            'aria-describedby': error ? `${id}-error` : undefined,
            onFocus: () => setTarget(field),
            onChange: (event: { target: { value: string } }) =>
              onChange(code, field, event.target.value),
          }
          const ref = (element: Editor | null) => {
            editors.current[field] = element
          }
          return (
            <div key={field}>
              <label htmlFor={id}>{t.fields[field]}</label>
              {field.startsWith('spec') ? (
                <textarea
                  {...shared}
                  ref={ref}
                  rows={3}
                  maxLength={TEMPLATE_MAX[field] + 50}
                />
              ) : (
                <input {...shared} ref={ref} type="text" />
              )}
              {error ? (
                <span id={`${id}-error`} className="adm-ip-error">
                  {error}
                </span>
              ) : null}
            </div>
          )
        })}
      </div>
      <div className="adm-ip-preview" data-testid={`ip-preview-${code}`}>
        <strong>{t.preview}</strong>
        {line ? (
          <>
            {(['Vi', 'En'] as const).map((suffix) => {
              const vars = suffix === 'Vi' ? line.vi : line.en
              const text = (field: 'label' | 'unit' | 'specTemplate') =>
                renderTemplate(value[`${field}${suffix}`], vars)
              return (
                <p key={suffix} lang={suffix.toLowerCase()}>
                  <b>{text('label')}</b>
                  <span>{text('specTemplate')}</span>
                  <small>
                    {vars.quantity} {text('unit')} ×{' '}
                    {formatVnd(line.unitPrice)} = {formatVnd(line.amount)}
                  </small>
                </p>
              )
            })}
            {!line.applies ? (
              <small className="adm-ip-muted">{t.notApplied}</small>
            ) : null}
          </>
        ) : (
          <p className="adm-ip-muted">{t.previewInvalid}</p>
        )}
      </div>
    </fieldset>
  )
}
