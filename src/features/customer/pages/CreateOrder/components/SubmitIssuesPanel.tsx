import { forwardRef } from 'react'

import type { SubmitIssue } from '../../../lib/createOrder/submitIssues'
import type { Step } from '../../../lib/createOrder/types'

type Labels = {
  title: (n: number) => string
  subtitle: string
  fix: string
  fixAria: (step: string, message: string) => string
  systemNote: string
  stepPrefix: (step: string) => string
}

type Props = {
  issues: SubmitIssue[]
  stepLabels: Record<Step, string>
  labels: Labels
  onFix: (issue: SubmitIssue) => void
}

/** Red checklist of everything that still stops the order from being sent, each with a jump to its step. */
export const SubmitIssuesPanel = forwardRef<HTMLElement, Props>(function SubmitIssuesPanel(
  { issues, stepLabels, labels, onFix },
  ref,
) {
  if (issues.length === 0) return null
  return (
    <section
      ref={ref}
      tabIndex={-1}
      className="co-submit-issues"
      role="alert"
      aria-labelledby="co-submit-issues-title"
    >
      <h3 id="co-submit-issues-title">{labels.title(issues.length)}</h3>
      <p className="co-submit-issues-sub">{labels.subtitle}</p>
      <ol>
        {issues.map((issue) => {
          const step = stepLabels[issue.step]
          return (
            <li key={`${issue.key}|${issue.message}`} className="co-submit-issue">
              <span className="co-submit-issue-step">{labels.stepPrefix(step)}</span>
              <span className="co-submit-issue-text">
                {issue.message}
                {!issue.fixable && <small>{labels.systemNote}</small>}
              </span>
              {issue.fixable && (
                <button
                  type="button"
                  className="odm-btn odm-btn-sm co-submit-issue-fix"
                  aria-label={labels.fixAria(step, issue.message)}
                  onClick={() => onFix(issue)}
                >
                  {labels.fix}
                </button>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
})
