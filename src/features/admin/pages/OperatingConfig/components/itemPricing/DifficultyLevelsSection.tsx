import { useState } from 'react'

import { Button, useToast } from '../../../../../../shared/components/ui'
import { useI18n } from '../../../../../../shared/i18n'
import {
  itemPricingApi,
  type DifficultyLevelView,
} from '../../../../api/itemPricingApi'
import { DEFAULT_DIFFICULTY_CODE } from './constants'
import { errorText } from './errorText'
import {
  emptyLevelForm,
  formToLevelCreate,
  formToLevelInput,
  hasErrors,
  levelToForm,
  MAX_LEVEL_CODE_LENGTH,
  MAX_NAME_LENGTH,
  validateLevelForm,
  type LevelField,
  type LevelFormState,
} from './itemPricingForm'
import { itemPricingMessages } from './ItemPricingTab.messages'

type Props = {
  levels: DifficultyLevelView[] | undefined
  loading: boolean
  failed: boolean
  reload: () => void
}

export function DifficultyLevelsSection({ levels, loading, failed, reload }: Props) {
  const { t, lang, locale } = useI18n(itemPricingMessages)
  const toast = useToast()
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [form, setForm] = useState<LevelFormState>(emptyLevelForm)
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  const errors = editing
    ? validateLevelForm(form, editing === 'new' ? 'create' : 'edit')
    : {}

  function open(id: string | 'new', source?: DifficultyLevelView) {
    setEditing(id)
    setForm(source ? levelToForm(source) : emptyLevelForm)
    setSubmitted(false)
  }

  function close() {
    setEditing(null)
    setSubmitted(false)
  }

  async function save() {
    setSubmitted(true)
    if (!editing || hasErrors(errors)) return
    setBusy(editing)
    try {
      if (editing === 'new') {
        await itemPricingApi.createDifficultyLevel(formToLevelCreate(form))
        toast.success(t.levels.created)
      } else {
        await itemPricingApi.updateDifficultyLevel(editing, formToLevelInput(form))
        toast.success(t.levels.updated)
      }
      close()
      reload()
    } catch (cause) {
      toast.error(errorText(cause, t.levels.saveError))
    } finally {
      setBusy(null)
    }
  }

  async function toggle(level: DifficultyLevelView) {
    setBusy(level.id)
    try {
      await itemPricingApi.setDifficultyLevelActive(level.id, !level.active)
      toast.success(level.active ? t.levels.deactivated : t.levels.activated)
      reload()
    } catch (cause) {
      toast.error(errorText(cause, t.common.actionError))
    } finally {
      setBusy(null)
    }
  }

  const err = (field: LevelField) =>
    submitted && errors[field] ? t.errors[errors[field]] : undefined

  function input(field: LevelField, label: string, extra: Record<string, unknown> = {}) {
    const message = err(field)
    return (
      <>
        <input
          aria-label={label}
          aria-invalid={Boolean(message)}
          value={form[field]}
          onChange={(event) =>
            setForm((previous) => ({ ...previous, [field]: event.target.value }))
          }
          {...extra}
        />
        {message ? (
          <small className="adm-ip-error" role="alert">
            {message}
          </small>
        ) : null}
      </>
    )
  }

  const statusBadge = (active: boolean) => (
    <span className={`adm-ip-badge${active ? ' is-active' : ''}`}>
      {active ? t.common.active : t.common.inactive}
    </span>
  )

  const editRow = (id: string | 'new', level?: DifficultyLevelView) => (
    <tr className="is-editing" key={id}>
      <td>
        {level ? (
          <span className="odm-mono">{level.code}</span>
        ) : (
          <>
            {input('code', t.levels.code, { maxLength: MAX_LEVEL_CODE_LENGTH + 10 })}
            <small className="adm-ip-muted">{t.levels.codeHint}</small>
          </>
        )}
      </td>
      <td>{input('nameVi', t.levels.nameVi, { maxLength: MAX_NAME_LENGTH + 10 })}</td>
      <td>{input('nameEn', t.levels.nameEn, { maxLength: MAX_NAME_LENGTH + 10 })}</td>
      <td>
        {input('coefficient', t.levels.coefficient, {
          type: 'number',
          min: '1',
          step: 'any',
        })}
        <small className="adm-ip-muted">{t.levels.coefficientHint}</small>
      </td>
      <td>{input('sortOrder', t.levels.sortOrder, { type: 'number', step: '1' })}</td>
      <td>{statusBadge(level?.active ?? true)}</td>
      <td className="adm-ip-row-actions">
        <Button size="sm" variant="primary" loading={busy === id} onClick={() => void save()}>
          {t.common.save}
        </Button>
        <Button size="sm" variant="ghost" onClick={close} disabled={busy === id}>
          {t.common.cancel}
        </Button>
      </td>
    </tr>
  )

  return (
    <section className="adm-ip-card" aria-labelledby="ip-levels-title">
      <header className="adm-ip-card-head">
        <h3 id="ip-levels-title">{t.levels.title}</h3>
        <Button
          size="sm"
          variant="secondary"
          icon="plus"
          onClick={() => open('new')}
          disabled={editing !== null}
        >
          {t.levels.add}
        </Button>
      </header>
      {loading && !levels ? <p role="status">{t.loading}</p> : null}
      {failed && !levels ? (
        <p role="alert">
          {t.loadError}{' '}
          <Button size="sm" variant="secondary" onClick={reload}>
            {t.retry}
          </Button>
        </p>
      ) : null}
      {levels ? (
        <div className="adm-ip-table-scroll">
          <table className="adm-ip-table">
            <thead>
              <tr>
                <th>{t.levels.code}</th>
                <th>{t.levels.nameVi}</th>
                <th>{t.levels.nameEn}</th>
                <th>{t.levels.coefficient}</th>
                <th>{t.levels.sortOrder}</th>
                <th>{t.levels.status}</th>
                <th>{t.levels.actions}</th>
              </tr>
            </thead>
            <tbody>
              {editing === 'new' ? editRow('new') : null}
              {levels.length === 0 && editing !== 'new' ? (
                <tr>
                  <td colSpan={7} className="adm-ip-muted">
                    {t.levels.empty}
                  </td>
                </tr>
              ) : null}
              {levels.map((level) => {
                if (editing === level.id) return editRow(level.id, level)
                const locked =
                  level.active && level.code === DEFAULT_DIFFICULTY_CODE
                const name = lang === 'vi' ? level.nameVi : level.nameEn
                return (
                  <tr key={level.id} className={level.active ? undefined : 'is-inactive'}>
                    <td className="odm-mono">{level.code}</td>
                    <td>{level.nameVi}</td>
                    <td>{level.nameEn}</td>
                    <td className="odm-mono">
                      ×{new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(level.coefficient)}
                    </td>
                    <td>{level.sortOrder}</td>
                    <td>{statusBadge(level.active)}</td>
                    <td className="adm-ip-row-actions">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => open(level.id, level)}
                        disabled={editing !== null}
                        aria-label={`${t.common.edit} ${name}`}
                      >
                        {t.common.edit}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={busy === level.id}
                        disabled={locked}
                        title={locked ? t.levels.basicLocked : undefined}
                        onClick={() => void toggle(level)}
                        aria-label={`${level.active ? t.common.deactivate : t.common.activate} ${name}`}
                      >
                        {level.active ? t.common.deactivate : t.common.activate}
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  )
}
