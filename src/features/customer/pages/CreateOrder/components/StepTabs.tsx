import { Icon } from '../../../../../shared/components/Icon'
import { useI18n } from '../../../../../shared/i18n'
import { STEPS, type Step } from '../../../lib/createOrder/types'
import { stepTabsMessages } from './StepTabs.messages'

type Props = {
  step: Step
  /** Furthest step reached; steps up to it can be revisited in any order. */
  reached?: Step
  labels: Record<Step, string>
  onSelect: (step: Step) => void
  /** A step past the furthest reached one was clicked; show why it cannot open yet. */
  onLocked?: (step: Step, reason: string) => void
  /** Steps that still hold missing or invalid information: shown in red with "!". */
  invalidSteps?: ReadonlyArray<Step>
  invalidLabel?: string
}

/** Wizard progress; finished steps are clickable to go back. */
export function StepTabs({ step, reached = step, labels, onSelect, onLocked, invalidSteps = [], invalidLabel }: Props) {
  const { t } = useI18n(stepTabsMessages)
  return (
    <div className="co-steps">
      {/* Keep the active title visible when the tabs collapse on phones. */}
      <p className="co-steps-progress">
        <strong>{labels[step]}</strong>
        <span className="co-steps-count">{t.progress(STEPS.indexOf(step) + 1, STEPS.length)}</span>
      </p>
      <nav className="co-tabs" aria-label={t.ariaLabel}>
        {STEPS.map((item) => {
          const done = item < step
          const current = item === step
          const locked = item > reached
          const invalid = !locked && invalidSteps.includes(item)
          const state = current ? 'is-active' : done ? 'is-done' : locked ? 'is-upcoming is-locked' : 'is-upcoming'
          const stateLabel = current
            ? t.stepState.current
            : done
              ? t.stepState.complete
              : t.stepState.upcoming
          return (
            <button
              key={item}
              type="button"
              className={`co-tab ${state}${invalid ? ' is-invalid' : ''}`}
              aria-label={`${labels[item]} — ${stateLabel}`}
              aria-current={current ? 'step' : undefined}
              aria-disabled={locked || undefined}
              title={locked ? t.locked : invalid ? invalidLabel : undefined}
              onClick={() => (locked ? onLocked?.(item, t.locked) : onSelect(item))}
            >
              <span className="co-tab-num">
                {invalid ? (
                  '!'
                ) : done ? (
                  <Icon
                    name="check"
                    width={14}
                    height={14}
                    aria-hidden="true"
                  />
                ) : (
                  STEPS.indexOf(item) + 1
                )}
              </span>
              <span className="co-tab-text">
                <span className="co-tab-title">{t.shortTitles[item]}</span>
                <span className="odm-visually-hidden">
                  {labels[item]}
                  {invalid && invalidLabel ? `. ${invalidLabel}` : ''}
                </span>
                <span className="co-tab-sub">{t.subtitles[item]}</span>
              </span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
