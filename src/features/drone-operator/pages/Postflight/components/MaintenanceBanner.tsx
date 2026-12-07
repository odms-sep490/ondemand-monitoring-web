import { postflightPageMessages } from '../PostflightPage.messages'
import { useI18n } from '../../../../../shared/i18n'
import type { PostflightItemKey } from '../../../types/mission'
import type { Dispatch, SetStateAction } from 'react'

export function MaintenanceBanner({
  failItems,
  deviceLabel,
  setShowTicketDialog,
  ticketCreated,
}: {
  failItems: PostflightItemKey[]
  deviceLabel: string
  setShowTicketDialog: Dispatch<SetStateAction<boolean>>
  ticketCreated: boolean
}) {
  const { t } = useI18n(postflightPageMessages)
  return (
    <div className="postflight-maintenance-banner">
      <div className="postflight-maintenance-copy">
        <div className="postflight-maintenance-title">
          {t.foundFailures(failItems.length)}
        </div>
        <div className="postflight-maintenance-description">
          {ticketCreated ? t.detailsAdded : t.maintenanceTicketHint(deviceLabel)}
        </div>
      </div>

      {!ticketCreated && (
        <button
          type="button"
          className="postflight-maintenance-button"
          onClick={() => setShowTicketDialog(true)}
        >
          {t.addMaintenanceDetails}
        </button>
      )}
    </div>
  )
}
