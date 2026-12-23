import '../inspection/MissionCorrectionPage.css'

export function ExecutionSteps<T extends string>({ title, steps, current, onChange, disabled, mediaHint }: {
  title: string
  steps: { id: T; label: string }[]
  current: T
  onChange: (id: T) => void
  disabled: (id: T) => boolean
  mediaHint?: string
}) {
  return <nav className="mcw-steps" aria-label={title}>
    {steps.map(({ id, label }, index) => (
      <button key={id} type="button" disabled={disabled(id)} aria-label={label}
        aria-current={current === id ? 'step' : undefined} onClick={() => onChange(id)}>
        <span>{index + 1}</span>
        <strong>{label}{id === 'media' && mediaHint && <small>{mediaHint}</small>}</strong>
      </button>
    ))}
  </nav>
}
