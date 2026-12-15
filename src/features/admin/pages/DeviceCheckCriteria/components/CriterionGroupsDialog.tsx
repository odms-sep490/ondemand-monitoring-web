import { Alert, Button, Input, List, Modal, Space } from 'antd'
import { useState } from 'react'
import { useConfirm } from '../../../../../shared/components/ui'
import { useI18n } from '../../../../../shared/i18n'
import { deviceCheckGroupsApi, type DeviceCheckCriterion, type DeviceCheckPhase } from '../../../api/deviceCheckCriteriaApi'
import { deviceCheckCriteriaMessages } from '../DeviceCheckCriteriaPage.messages'

export function CriterionGroupsDialog({ phase, groups, criteria, loading, onClose, onChanged }: {
  phase: DeviceCheckPhase
  groups: string[]
  criteria: DeviceCheckCriterion[]
  loading: boolean
  onClose: () => void
  onChanged: () => void
}) {
  const { t } = useI18n(deviceCheckCriteriaMessages)
  const confirm = useConfirm()
  const [editing, setEditing] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function mutate(change: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await change()
      setName('')
      setEditing(null)
      onChanged()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.groups.failed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open title={`${t.groups.title} · ${t.tabs[phase]}`} footer={null}
      onCancel={onClose} closable={!busy} maskClosable={!busy} keyboard={!busy}>
      <form onSubmit={(event) => {
        event.preventDefault()
        if (busy || !name.trim()) return
        void mutate(() => editing
          ? deviceCheckGroupsApi.rename(phase, editing, name.trim())
          : deviceCheckGroupsApi.create(phase, name.trim()))
      }}>
        <Space.Compact style={{ width: '100%' }}>
          <Input aria-label={t.groups.name} placeholder={t.groups.name} maxLength={80}
            value={name} disabled={busy} onChange={(event) => setName(event.target.value)} />
          <Button type="primary" htmlType="submit" loading={busy} disabled={!name.trim()}>
            {editing ? t.groups.save : t.groups.add}
          </Button>
          {editing && <Button disabled={busy} onClick={() => { setEditing(null); setName('') }}>{t.groups.cancel}</Button>}
        </Space.Compact>
      </form>
      {error && <Alert type="error" message={error} style={{ marginTop: 12 }} />}
      <List loading={loading} dataSource={groups} renderItem={(group) => {
        const count = criteria.filter((item) => item.category === group).length
        return <List.Item actions={[
          <Button key="edit" size="small" disabled={busy} onClick={() => { setEditing(group); setName(group); setError('') }}>
            {t.groups.rename}
          </Button>,
          <Button key="delete" size="small" danger disabled={busy}
            onClick={async () => {
              if (await confirm({
                title: t.groups.confirmDelete(group),
                description: count > 0 ? t.groups.criteriaDeleted(count) : undefined,
                tone: 'danger',
              })) {
                await mutate(() => deviceCheckGroupsApi.remove(phase, group))
              }
            }}>{t.groups.remove}</Button>,
        ]}>
          <List.Item.Meta title={group} description={t.groups.count(count)} />
        </List.Item>
      }} />
    </Modal>
  )
}
