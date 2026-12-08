import { useId, useState } from 'react'

import { Button, Modal } from '../../../../../shared/components/ui'
import { useI18n } from '../../../../../shared/i18n'
import { rejectDialogMessages } from './RejectDialog.messages'
import './RejectDialog.css'

export function RejectDialog({
  missionCode,
  submitting,
  onCancel,
  onConfirm,
}: {
  missionCode?: string
  submitting: boolean
  onCancel: () => void
  onConfirm: (reason: string) => void
}) {
  const { t } = useI18n(rejectDialogMessages)
  // Stored as an index so the choice survives a language change.
  const [selected, setSelected] = useState(0)
  const [otherReason, setOtherReason] = useState('')
  const id = useId()
  const otherId = `${id}-other`
  // The last option is "Other reason": the typed text is sent as the reason.
  const isOther = selected === t.reasons.length - 1
  const reason = isOther ? otherReason.trim() : t.reasons[selected]

  return (
    <Modal
      title={t.title}
      subtitle={t.description}
      tone="danger"
      icon="shield"
      width={520}
      onClose={() => {
        if (!submitting) onCancel()
      }}
      footer={
        <>
          <Button variant="ghost" disabled={submitting} onClick={onCancel}>
            {t.cancel}
          </Button>
          <Button
            variant="danger"
            loading={submitting}
            disabled={submitting || !reason}
            onClick={() => onConfirm(reason)}
          >
            {submitting ? t.submitting : t.submit}
          </Button>
        </>
      }
    >
      <div className="odm-reject-dialog">
        <div className="odm-reject-code">
          <span className="odm-reject-code-label">{t.missionCodeLabel}</span>
          <span className="odm-reject-code-value">
            {missionCode?.trim() || t.missionCodeUnavailable}
          </span>
        </div>

        <fieldset className="odm-reject-reasons" disabled={submitting}>
          <legend>{t.reasonLabel}</legend>
          <div className="odm-reject-options">
            {t.reasons.map((item, index) => (
              <label
                key={item}
                className={`odm-reject-option${selected === index ? ' is-selected' : ''}`}
              >
                <input
                  type="radio"
                  name={`${id}-reason`}
                  value={item}
                  checked={selected === index}
                  onChange={() => setSelected(index)}
                />
                <span>{item}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {isOther ? (
          <div className="odm-reject-notes-field">
            <label className="ui-label" htmlFor={otherId}>
              {t.otherLabel}
            </label>
            <textarea
              id={otherId}
              className="odm-reject-notes"
              rows={3}
              maxLength={500}
              autoFocus
              required
              value={otherReason}
              onChange={(event) => setOtherReason(event.target.value)}
              placeholder={t.otherPlaceholder}
              disabled={submitting}
            />
          </div>
        ) : null}
      </div>
    </Modal>
  )
}
