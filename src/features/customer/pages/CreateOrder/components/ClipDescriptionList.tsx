import { useI18n } from '../../../../../shared/i18n'
import type { Clip } from '../../../lib/createOrder/clips'
import { clipDescriptionMessages } from './ClipDescription.messages'
import './ClipDescription.css'

/** What each described clip will show; clips without a description are only counted elsewhere. */
export function ClipDescriptionList({ clips, label }: { clips: Clip[] | undefined; label?: string }) {
  const { t } = useI18n(clipDescriptionMessages)
  const described = (clips ?? []).flatMap((clip, index) =>
    clip.description?.trim() ? [{ ...clip, number: index + 1 }] : [],
  )
  if (described.length === 0) return null
  return (
    <ul className="clip-description-list" aria-label={label}>
      {described.map((clip) => (
        <li key={clip.number}>
          {t.entry(clip.number, clip.seconds)}: {clip.description}
        </li>
      ))}
    </ul>
  )
}
