import type { PreflightSuggestion } from '../preflightTelemetry'
import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../../../../../shared/i18n'
import { preflightPageMessages } from '../PreflightPage.messages'
import { humanizePreflightDisplayText, statusText } from '../preflightHelpers'
import type { ItemState } from '../preflightTypes'
import type { PreflightItemDef } from './PreflightItem'
import './PreflightChecklist.css'

export function RuntimePreflightItemRow({
  def,
  state,
  manual,
  allowEditing = true,
  updating,
  onUpdate,
  suggestion,
}: {
  def: PreflightItemDef
  state: ItemState
  suggestion?: PreflightSuggestion
  manual: boolean
  allowEditing?: boolean
  updating: boolean
  onUpdate: (
    checkType: string,
    status: 'PASSED' | 'FAILED',
    message: string,
    measuredValue?: string,
  ) => Promise<void>
}) {
  const { t } = useI18n(preflightPageMessages)
  const [selection, setSelection] = useState<'ok' | 'fail' | null>(null)
  const result = selection ?? state.result ?? suggestion?.result ?? null
  const failed = result === 'fail'
  const passed = result === 'ok'
  const checking = state.status === 'CHECKING'
  const dirtyRef = useRef(false)
  const decided = state.result === 'ok' || state.result === 'fail'
  const [editing, setEditing] = useState(false)
  const canEnterResult = manual && allowEditing && (!decided || editing)
  const [showFailureReason, setShowFailureReason] = useState(false)
  const [failureReason, setFailureReason] = useState('')
  const [batteryPercent, setBatteryPercent] = useState(
    (state.measuredValue ?? suggestion?.measuredValue)?.replace('%', '') ?? '',
  )
  const [batteryError, setBatteryError] = useState<string | null>(null)
  useEffect(() => {
    if (dirtyRef.current) return
    const value = state.measuredValue ?? suggestion?.measuredValue ?? ''
    setBatteryPercent(value.replace('%', ''))
  }, [state.measuredValue, suggestion?.measuredValue])
  async function save(
    status: 'PASSED' | 'FAILED',
    message: string,
    measuredValue?: string,
  ) {
    await onUpdate(def.key, status, message, measuredValue)
    dirtyRef.current = false
    if (def.key !== 'battery_health') setSelection(status === 'PASSED' ? 'ok' : 'fail')
    setShowFailureReason(false)
  }
  const resultLabel = failed
    ? t.itemFail
    : passed
      ? t.itemPass
      : checking
        ? t.itemChecking
        : t.itemPending
  const displayMessage = humanizePreflightDisplayText(
    statusText(t, state.status, state.message),
    { [def.key.toLowerCase()]: def.label },
  )

  return (
    <div
      className={`preflight-item-row${failed ? ' is-failed' : ''}${passed ? ' is-passed' : ''}`}
      style={{
        background: failed ? 'var(--red-bg)' : 'var(--sf)',
        border: `1.5px solid ${
          failed ? 'var(--red-dot)' : passed ? 'var(--green-dot)' : 'var(--bd)'
        }`,
        borderRadius: 12,
        padding: 12,
      }}
    >
      <div className="preflight-item-row__main">
        <span
          className="preflight-item-row__marker"
          aria-hidden="true"
          style={{
            background: passed
              ? 'var(--green-bg)'
              : failed
                ? 'var(--red-solid)'
                : 'var(--sf3)',
            color: passed
              ? 'var(--green-fg)'
              : failed
                ? 'var(--red-on)'
                : 'var(--tx2)',
          }}
        >
          {passed ? '✓' : failed ? '✕' : checking ? '◌' : '•'}
        </span>

        <div className="preflight-item-row__content">
          <div className="preflight-item-row__title">{def.label}</div>
          <div className="preflight-item-row__detail">{def.detail}</div>
          <div
            className="preflight-item-row__message"
            style={{ color: failed ? 'var(--red-fg)' : 'var(--tx3)' }}
            title={displayMessage}
          >
            {displayMessage}
          </div>
        </div>

        {def.key === 'battery_health' && canEnterResult ? (
          <div className="preflight-item-row__battery-entry">
            <label htmlFor="preflight-battery-percent">
              {t.batteryPercent}
            </label>
            <div className="preflight-item-row__battery-controls">
              <input
                id="preflight-battery-percent"
                className="odm-input"
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step="any"
                value={batteryPercent}
                aria-label={t.batteryPercent}
                placeholder={t.batteryPercentPlaceholder}
                disabled={updating}
                onChange={(event) => {
                  dirtyRef.current = true
                  setBatteryPercent(event.target.value)
                  setBatteryError(null)
                }}
              />
              <button
                type="button"
                className="odm-btn odm-btn-p preflight-item-row__battery-action"
                disabled={updating || batteryPercent.trim().length === 0}
                onClick={() => {
                  const value = Number(batteryPercent)
                  if (!Number.isFinite(value) || value < 0 || value > 100) {
                    setBatteryError(t.batteryPercentInvalid)
                    return
                  }
                  setBatteryError(null)
                  void save(
                    'PASSED',
                    'Người vận hành nhập mức pin thủ công',
                    String(value),
                  ).then(() => setEditing(false)).catch(() => undefined)
                }}
              >
                {updating ? t.itemChecking : t.recordBattery}
              </button>
            </div>
            {batteryError ? (
              <span className="preflight-item-row__battery-error" role="alert">
                {batteryError}
              </span>
            ) : null}
          </div>
        ) : canEnterResult ? (
          <div className="preflight-item-row__actions">
            <button
              type="button"
              className="odm-btn odm-btn-ok preflight-item-row__decision"
              disabled={updating}
              aria-pressed={passed}
              onClick={() => {
                dirtyRef.current = true
                void save(
                  'PASSED',
                  'Người vận hành xác nhận đạt',
                  state.measuredValue ?? suggestion?.measuredValue ?? undefined,
                )
                  .then(() => {
                    setEditing(false)
                    setShowFailureReason(false)
                  })
                  .catch(() => undefined)
              }}
            >
              {updating ? '...' : 'Đạt'}
            </button>
            <button
              type="button"
              className="odm-btn odm-btn-rd preflight-item-row__decision"
              aria-pressed={failed}
              aria-expanded={showFailureReason}
              disabled={updating}
              onClick={() => {
                dirtyRef.current = true
                setSelection('fail')
                setShowFailureReason((value) => !value)
              }}
            >
              Không đạt
            </button>
          </div>
        ) : (
          <div className="preflight-item-row__actions">
            <span
            className={`preflight-item-row__result ${
              failed ? 'is-failed' : passed ? 'is-passed' : 'is-pending'
            }`}
          >
              {def.key === 'battery_health' && state.measuredValue
                ? `${resultLabel} · ${state.measuredValue}`
                : resultLabel}
            </span>
            {manual && allowEditing && decided ? (
              <button type="button" className="odm-btn" disabled={updating}
                aria-label={t.editItemResult(def.label)}
                onClick={() => setEditing(true)}>
                {t.editResult}
              </button>
            ) : null}
          </div>
        )}
      </div>

      {canEnterResult && editing && decided ? (
        <button type="button" className="odm-btn" disabled={updating}
          onClick={() => {
            dirtyRef.current = false
            setSelection(null)
            setEditing(false)
            setShowFailureReason(false)
            setFailureReason('')
            setBatteryPercent(state.measuredValue?.replace('%', '') ?? '')
            setBatteryError(null)
          }}>
          {t.cancelEditResult}
        </button>
      ) : null}

      {canEnterResult && showFailureReason ? (
        <div className="preflight-item-row__failure">
          <input
            id={`preflight-failure-${def.key}`}
            className="odm-input"
            aria-label={t.failureReasonPlaceholder}
            value={failureReason}
            onChange={(event) => setFailureReason(event.target.value)}
            placeholder={t.failureReasonPlaceholder}
          />
          <button
            type="button"
            className="odm-btn odm-btn-rd preflight-item-row__failure-submit"
            disabled={updating || failureReason.trim().length === 0}
            onClick={() =>
              void save(
                'FAILED',
                failureReason.trim(),
                state.measuredValue ?? suggestion?.measuredValue ?? undefined,
              )
                .then(() => {
                  setEditing(false)
                  setShowFailureReason(false)
                  setFailureReason('')
                })
                .catch(() => undefined)
            }
          >
            {t.confirmFailure}
          </button>
        </div>
      ) : null}
    </div>
  )
}
