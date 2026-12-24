import { useState } from 'react'

import { Button, useToast } from '../../../../../../shared/components/ui'
import { useI18n } from '../../../../../../shared/i18n'
import { formatVnd } from '../../../../../../shared/lib/formatVnd'
import {
  itemPricingApi,
  type ObservationTypeView,
} from '../../../../api/itemPricingApi'
import { errorText } from './errorText'
import {
  emptyTypeForm,
  formToTypeCreate,
  formToTypeInput,
  hasErrors,
  MAX_DESCRIPTION_LENGTH,
  MAX_NAME_LENGTH,
  MAX_TYPE_CODE_LENGTH,
  typeToForm,
  validateTypeForm,
  type TypeField,
  type TypeFormState,
} from './itemPricingForm'
import { itemPricingMessages } from './ItemPricingTab.messages'

type Props = {
  types: ObservationTypeView[] | undefined
  loading: boolean
  failed: boolean
  reload: () => void
}

/** `editing` is a type id, 'new' for the create row, or null. */
export function ObservationTypesSection({ types, loading, failed, reload }: Props) {
  const { t, lang } = useI18n(itemPricingMessages)
  const toast = useToast()
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [form, setForm] = useState<TypeFormState>(emptyTypeForm)
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  const mode = editing === 'new' ? 'create' : 'edit'
  const errors = editing ? validateTypeForm(form, mode) : {}

  function open(id: string | 'new', source?: ObservationTypeView) {
    setEditing(id)
    setForm(source ? typeToForm(source) : emptyTypeForm)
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
        await itemPricingApi.createObservationType(formToTypeCreate(form))
        toast.success(t.types.created)
      } else {
        await itemPricingApi.updateObservationType(editing, formToTypeInput(form))
        toast.success(t.types.updated)
      }
      close()
      reload()
    } catch (cause) {
      toast.error(errorText(cause, t.types.saveError))
    } finally {
      setBusy(null)
    }
  }

  async function toggle(type: ObservationTypeView) {
    setBusy(type.id)
    try {
      await itemPricingApi.setObservationTypeActive(type.id, !type.active)
      toast.success(type.active ? t.types.deactivated : t.types.activated)
      reload()
    } catch (cause) {
      toast.error(errorText(cause, t.common.actionError))
    } finally {
      setBusy(null)
    }
  }

  const err = (field: TypeField) =>
    submitted && errors[field] ? t.errors[errors[field]] : undefined

  function input(field: TypeField, label: string, extra: Record<string, unknown> = {}) {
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

  const editRow = (id: string | 'new', isNew: boolean, status: ReactNodeLike) => (
    <tr className="is-editing" key={id}>
      <td>
        {isNew ? (
          <>
            {input('code', t.types.code, { maxLength: MAX_TYPE_CODE_LENGTH + 10 })}
            <small className="adm-ip-muted">{t.types.codeHint}</small>
          </>
        ) : (
          <span className="odm-mono">{form.code}</span>
        )}
      </td>
      <td>{input('nameVi', t.types.nameVi, { maxLength: MAX_NAME_LENGTH + 10 })}</td>
      <td>{input('nameEn', t.types.nameEn, { maxLength: MAX_NAME_LENGTH + 10 })}</td>
      <td>
        {input('description', t.types.description, {
          maxLength: MAX_DESCRIPTION_LENGTH + 10,
        })}
      </td>
      <td>
        {input('basePrice', t.types.basePrice, {
          type: 'number',
          min: '0',
          step: '1',
        })}
      </td>
      <td>
        {input('supplementaryBasePrice', t.types.supplementaryBasePrice, {
          type: 'number',
          min: '0',
          step: '1',
          placeholder: t.types.sameAsBase,
        })}
      </td>
      <td>{input('sortOrder', t.types.sortOrder, { type: 'number', step: '1' })}</td>
      <td>{status}</td>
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
    <section className="adm-ip-card" aria-labelledby="ip-types-title">
      <header className="adm-ip-card-head">
        <h3 id="ip-types-title">{t.types.title}</h3>
        <Button
          size="sm"
          variant="secondary"
          icon="plus"
          onClick={() => open('new')}
          disabled={editing !== null}
        >
          {t.types.add}
        </Button>
      </header>
      {loading && !types ? <p role="status">{t.loading}</p> : null}
      {failed && !types ? (
        <p role="alert">
          {t.loadError}{' '}
          <Button size="sm" variant="secondary" onClick={reload}>
            {t.retry}
          </Button>
        </p>
      ) : null}
      {types ? (
        <div className="adm-ip-table-scroll">
          <table className="adm-ip-table">
            <thead>
              <tr>
                <th>{t.types.code}</th>
                <th>{t.types.nameVi}</th>
                <th>{t.types.nameEn}</th>
                <th>{t.types.description}</th>
                <th>{t.types.basePrice}</th>
                <th>{t.types.supplementaryBasePrice}</th>
                <th>{t.types.sortOrder}</th>
                <th>{t.types.status}</th>
                <th>{t.types.actions}</th>
              </tr>
            </thead>
            <tbody>
              {editing === 'new'
                ? editRow('new', true, <span className="adm-ip-badge is-active">{t.common.active}</span>)
                : null}
              {types.length === 0 && editing !== 'new' ? (
                <tr>
                  <td colSpan={9} className="adm-ip-muted">
                    {t.types.empty}
                  </td>
                </tr>
              ) : null}
              {types.map((type) =>
                editing === type.id ? (
                  editRow(
                    type.id,
                    false,
                    <span className={`adm-ip-badge${type.active ? ' is-active' : ''}`}>
                      {type.active ? t.common.active : t.common.inactive}
                    </span>,
                  )
                ) : (
                  <tr key={type.id} className={type.active ? undefined : 'is-inactive'}>
                    <td className="odm-mono">{type.code}</td>
                    <td>{type.nameVi}</td>
                    <td>{type.nameEn}</td>
                    <td>{type.description ?? '—'}</td>
                    <td className="odm-mono">{formatVnd(type.basePrice)}</td>
                    <td className="odm-mono">
                      {type.supplementaryBasePrice == null ? (
                        <span className="adm-ip-muted">{t.types.sameAsBase}</span>
                      ) : (
                        formatVnd(type.supplementaryBasePrice)
                      )}
                    </td>
                    <td>{type.sortOrder}</td>
                    <td>
                      <span className={`adm-ip-badge${type.active ? ' is-active' : ''}`}>
                        {type.active ? t.common.active : t.common.inactive}
                      </span>
                    </td>
                    <td className="adm-ip-row-actions">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => open(type.id, type)}
                        disabled={editing !== null}
                        aria-label={`${t.common.edit} ${lang === 'vi' ? type.nameVi : type.nameEn}`}
                      >
                        {t.common.edit}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={busy === type.id}
                        onClick={() => void toggle(type)}
                        aria-label={`${type.active ? t.common.deactivate : t.common.activate} ${lang === 'vi' ? type.nameVi : type.nameEn}`}
                      >
                        {type.active ? t.common.deactivate : t.common.activate}
                      </Button>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  )
}

type ReactNodeLike = import('react').ReactNode
