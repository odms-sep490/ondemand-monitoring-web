import { useEffect, useMemo, useState } from 'react'

import { Button, FormField, Modal, useToast } from '../../../../../../shared/components/ui'
import { useApiQuery } from '../../../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../../../shared/i18n'
import { formatVnd } from '../../../../../../shared/lib/formatVnd'
import {
  itemPricingApi,
  type DifficultyLevelView,
  type ItemPricingConfigView,
  type ItemPricingParams,
  type ObservationTypeView,
} from '../../../../api/itemPricingApi'
import { errorText } from './errorText'
import {
  diffParams,
  emptyConfigForm,
  formToConfigRequest,
  MAX_NOTE_LENGTH,
  PARAM_GROUPS,
  PARAM_KIND,
  paramsToForm,
  validateConfigForm,
  type ConfigFormState,
  type FieldErrorCode,
  type ParamKey,
} from './itemPricingForm'
import { itemPricingMessages } from './ItemPricingTab.messages'
import {
  diffTemplates,
  templatesToForm,
  templatesToRequest,
  type TemplatesForm,
} from './lineTemplates'
import { PriceExample } from './PriceExample'

const STEP: Record<'money' | 'decimal' | 'integer', string> = {
  money: '1',
  decimal: 'any',
  integer: '1',
}

const UNIT: Record<ParamKey, 'vnd' | 'ha' | 'm' | 'photo' | 'second'> = {
  deployFee: 'vnd',
  areaFreeHa: 'ha',
  areaStepHa: 'ha',
  areaStepPrice: 'vnd',
  heightFreeM: 'm',
  heightPricePerM: 'vnd',
  heightMaxM: 'm',
  photoPrice: 'vnd',
  photoMin: 'photo',
  clipPrice: 'vnd',
  clipBlockSeconds: 'second',
  clipBlockPrice: 'vnd',
}

type Props = {
  types: ObservationTypeView[]
  levels: DifficultyLevelView[]
}

function paramsOf(view: ItemPricingConfigView): ItemPricingParams {
  const { deployFee, areaFreeHa, areaStepHa, areaStepPrice } = view
  const { heightFreeM, heightPricePerM, heightMaxM } = view
  const { photoPrice, photoMin, clipPrice, clipBlockSeconds, clipBlockPrice } =
    view
  return {
    deployFee,
    areaFreeHa,
    areaStepHa,
    areaStepPrice,
    heightFreeM,
    heightPricePerM,
    heightMaxM,
    photoPrice,
    photoMin,
    clipPrice,
    clipBlockSeconds,
    clipBlockPrice,
  }
}

