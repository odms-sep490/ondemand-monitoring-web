import { postflightPageMessages } from '../PostflightPage.messages'
import { useI18n } from '../../../../../shared/i18n'
import type { PostflightItemKey } from '../../../types/mission'

export function PostflightSubmitButton({
  saving,
  allAssessed,
  handleComplete,
  failItems,
  ticketCreated = false,
}: {
  saving: boolean
  allAssessed: boolean
  handleComplete: () => Promise<void>
  failItems: PostflightItemKey[]
  ticketCreated?: boolean
}) {
  const { t } = useI18n(postflightPageMessages)
  if (failItems.length > 0 && !ticketCreated) return null

  return (
    <div className="postflight-submit">
      <button
        type="button"
        className={`postflight-complete-button${failItems.length > 0 ? ' has-failures' : ''}`}
        disabled={saving || !allAssessed}
        onClick={handleComplete}
      >
        {saving ? t.submitting : t.completeFlight}
      </button>
    </div>
  )
}
