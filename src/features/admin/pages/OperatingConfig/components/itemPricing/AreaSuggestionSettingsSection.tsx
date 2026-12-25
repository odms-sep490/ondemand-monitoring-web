import { useEffect, useState } from 'react'

import { Button, useToast } from '../../../../../../shared/components/ui'
import { useApiQuery } from '../../../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../../../shared/i18n'
import {
  itemPricingApi,
  type AreaSuggestionSettings,
  type ObservationTypeView,
} from '../../../../api/itemPricingApi'
import { errorText } from './errorText'
import { areaSuggestionSettingsMessages } from './AreaSuggestionSettingsSection.messages'

/** Admin switch and per-kind observation type of the OpenStreetMap suggestions. */
export function AreaSuggestionSettingsSection({ types }: { types: ObservationTypeView[] }) {
  const { t, lang } = useI18n(areaSuggestionSettingsMessages)
  const toast = useToast()
  const query = useApiQuery((signal) => itemPricingApi.getAreaSuggestionSettings(signal), [])
  const [form, setForm] = useState<AreaSuggestionSettings | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (query.data) setForm(query.data)
  }, [query.data])

  async function save() {
    if (!form) return
    setSaving(true)
    try {
      setForm(await itemPricingApi.updateAreaSuggestionSettings(form))
      toast.success(t.saved)
    } catch (cause) {
      toast.error(errorText(cause, t.saveError))
    } finally {
      setSaving(false)
    }
  }

  const dirty = Boolean(form && query.data && JSON.stringify(form) !== JSON.stringify(query.data))
  const activeTypes = types.filter((type) => type.active)

  return (
    <section className="adm-ip-card" aria-labelledby="ip-osm-title">
      <header className="adm-ip-card-head">
        <h3 id="ip-osm-title">{t.title}</h3>
      </header>
      <p className="adm-ip-muted">{t.intro}</p>
      {!form && query.loading ? <p role="status">{t.loading}</p> : null}
      {!form && query.error ? (
        <p role="alert">
          {t.loadError} <Button variant="secondary" onClick={query.reload}>{t.retry}</Button>
        </p>
      ) : null}
      {form ? (
        <>
          <label className="adm-ip-check">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(event) => setForm({ ...form, enabled: event.target.checked })}
            />{' '}
            {t.enabled}
          </label>
          <div className="adm-ip-table-scroll">
            <table className="adm-ip-table">
              <thead>
                <tr>
                  <th scope="col">{t.category}</th>
                  <th scope="col">{t.type}</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(form.mapping).map(([category, code]) => (
                  <tr key={category}>
                    <th scope="row">{t.categories[category] ?? category}</th>
                    <td>
                      <select
                        className="odm-inp"
                        aria-label={`${t.type}: ${t.categories[category] ?? category}`}
                        value={code ?? ''}
                        disabled={!form.enabled}
                        onChange={(event) =>
                          setForm({ ...form, mapping: { ...form.mapping, [category]: event.target.value || null } })
                        }
                      >
                        <option value="">{t.none}</option>
                        {activeTypes.map((type) => (
                          <option key={type.code} value={type.code}>
                            {lang === 'en' ? type.nameEn : type.nameVi}
                          </option>
                        ))}
                        {code && !activeTypes.some((type) => type.code === code) ? (
                          <option value={code}>{code}</option>
                        ) : null}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="adm-ip-actions">
            <Button variant="primary" loading={saving} disabled={!dirty} onClick={() => void save()}>
              {t.save}
            </Button>
          </div>
        </>
      ) : null}
    </section>
  )
}