export function ConfigSection({ types, levels }: Props) {
  const { t, locale } = useI18n(itemPricingMessages)
  const toast = useToast()
  const query = useApiQuery((signal) => itemPricingApi.getConfig(signal), [])
  const current = query.data?.current ?? null
  const versions = query.data?.versions ?? []

  const [form, setForm] = useState<ConfigFormState | null>(null)
  const [templates, setTemplates] = useState<TemplatesForm>(() =>
    templatesToForm(undefined),
  )
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  const [touched, setTouched] = useState(false)

  const currentId = current?.id ?? null
  useEffect(() => {
    if (!query.data) return
    setForm(
      query.data.current
        ? paramsToForm(paramsOf(query.data.current))
        : emptyConfigForm(),
    )
    setTemplates(templatesToForm(query.data.current?.lineTemplates))
    setTouched(false)
    // Re-seed only when the active version changes.
  }, [currentId, query.data !== undefined])

  const errors = useMemo(
    () => (form ? validateConfigForm(form) : {}),
    [form],
  )
  const paramsRequest = form ? formToConfigRequest(form) : null
  const request = paramsRequest
    ? { ...paramsRequest, lineTemplates: templatesToRequest(templates) }
    : null
  const templateChanges = diffTemplates(current?.lineTemplates, templates)
  const paramErrors = Object.entries(errors).some(
    ([key, code]) => key !== 'changeNote' && Boolean(code),
  )
  const paramsNow = form && !paramErrors ? previewParams(form) : null
  const changes = paramsNow
    ? diffParams(current ? paramsOf(current) : null, paramsNow)
    : []
  const dirty =
    form !== null &&
    (paramErrors || changes.length > 0 || templateChanges.length > 0)
  const showError = (key: ParamKey | 'changeNote') =>
    form !== null && (touched || form[key] !== '')
      ? errorMessage(errors[key], t.errors)
      : undefined

  function update(key: keyof ConfigFormState, value: string) {
    setForm((previous) => (previous ? { ...previous, [key]: value } : previous))
  }

  function reset() {
    if (!current) return
    setForm(paramsToForm(paramsOf(current)))
    setTemplates(templatesToForm(current.lineTemplates))
    setTouched(false)
  }

  function requestSave() {
    setTouched(true)
    if (!request || (changes.length === 0 && templateChanges.length === 0))
      return
    setConfirming(true)
  }

  async function confirmSave() {
    if (!request) return
    setSaving(true)
    try {
      const created = await itemPricingApi.createConfigVersion(request)
      toast.success(t.params.saved(created.configVersion))
      setConfirming(false)
      query.reload()
    } catch (cause) {
      toast.error(errorText(cause, t.params.saveError))
      setConfirming(false)
    } finally {
      setSaving(false)
    }
  }

  const dateFormat = new Intl.DateTimeFormat(locale, {
    dateStyle: 'short',
    timeStyle: 'short',
  })
  const formatDate = (value: string | null) =>
    value ? dateFormat.format(new Date(value)) : t.history.openEnded

  const formatParam = (key: ParamKey, value: number) =>
    Number.isNaN(value)
      ? '—'
      : UNIT[key] === 'vnd'
        ? formatVnd(value)
        : `${new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(value)} ${t.params.units[UNIT[key]]}`

  if (query.loading && !query.data) {
    return (
      <section className="adm-ip-card" aria-busy="true">
        <p role="status">{t.loading}</p>
      </section>
    )
  }
  if (query.error && !query.data) {
    return (
      <section className="adm-ip-card">
        <p role="alert">{t.loadError}</p>
        <Button variant="secondary" onClick={query.reload}>
          {t.retry}
        </Button>
      </section>
    )
  }

  return (
    <section className="adm-ip-card" aria-labelledby="ip-params-title">
      <header className="adm-ip-card-head">
        <h3 id="ip-params-title">{t.params.title}</h3>
        <span className="adm-ip-badge">
          {current ? t.params.current(current.configVersion) : t.params.noCurrent}
        </span>
      </header>

      {form ? (
        <div className="adm-ip-config-layout">
          <form
            className="adm-ip-form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              requestSave()
            }}
          >
            {PARAM_GROUPS.map(({ group, keys }) => (
              <fieldset key={group} className="adm-ip-fieldset">
                <legend>
                  {group === 'order' ? t.params.groupOrder : t.params.groupItem}
                </legend>
                <div className="adm-ip-grid">
                  {keys.map((key) => (
                    <FormField
                      key={key}
                      id={`ip-${key}`}
                      label={t.params.labels[key]}
                      required
                      error={showError(key)}
                    >
                      <div className="adm-ip-input">
                        <input
                          id={`ip-${key}`}
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step={STEP[PARAM_KIND[key]]}
                          value={form[key]}
                          aria-invalid={Boolean(showError(key))}
                          aria-describedby={
                            showError(key) ? `ip-${key}-error` : undefined
                          }
                          onChange={(event) => update(key, event.target.value)}
                        />
                        <span>{t.params.units[UNIT[key]]}</span>
                      </div>
                    </FormField>
                  ))}
                </div>
              </fieldset>
            ))}

            <FormField
              id="ip-changeNote"
              label={t.params.changeNote}
              required
              error={showError('changeNote')}
            >
              <textarea
                id="ip-changeNote"
                rows={2}
                maxLength={MAX_NOTE_LENGTH + 50}
                value={form.changeNote}
                aria-describedby="ip-changeNote-hint"
                onChange={(event) => update('changeNote', event.target.value)}
              />
              <small id="ip-changeNote-hint" className="adm-ip-muted">
                {t.params.changeNoteHint}
              </small>
            </FormField>

            <div className="adm-ip-actions">
              <Button type="submit" variant="primary" disabled={!dirty}>
                {t.params.save}
              </Button>
              {current ? (
                <Button
                  variant="ghost"
                  onClick={reset}
                  disabled={!dirty && form.changeNote === ''}
                >
                  {t.params.reset}
                </Button>
              ) : null}
              {!dirty && current ? (
                <span className="adm-ip-muted" role="status">
                  {t.params.noChanges}
                </span>
              ) : null}
            </div>
          </form>

          <PriceExample params={paramsNow} types={types} levels={levels} />
        </div>
      ) : null}

      <div className="adm-ip-history">
        <h4>{t.history.title}</h4>
        {versions.length === 0 ? (
          <p className="adm-ip-muted">{t.history.empty}</p>
        ) : (
          <div className="adm-ip-table-scroll">
            <table className="adm-ip-table">
              <thead>
                <tr>
                  <th>{t.history.version}</th>
                  <th>{t.history.from}</th>
                  <th>{t.history.to}</th>
                  <th>{t.history.by}</th>
                  <th>{t.history.note}</th>
                </tr>
              </thead>
              <tbody>
                {versions.map((version) => (
                  <tr key={version.id}>
                    <td>
                      <span className="odm-mono">v{version.configVersion}</span>{' '}
                      {version.active ? (
                        <span className="adm-ip-badge is-active">
                          {t.history.active}
                        </span>
                      ) : null}
                    </td>
                    <td>{formatDate(version.effectiveFrom)}</td>
                    <td>{formatDate(version.effectiveTo)}</td>
                    <td>{version.changedBy ?? '—'}</td>
                    <td>{version.changeNote ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {confirming && request ? (
        <Modal
          title={t.params.confirmTitle}
          width={560}
          onClose={() => (saving ? undefined : setConfirming(false))}
          footer={
            <>
              <Button
                variant="ghost"
                onClick={() => setConfirming(false)}
                disabled={saving}
              >
                {t.params.confirmCancel}
              </Button>
              <Button variant="primary" loading={saving} onClick={() => void confirmSave()}>
                {t.params.confirmAction}
              </Button>
            </>
          }
        >
          <p>{current ? t.params.confirmIntro : t.params.confirmFirst}</p>
          <table className="adm-ip-table" data-testid="ip-diff">
            <thead>
              <tr>
                <th />
                <th>{t.params.confirmBefore}</th>
                <th>{t.params.confirmAfter}</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((change) => (
                <tr key={change.key}>
                  <th scope="row">{t.params.labels[change.key]}</th>
                  <td>{formatParam(change.key, change.before)}</td>
                  <td>
                    <strong>{formatParam(change.key, change.after)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="adm-ip-muted">
            {t.params.confirmNote}: {request.changeNote}
          </p>
        </Modal>
      ) : null}
    </section>
  )
}

function errorMessage(
  code: FieldErrorCode | undefined,
  texts: Record<FieldErrorCode, string>,
): string | undefined {
  return code ? texts[code] : undefined
}

/** Parses the numeric fields of the form without the note rules. */
function previewParams(form: ConfigFormState): ItemPricingParams | null {
  const request = formToConfigRequest({ ...form, changeNote: 'x' })
  if (!request) return null
  const { changeNote: _unused, ...params } = request
  void _unused
  return params
}
