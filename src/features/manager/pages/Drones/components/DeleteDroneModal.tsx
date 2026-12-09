import { useState } from 'react'
import { Alert, Button, Modal } from 'antd'
import { DeleteOutlined } from '@ant-design/icons'

import { useToast } from '../../../../../shared/components/ui'
import { useI18n } from '../../../../../shared/i18n'
import { mgrPopupContainer } from '../../../components/common/mgrPopupContainer'
import { dronesApi } from '../../../api/dronesApi'
import type { DeviceResponse } from '../../../types/drones'
import { dronesPageMessages } from '../DronesPage.messages'

type Props = {
  drone: DeviceResponse
  onClose: () => void
  onDeleted: (droneId: string) => void
}

/** Confirms and calls `DELETE /api/drones/{id}`; a 409 (drone has history) stays open with the reason. */
export function DeleteDroneModal({ drone, onClose, onDeleted }: Props) {
  const { t } = useI18n(dronesPageMessages)
  const toast = useToast()
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleDelete() {
    setDeleting(true)
    setError(null)
    try {
      await dronesApi.deleteDrone(drone.id)
      toast.success(t.deleteModal.deleted)
      onDeleted(drone.id)
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : t.unknownError
      setError(message)
      toast.error(message)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Modal
      open
      centered
      width={440}
      getContainer={mgrPopupContainer}
      title={t.deleteModal.title}
      onCancel={onClose}
      footer={[
        <Button key="cancel" onClick={onClose} disabled={deleting}>
          {t.createModal.cancel}
        </Button>,
        <Button
          key="delete"
          danger
          type="primary"
          icon={<DeleteOutlined />}
          loading={deleting}
          onClick={handleDelete}
        >
          {deleting ? t.deleteModal.deleting : t.deleteModal.confirm}
        </Button>,
      ]}
    >
      <p>{t.deleteModal.body(drone.name || drone.serialNumber)}</p>
      <p className="mgr-modal-sub">{t.deleteModal.hint}</p>
      {error ? <Alert type="error" showIcon role="alert" message={error} /> : null}
    </Modal>
  )
}
