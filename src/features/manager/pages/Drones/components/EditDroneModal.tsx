import { useState } from 'react'
import { Alert, Button, Form, Input, Modal, Select } from 'antd'
import { SaveOutlined } from '@ant-design/icons'

import { useToast } from '../../../../../shared/components/ui'
import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../../shared/i18n'
import { mgrPopupContainer } from '../../../components/common/mgrPopupContainer'
import { dronesApi } from '../../../api/dronesApi'
import type { DeviceResponse } from '../../../types/drones'
import { dronesPageMessages } from '../DronesPage.messages'

type EditValues = { serialNumber: string; name: string; modelId: string }

type Props = {
  drone: DeviceResponse
  onClose: () => void
  onSaved: (device: DeviceResponse) => void
}

/** Edits name, serial and model via `PUT /api/drones/{id}`; status keeps its own guarded modal. */
export function EditDroneModal({ drone, onClose, onSaved }: Props) {
  const { t } = useI18n(dronesPageMessages)
  const toast = useToast()
  const [form] = Form.useForm<EditValues>()
  const models = useApiQuery((signal) => dronesApi.listDeviceModels({ signal }), [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSave(values: EditValues) {
    setSaving(true)
    setError(null)
    try {
      const updated = await dronesApi.updateDrone(drone.id, {
        serialNumber: values.serialNumber.trim(),
        name: values.name.trim(),
        modelId: values.modelId,
        // Full body so the PUT never clears the current status.
        status: drone.status,
      })
      toast.success(t.editModal.saved)
      onSaved(updated)
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : t.unknownError
      setError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  const modelOptions = (models.data?.items ?? []).map((model) => ({
    value: model.id,
    label: `${model.modelName || model.code}${model.manufacturer ? ` · ${model.manufacturer}` : ''}`,
  }))

  return (
    <Modal
      open
      centered
      width={520}
      getContainer={mgrPopupContainer}
      title={t.editModal.title}
      onCancel={onClose}
      footer={[
        <Button key="cancel" onClick={onClose} disabled={saving}>
          {t.createModal.cancel}
        </Button>,
        <Button
          key="submit"
          type="primary"
          icon={<SaveOutlined />}
          loading={saving}
          disabled={models.loading}
          onClick={() => form.submit()}
        >
          {saving ? t.editModal.saving : t.editModal.save}
        </Button>,
      ]}
    >
      <Form<EditValues>
        form={form}
        layout="vertical"
        requiredMark="optional"
        initialValues={{
          serialNumber: drone.serialNumber,
          name: drone.name ?? '',
          modelId: drone.deviceModel?.id,
        }}
        onFinish={handleSave}
      >
        <Form.Item
          name="name"
          label={t.createModal.name}
          rules={[{ required: true, whitespace: true, message: t.createModal.nameRequired }]}
        >
          <Input maxLength={100} />
        </Form.Item>
        <Form.Item
          name="serialNumber"
          label={t.createModal.serial}
          rules={[{ required: true, whitespace: true, message: t.createModal.serialRequired }]}
        >
          <Input maxLength={100} autoComplete="off" />
        </Form.Item>
        <Form.Item
          name="modelId"
          label={t.createModal.model}
          rules={[{ required: true, message: t.createModal.modelRequired }]}
        >
          <Select
            showSearch
            optionFilterProp="label"
            loading={models.loading}
            placeholder={models.loading ? t.createModal.modelLoading : undefined}
            options={modelOptions}
          />
        </Form.Item>
        {models.error ? (
          <Alert
            type="error"
            showIcon
            message={models.error instanceof Error ? models.error.message : t.loadError}
          />
        ) : null}
        {error ? <Alert type="error" showIcon role="alert" message={error} /> : null}
      </Form>
    </Modal>
  )
}
