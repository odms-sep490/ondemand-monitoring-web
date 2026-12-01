import { useState } from 'react'
import { Modal } from 'antd'
import { useI18n, defineMessages } from '../../../shared/i18n'
import { checklistEvidenceApi } from '../api/checklistEvidenceApi'
import { evidenceCountLabel } from '../lib/evidenceProgress'
import { mediaIdentity } from '../lib/evidenceIdentity'
import type { MissionChecklistExecution } from '../types/checklistExecution'

const messages = defineMessages({
  vi: { cancel: 'Hủy', target: 'Chọn mục nhận bằng chứng', move: 'Chuyển bằng chứng', remaining: 'Sau khi chuyển, bằng chứng còn lại ở mục nguồn', legacy: 'Tệp cũ đang gắn ở nhiều mục. Gỡ các liên kết dư trước khi chuyển.', failed: 'Chuyển bằng chứng thất bại. Kiểm tra lại hai mục rồi thử lại.' },
  en: { cancel: 'Cancel', target: 'Choose destination checklist item', move: 'Move evidence', remaining: 'Evidence remaining in the source item after moving', legacy: 'This existing file is linked to multiple items. Remove the extra links before moving it.', failed: 'Transfer failed. Review both items and try again.' },
})

export function EvidenceTransferControl({ missionId, mediaId, mediaType, fileName, source, rows, disabled, forget, refresh }: {
  missionId: string
  mediaId: string
  mediaType: string
  fileName: string
  source: MissionChecklistExecution
  rows: MissionChecklistExecution[]
  disabled: boolean
  forget?: (executionId: string, mediaId: string) => Promise<void>
  refresh: () => void
}) {
  const { t } = useI18n(messages)
  const [open, setOpen] = useState(false)
  const [targetId, setTargetId] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const targets = rows.filter(row => row.id !== source.id && !row.fulfilledByMissionId &&
    !row.evidence?.some(link => link.mediaId === mediaId) &&
    (!(row.requiredEvidenceType === 'IMAGE' || row.requiredEvidenceType === 'VIDEO') || row.requiredEvidenceType === mediaType))
  const target = targets.find(row => row.id === targetId)
  if (rows.filter(row => row.evidence?.some(link => link.mediaId === mediaId)).length > 1) {
    return <small>{fileName} · {t.legacy}</small>
  }
  if (source.fulfilledByMissionId || !targets.length) return null
  const link = source.evidence?.find(entry => entry.mediaId === mediaId)
  const counts = link?.eligibleForOperationalReadiness && !source.evidence?.some(other =>
    other.mediaId !== mediaId && other.eligibleForOperationalReadiness && mediaIdentity(other) === mediaIdentity(link),
  ) ? 1 : 0
  const remaining = evidenceCountLabel({
    ...source,
    eligibleEvidenceCount: Math.max(0, (source.eligibleEvidenceCount ?? 0) - counts),
    eligibleImageCount: Math.max(0, (source.eligibleImageCount ?? 0) - (mediaType === 'IMAGE' ? counts : 0)),
    eligibleVideoCount: Math.max(0, (source.eligibleVideoCount ?? 0) - (mediaType === 'VIDEO' ? counts : 0)),
  })
  async function move() {
    if (!target || busy || disabled) return
    setBusy(true)
    setFailed(false)
    try {
      await checklistEvidenceApi.transfer(missionId, {
        mediaId, sourceExecutionId: source.id, targetExecutionId: target.id,
        sourceExpectedVersion: source.version, targetExpectedVersion: target.version,
      })
      setOpen(false)
      setTargetId('')
      await forget?.(source.id, mediaId)
    } catch {
      setFailed(true)
    } finally {
      refresh()
      setBusy(false)
    }
  }
  return <>
    <button type="button" hidden={open} disabled={disabled || busy} onClick={event => {
      event.currentTarget.closest('details')?.removeAttribute('open')
      setFailed(false)
      setTargetId('')
      setOpen(true)
    }}>{t.move}</button>
    <Modal title={t.move} open={open} width={480}
      className="evidence-transfer-dialog"
      closable={!busy} maskClosable={!busy} keyboard={!busy}
      onCancel={() => { if (!busy) setOpen(false) }}
      onOk={() => void move()} okText={t.move} cancelText={t.cancel}
      confirmLoading={busy} okButtonProps={{ disabled: disabled || !target, 'aria-label': t.move }}
      cancelButtonProps={{ disabled: busy }}>
      <p className="evidence-transfer-file">{fileName}</p>
      <label className="evidence-transfer-target">
        <span>{t.target}</span>
        <select aria-label={t.target} value={target?.id ?? ''} disabled={busy || disabled}
          onChange={event => setTargetId(event.target.value)}>
          <option value="">{t.target}</option>
          {targets.map(row => <option key={row.id} value={row.id}>{row.content}</option>)}
        </select>
      </label>
      {target && remaining && <p>{t.remaining} “{source.content}” · {remaining}</p>}
      {failed && <p role="alert">{t.failed}</p>}
    </Modal>
  </>
}
