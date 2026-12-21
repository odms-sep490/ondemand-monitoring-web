import { useState, type FormEvent } from 'react'

import { ApiError } from '../../../../../../shared/api/httpClient'
import { Button } from '../../../../../../shared/components/ui'
import { useI18n } from '../../../../../../shared/i18n'
import { ordersApi } from '../../../../api/ordersApi'
import type {
  DifficultyLevelOption,
  ItemDifficultyUpdate,
  MonitoringItemInfo,
} from '../../../../types/itemPricing'
import { itemPricingMessages } from './itemPricing.messages'

/** The code that needs no reason (the default level; the BE rule is "reason required when code != BASIC"). */
export const DEFAULT_DIFFICULTY_CODE = 'BASIC'

const ITEM_PRICING_LOCKED = 'ORDER_ITEM_PRICING_LOCKED'

export function isPricingLockedError(error: unknown) {
  return (
    error instanceof ApiError &&
    (error.code === ITEM_PRICING_LOCKED || (error.status === 409 && !error.code))
  )
}

export function ItemDifficultyForm({
  orderId,
  item,
  levels,
  levelsLoading,
  levelsFailed,
  onSaved,
  onLocked,
  onCancel,
  locked = false,
}: {
  orderId: string
  item: MonitoringItemInfo
  /** Difficulty levels; empty when they could not be loaded (a free code field is shown instead). */
  levels: readonly DifficultyLevelOption[]
  levelsLoading: boolean
  levelsFailed: boolean
  onSaved: (update: ItemDifficultyUpdate) => void
  onLocked?: () => void
  onCancel: () => void
  locked?: boolean
}) {
  const { t, lang } = useI18n(itemPricingMessages)
  const [code, setCode] = useState(item.difficultyCode || DEFAULT_DIFFICULTY_CODE)
  const [reason, setReason] = useState(item.difficultyReason ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isLocked, setIsLocked] = useState(locked)
  const [fieldError, setFieldError] = useState<'code' | 'reason' | null>(null)

  const trimmedCode = code.trim()
  const isBasic = trimmedCode === DEFAULT_DIFFICULTY_CODE
  const reasonRequired = trimmedCode !== '' && !isBasic
  const useSelect = levels.length > 0
  const name = item.name?.trim() || t.itemFallbackName(item.index)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || isLocked) return
    if (!trimmedCode) {
      setFieldError('code')
      return
    }
    if (reasonRequired && !reason.trim()) {
      setFieldError('reason')
      return
    }
    setFieldError(null)
    setBusy(true)
    setError(null)
    try {
      const update = await ordersApi.setItemDifficulty(orderId, item.id, {
        difficultyCode: trimmedCode,
        reason: isBasic ? null : reason.trim(),
      })
      onSaved(update)
    } catch (cause) {
      if (isPricingLockedError(cause)) {
        setIsLocked(true)
        onLocked?.()
      } else {
        const detail = cause instanceof Error ? cause.message : ''
        setError(t.saveFailed(detail))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="odm-ip-form" onSubmit={submit} noValidate aria-label={t.formTitle(name)}>
      <h4>{t.formTitle(name)}</h4>
      {isLocked ? (
        <div className="odm-ip-alert odm-ip-alert--locked" role="alert">
          <strong>{t.lockedTitle}</strong>
          <p>{t.lockedMessage}</p>
        </div>
      ) : null}
      <div className="odm-ip-field">
        {useSelect ? (
          <>
            <label htmlFor={`ip-level-${item.id}`}>{t.levelLabel}</label>
            <select
              id={`ip-level-${item.id}`}
              value={trimmedCode}
              disabled={busy || isLocked}
              onChange={(event) => setCode(event.target.value)}
            >
              {!levels.some((level) => level.code === trimmedCode) ? (
                <option value={trimmedCode}>{trimmedCode}</option>
              ) : null}
              {levels.map((level) => (
                <option key={level.code} value={level.code}>
                  {t.levelOption(
                    lang === 'en' ? level.nameEn : level.nameVi,
                    String(level.coefficient),
                  )}
                </option>
              ))}
            </select>
          </>
        ) : (
          <>
            <label htmlFor={`ip-code-${item.id}`}>{t.levelCodeLabel}</label>
            <input
              id={`ip-code-${item.id}`}
              value={code}
              placeholder={t.levelCodePlaceholder}
              disabled={busy || isLocked}
              onChange={(event) => setCode(event.target.value)}
            />
            <small>{levelsLoading ? t.levelsLoading : levelsFailed ? t.levelsUnavailable : ''}</small>
          </>
        )}
        {fieldError === 'code' ? (
          <p className="odm-ip-error" role="alert">{t.codeMissing}</p>
        ) : null}
      </div>
      <div className="odm-ip-field">
        <label htmlFor={`ip-reason-${item.id}`}>
          {t.reasonLabel}{' '}
          <span className="odm-ip-hint">
            ({reasonRequired ? t.reasonRequired : t.reasonOptional})
          </span>
        </label>
        <textarea
          id={`ip-reason-${item.id}`}
          rows={3}
          maxLength={500}
          value={reason}
          placeholder={t.reasonPlaceholder}
          aria-required={reasonRequired}
          aria-invalid={fieldError === 'reason'}
          disabled={busy || isLocked}
          onChange={(event) => setReason(event.target.value)}
        />
        {fieldError === 'reason' ? (
          <p className="odm-ip-error" role="alert">{t.reasonMissing}</p>
        ) : null}
      </div>
      {error ? <p className="odm-ip-error" role="alert">{error}</p> : null}
      <div className="odm-ip-form-actions">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={busy}>
          {t.cancel}
        </Button>
        <Button type="submit" variant="primary" size="sm" loading={busy} disabled={isLocked}>
          {busy ? t.saving : t.save}
        </Button>
      </div>
    </form>
  )
}
