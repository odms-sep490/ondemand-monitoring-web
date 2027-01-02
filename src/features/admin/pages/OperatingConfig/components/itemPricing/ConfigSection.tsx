import { useEffect, useMemo, useRef, useState } from 'react'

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
import { errorText, fieldErrorsOf, fieldInputId } from './errorText'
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
import { PriceExample } from './PriceExample'
import {
  diffExtras,
  extrasToForm,
  extrasToRequest,
  SUPP_KEYS,
  validateExtras,
  type ExtrasChange,
  type ExtrasField,
  type ExtrasForm,
} from './supplementaryForm'
import { SupplementaryRatesSection } from './SupplementaryRatesSection'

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
  const [extras, setExtras] = useState<ExtrasForm>(() => extrasToForm(null))
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  const [touched, setTouched] = useState(false)
  /** Field errors of the last rejected save, keyed by backend field name. */
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})
  const focusField = useRef<string | null>(null)

  const currentId = current?.id ?? null
  useEffect(() => {
    if (!query.data) return
    setForm(
      query.data.current
        ? paramsToForm(paramsOf(query.data.current))
        : emptyConfigForm(),
    )
    setExtras(extrasToForm(query.data.current))
    setTouched(false)
    setServerErrors({})
    // Re-seed only when the active version changes.
  }, [currentId, query.data !== undefined])

  const errors = useMemo(
    () => (form ? validateConfigForm(form) : {}),
    [form],
  )
  const paramsRequest = form ? formToConfigRequest(form) : null
  const extrasErrors = validateExtras(extras)
  const extrasRequest = extrasToRequest(extras)
  const request = paramsRequest && extrasRequest
    ? { ...paramsRequest, ...extrasRequest }
    : null
  const extrasChanges: ExtrasChange[] = extrasRequest ? diffExtras(current, extrasRequest) : []
  const extrasInvalid = Object.values(extrasErrors).some(Boolean)
  const paramErrors = Object.entries(errors).some(
    ([key, code]) => key !== 'changeNote' && Boolean(code),
  )
  const paramsNow = form && !paramErrors ? previewParams(form) : null
  const changes = paramsNow
    ? diffParams(current ? paramsOf(current) : null, paramsNow)
    : []
  const dirty =
    form !== null &&
    (paramErrors ||
      changes.length > 0 ||
      extrasInvalid ||
      extrasChanges.length > 0)
  const showError = (key: ParamKey | 'changeNote') =>
    serverErrors[key] ??
    (form !== null && (touched || form[key] !== '')
      ? errorMessage(errors[key], t.errors)
      : undefined)

  // Runs after the confirm dialog has closed and returned the focus.
  useEffect(() => {
    const field = focusField.current
    if (!field || saving) return
    focusField.current = null
    const timer = setTimeout(() =>
      document.getElementById(fieldInputId(field))?.focus(),
    )
    return () => clearTimeout(timer)
  }, [saving])

  function clearServerError(field: string) {
    setServerErrors((previous) => {
      if (!(field in previous)) return previous
      const { [field]: _removed, ...rest } = previous
      void _removed
      return rest
    })
  }

  function update(key: keyof ConfigFormState, value: string) {
    clearServerError(key)
    setForm((previous) => (previous ? { ...previous, [key]: value } : previous))
  }

  function updateExtra(field: ExtrasField, value: string) {
    clearServerError(field === 'depositPercent' ? field : `supplementary.${field}`)
    setExtras((previous) => ({ ...previous, [field]: value }))
  }

  function extraError(field: ExtrasField) {
    const rejected = serverErrors[field === 'depositPercent' ? field : `supplementary.${field}`]
    if (rejected) return rejected
    const code = extrasErrors[field]
    return code ? t.errors[code] : undefined
  }

  function reset() {
    if (!current) return
    setForm(paramsToForm(paramsOf(current)))
    setExtras(extrasToForm(current))
    setTouched(false)
    setServerErrors({})
  }

  function requestSave() {
    setTouched(true)
    if (
      !request ||
      (changes.length === 0 && extrasChanges.length === 0)
    )
      return
    setConfirming(true)
  }

  async function confirmSave() {
    if (!request) return
    setSaving(true)
    setServerErrors({})
    try {
      const created = await itemPricingApi.createConfigVersion(request)
      toast.success(t.params.saved(created.configVersion))
      setConfirming(false)
      query.reload()
    } catch (cause) {
      toast.error(errorText(cause, t.params.saveError))
      const rejected = fieldErrorsOf(cause)
      focusField.current = Object.keys(rejected)[0] ?? null
      setServerErrors(rejected)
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

  const formatExtra = (field: ExtrasField, value: number | null) =>
    value === null
      ? field === 'depositPercent'
        ? t.extras.systemDefault
        : field === 'deployFee'
          ? t.extras.noExtraDeploy
          : t.extras.none
      : field === 'depositPercent'
        ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value)}%`
        : formatVnd(value)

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
        <form
          className="adm-ip-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            requestSave()
          }}
        >
          <div className="adm-ip-config-layout">
            <div className="adm-ip-form">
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
            <SupplementaryRatesSection
              base={Object.fromEntries(SUPP_KEYS.map((key) => [key, form[key]])) as Record<(typeof SUPP_KEYS)[number], string>}
              value={extras}
              onChange={updateExtra}
              errorOf={extraError}
            />
            </div>

            <PriceExample params={paramsNow} types={types} levels={levels} />
          </div>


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
          <div data-testid="ip-diff">
            {changes.length > 0 ? (
              <table className="adm-ip-table">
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
            ) : null}
            {extrasChanges.length > 0 ? (
              <>
                <h4>{t.extras.title}</h4>
                <table className="adm-ip-table">
                  <thead>
                    <tr>
                      <th />
                      <th>{t.params.confirmBefore}</th>
                      <th>{t.params.confirmAfter}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {extrasChanges.map((change) => (
                      <tr key={change.field}>
                        <th scope="row">
                          {change.field === 'depositPercent'
                            ? t.extras.diffLabels.depositPercent
                            : `${t.extras.diffPrefix}${t.extras.labels[change.field]}`}
                        </th>
                        <td>{formatExtra(change.field, change.before)}</td>
                        <td>
                          <strong>{formatExtra(change.field, change.after)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : null}
          </div>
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
