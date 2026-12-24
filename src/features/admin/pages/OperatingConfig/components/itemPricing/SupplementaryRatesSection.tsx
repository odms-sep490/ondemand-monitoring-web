import { FormField } from '../../../../../../shared/components/ui'
import { useI18n } from '../../../../../../shared/i18n'
import { formatVnd } from '../../../../../../shared/lib/formatVnd'
import { parseNumber } from './itemPricingForm'
import { itemPricingMessages } from './ItemPricingTab.messages'
import { SUPP_KEYS, type ExtrasField, type ExtrasForm, type SuppKey } from './supplementaryForm'

type Props = {
  /** Base rates as typed in the form above, so both columns stay in step while editing. */
  base: Record<SuppKey, string>
  value: ExtrasForm
  onChange: (field: ExtrasField, value: string) => void
  errorOf: (field: ExtrasField) => string | undefined
}

/** Base vs supplementary price of every unit price, plus the deposit percentage. */
export function SupplementaryRatesSection({ base, value, onChange, errorOf }: Props) {
  const { t } = useI18n(itemPricingMessages)
  const e = t.extras
  const baseText = (key: SuppKey) => {
    const number = parseNumber(base[key])
    return number === null ? '—' : formatVnd(number)
  }
  return (
    <fieldset className="adm-ip-fieldset adm-ip-supp" aria-describedby="ip-supp-intro">
      <legend>{e.title}</legend>
      <p id="ip-supp-intro" className="adm-ip-muted">
        {e.intro}
      </p>
      <div className="adm-ip-table-scroll">
        <table className="adm-ip-table adm-ip-supp-table">
          <thead>
            <tr>
              <th scope="col">{e.unitPrice}</th>
              <th scope="col">{e.base}</th>
              <th scope="col">{e.supplementary}</th>
            </tr>
          </thead>
          <tbody>
            {SUPP_KEYS.map((key) => {
              const error = errorOf(key)
              const id = `ip-supp-${key}`
              return (
                <tr key={key}>
                  <th scope="row">
                    {e.labels[key]}
                    {key === 'deployFee' ? <small className="adm-ip-muted">{e.deployHint}</small> : null}
                  </th>
                  <td className="adm-ip-supp-base">{baseText(key)}</td>
                  <td>
                    <div className="adm-ip-input">
                      <input
                        id={id}
                        type="number"
                        inputMode="numeric"
                        min="0"
                        step="1"
                        value={value[key]}
                        placeholder={key === 'deployFee' ? e.noExtraDeploy : `${e.sameAsBase} (${baseText(key)})`}
                        aria-label={e.inputLabel(e.labels[key])}
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? `${id}-error` : undefined}
                        onChange={(event) => onChange(key, event.target.value)}
                      />
                      <span>{t.params.units.vnd}</span>
                    </div>
                    {error ? (
                      <p id={`${id}-error`} className="adm-ip-error" role="alert">
                        {error}
                      </p>
                    ) : null}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <h4 className="adm-ip-subtitle">{e.depositTitle}</h4>
      <FormField id="ip-depositPercent" label={e.depositLabel} error={errorOf('depositPercent')}>
        <div className="adm-ip-input adm-ip-input-short">
          <input
            id="ip-depositPercent"
            type="number"
            inputMode="decimal"
            min="1"
            max="100"
            step="any"
            value={value.depositPercent}
            placeholder={e.depositPlaceholder}
            aria-describedby="ip-depositPercent-hint"
            aria-invalid={Boolean(errorOf('depositPercent'))}
            onChange={(event) => onChange('depositPercent', event.target.value)}
          />
          <span>%</span>
        </div>
        <small id="ip-depositPercent-hint" className="adm-ip-muted">
          {e.depositHint}
        </small>
      </FormField>
    </fieldset>
  )
}
