import { replacementRequestErrorText } from '../../Preflight/preflightHelpers'
import { Alert, Button } from 'antd'
import { useState } from 'react'
import { useLanguage } from '../../../../../shared/i18n'
import { missionApi } from '../../../../mission/api/missionApi'
import type { OperatorMissionDeviceAssignment } from '../../../types/mission'

export function MissionMaintenanceAlert({ missionId, device, canRequest, onRequested }: {
  missionId: string
  device: OperatorMissionDeviceAssignment
  canRequest: boolean
  onRequested: () => void
}) {
  const { lang } = useLanguage()
  const vi = lang === 'vi'
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const requested = sent || Boolean(device.replacementRequestedAt)

  async function requestReplacement() {
    if (!canRequest || busy || requested) return
    setBusy(true)
    setError('')
    try {
      await missionApi.requestDeviceReplacement(missionId,
        vi ? 'Thiết bị được gán đang bảo trì.' : 'Assigned drone is under maintenance.',
        device.id)
      setSent(true)
      onRequested()
    } catch (cause) {
      setError(replacementRequestErrorText(cause,
        vi ? 'Không gửi được yêu cầu đổi thiết bị.' : 'Could not request a replacement drone.', vi))
    } finally {
      setBusy(false)
    }
  }

  const label = device.deviceCode ?? device.deviceSerialNumber ?? device.deviceId
  return (
    <Alert type="warning" showIcon
      message={[label, vi ? 'Đang bảo trì' : 'Under maintenance'].filter(Boolean).join(' · ')}
      description={error ? replacementRequestErrorText(error, '', vi) : (requested
        ? vi ? 'Đã gửi yêu cầu đổi thiết bị cho quản lý.' : 'Replacement request sent to the manager.'
        : vi
          ? canRequest
            ? 'Drone đang bảo trì. Hãy yêu cầu quản lý đổi drone để tiếp tục.'
            : 'Drone đang bảo trì. Hãy chờ quản lý đổi drone hoặc chờ bảo trì xong để tiếp tục.'
          : canRequest
            ? 'This drone is under maintenance. Request a replacement to continue.'
            : 'This drone is under maintenance. Wait for a replacement or for maintenance to finish.')}
      action={canRequest && !requested ? (
        <Button size="small" type="primary" loading={busy} onClick={requestReplacement}>
          {vi ? 'Yêu cầu đổi thiết bị' : 'Request replacement drone'}
        </Button>
      ) : undefined}
    />
  )
}
