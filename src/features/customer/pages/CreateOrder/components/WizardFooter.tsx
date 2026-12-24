import { Button } from 'antd'
import type { ReactNode } from 'react'

import { useI18n } from '../../../../../shared/i18n'
import type { Step } from '../../../lib/createOrder/types'
import { wizardFooterMessages } from './WizardFooter.messages'

type Props = {
  step: Step
  nextLabel: string
  /** Submitting is not possible yet: the button stays clickable and `onSubmit` says why. */
  submitBlocked: boolean
  submitting?: boolean
  /** Same for "continue": `onNext` says what is missing. */
  nextBlocked?: boolean
  /** Why the primary button cannot act; shown right next to it. */
  blockedReason?: string | null
  /** Optional recovery action next to the blocked reason (e.g. retry the quotation). */
  blockedAction?: { label: string; onClick: () => void } | null
  summary?: ReactNode
  cancelLabel?: string
  cancelBlocked?: boolean
  onCancel?: () => void
  onBack: () => void
  onNext: () => void
  onSubmit: () => void
}

export function WizardFooter({
  step,
  nextLabel,
  submitBlocked,
  submitting = false,
  nextBlocked = false,
  blockedReason = null,
  blockedAction = null,
  summary,
  cancelLabel,
  cancelBlocked = false,
  onCancel,
  onBack,
  onNext,
  onSubmit,
}: Props) {
  const { t } = useI18n(wizardFooterMessages)
  return (
    <div className="co-footer">
      <div className="co-footer-meta">
        {cancelLabel && onCancel && (
          <Button
            className={`co-footer-cancel${cancelBlocked ? ' is-blocked' : ''}`}
            onClick={onCancel}
          >
            {cancelLabel}
          </Button>
        )}
        {summary}
        <span className="co-draft-note">{t.draftNote}</span>
        {blockedReason && (
          <span className="co-footer-blocked" role="status" id="co-footer-blocked">
            {blockedReason}
            {blockedAction && (
              <>
                {' '}
                <Button size="small" onClick={blockedAction.onClick}>
                  {blockedAction.label}
                </Button>
              </>
            )}
          </span>
        )}
      </div>
      <div className="co-footer-actions" data-has-back={step > 1}>
        {step > 1 && <Button onClick={onBack}>{t.back}</Button>}
        {step < 6 ? (
          <Button
            type="primary"
            className={nextBlocked ? 'is-blocked' : undefined}
            data-guide="next"
            onClick={onNext}
            aria-describedby={blockedReason ? 'co-footer-blocked' : undefined}
            aria-label={`${t.continueTo} ${nextLabel}`}
          >
            <span>
              {t.continue}
              <span className="co-footer-next-label">: {nextLabel}</span>
            </span>
          </Button>
        ) : (
          <Button
            type="primary"
            className={submitBlocked ? 'is-blocked' : undefined}
            onClick={onSubmit}
            aria-describedby={blockedReason ? 'co-footer-blocked' : undefined}
            loading={submitting}
            aria-busy={submitting}
          >
            {submitting ? t.submitting : t.submit}
          </Button>
        )}
      </div>
    </div>
  )
}
