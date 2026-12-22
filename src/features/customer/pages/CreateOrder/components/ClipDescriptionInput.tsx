import { useI18n } from '../../../../../shared/i18n'
import { CLIP_DESCRIPTION_MAX } from '../../../lib/createOrder/clips'
import { clipDescriptionMessages } from './ClipDescription.messages'
import './ClipDescription.css'

/** What one clip should show, with a character counter. */
export function ClipDescriptionInput({
  number,
  owner,
  value,
  onChange,
}: {
  /** 1-based clip number. */
  number: number
  /** Item name, when several items share a form. */
  owner?: string
  value: string
  onChange: (value: string) => void
}) {
  const { t } = useI18n(clipDescriptionMessages)
  return (
    <span className="clip-description">
      <textarea
        className="co-input"
        rows={2}
        maxLength={CLIP_DESCRIPTION_MAX}
        aria-label={owner ? `${t.label(number)} – ${owner}` : t.label(number)}
        aria-invalid={value.length > CLIP_DESCRIPTION_MAX || undefined}
        placeholder={t.placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <small aria-hidden="true">
        {value.length}/{CLIP_DESCRIPTION_MAX}
      </small>
    </span>
  )
}
