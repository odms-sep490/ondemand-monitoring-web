import type { ReactNode } from 'react'
import { SummaryBanner } from './SummaryBanner'
import type { PreflightItemDef } from './PreflightItem'

export function PreflightSummary({
  nOk,
  nTotal,
  progress,
  canContinueToHandover,
  isFailed,
  failedItems,
  error,
  hasTriggered,
  triggering,
  handleTriggerCheck,
  onConfirmAll,
  hasManualItemsToConfirm,
  readyActionLabel,
  onReady,
  missionId,
  backendPreflightMessage,
  backendPreflightRegistering,
  replacementRequesting,
  replacementRequested,
  replacementRequestError,
  onRequestDroneReplacement,
  maintenanceAction,
  ticketSent = false,
}: {
  nOk: number
  nTotal: number
  progress: number
  canContinueToHandover: boolean
  isFailed: boolean
  failedItems: PreflightItemDef[]
  error: string | null
  hasTriggered: boolean
  triggering: boolean
  handleTriggerCheck: () => Promise<void>
  onConfirmAll?: () => void
  hasManualItemsToConfirm?: boolean
  readyActionLabel?: string
  onReady: (() => void) | undefined
  missionId: string
  backendPreflightMessage: string | null
  backendPreflightRegistering: boolean
  replacementRequesting: boolean
  replacementRequested: boolean
  replacementRequestError: string | null
  onRequestDroneReplacement: () => void
  maintenanceAction?: ReactNode
  ticketSent?: boolean
}) {
  return (
    <SummaryBanner
      nOk={nOk}
      nTotal={nTotal}
      progress={progress}
      isReady={canContinueToHandover}
      isFailed={isFailed}
      failedItems={failedItems}
      error={error}
      hasTriggered={hasTriggered}
      triggering={triggering}
      onTrigger={handleTriggerCheck}
      onConfirmAll={onConfirmAll}
      hasManualItemsToConfirm={hasManualItemsToConfirm}
      readyActionLabel={readyActionLabel}
      onReady={onReady}
      missionId={missionId}
      backendPreflightMessage={backendPreflightMessage}
      backendPreflightRegistering={backendPreflightRegistering}
      replacementRequesting={replacementRequesting}
      replacementRequested={replacementRequested}
      replacementRequestError={replacementRequestError}
      onRequestDroneReplacement={onRequestDroneReplacement}
      maintenanceAction={maintenanceAction}
      ticketSent={ticketSent}
    />
  )
}
