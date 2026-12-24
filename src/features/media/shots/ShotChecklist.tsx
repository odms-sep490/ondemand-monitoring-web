import { useMemo, useState } from 'react'

import { StatusBadge, type UiTone } from '../../../shared/components/ui'
import { useApiQuery } from '../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../shared/i18n'
import { shotChecklistMessages } from './ShotChecklist.messages'
import type { Shot, ShotList, ShotStatus } from './types'
import './ShotChecklist.css'

const STATUS_TONE: Record<ShotStatus, UiTone> = {
  PENDING: 'neutral',
  CAPTURED: 'info',
  APPROVED: 'success',
  REJECTED: 'danger',
}

export type ShotMediaOption = { id: string; label: string }

type Props = {
  load: (signal: AbortSignal) => Promise<ShotList>
  /** Reload key: change it to refetch, e.g. after new uploads. */
  revision?: unknown
  /** Uploaded files that can be linked; omit for a read-only list. */
  mediaOptions?: ShotMediaOption[]
  onAttach?: (mediaId: string, shotId: string | null) => Promise<ShotList>
}

export function ShotChecklist({ load, revision, mediaOptions, onAttach }: Props) {
  const { t } = useI18n(shotChecklistMessages)
  const query = useApiQuery(load, [revision])
  const [override, setOverride] = useState<ShotList | null>(null)
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const list = override ?? query.data
  const editable = Boolean(onAttach && mediaOptions)
  const labels = useMemo(
    () => new Map((mediaOptions ?? []).map((option) => [option.id, option.label])),
    [mediaOptions],
  )
  const linked = useMemo(
    () => new Set((list?.shots ?? []).flatMap((shot) => shot.mediaIds)),
    [list],
  )
  const groups = useMemo(() => groupByItem(list?.shots ?? []), [list])

  async function attach(mediaId: string, shotId: string | null) {
    if (!onAttach) return
    setBusy(true)
    setSaveError(false)
    try {
      setOverride(await onAttach(mediaId, shotId))
    } catch {
      setSaveError(true)
    } finally {
      setBusy(false)
    }
  }

  if (!list) {
    if (query.loading) return null
    return (
      <section className="shot-checklist" aria-label={t.title}>
        <p role="status" className="shot-checklist-error">{t.loadFailed}</p>
        <button type="button" className="odm-btn odm-btn-sm" onClick={query.reload}>
          {t.retry}
        </button>
      </section>
    )
  }
  if (list.shots.length === 0) return null

  const { progress } = list
  const done = progress.captured + progress.approved
  const percent = progress.total ? Math.round((done / progress.total) * 100) : 0
  const free = (mediaOptions ?? []).filter((option) => !linked.has(option.id))

  return (
    <section className="shot-checklist" aria-label={t.title}>
      <header className="shot-checklist-head">
        <div>
          <h3>{t.title}</h3>
          <p className="shot-checklist-hint">{t.hint}</p>
        </div>
        <div className="shot-checklist-progress">
          <strong>{t.progress(done, progress.total)}</strong>
          <span className="shot-checklist-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={t.progress(done, progress.total)}>
            <span style={{ width: `${percent}%` }} />
          </span>
          {(progress.approved > 0 || progress.rejected > 0) && (
            <small>
              {progress.approved > 0 && t.approved(progress.approved)}
              {progress.approved > 0 && progress.rejected > 0 && ' · '}
              {progress.rejected > 0 && t.rejected(progress.rejected)}
            </small>
          )}
        </div>
      </header>
      {saveError && <p role="alert" className="shot-checklist-error">{t.saveFailed}</p>}
      {groups.map((group) => (
        <div key={group.itemId} className="shot-checklist-group">
          <h4>{group.itemName}</h4>
          <ol>
            {group.shots.map((shot) => {
              const description = shot.description?.trim() || t.noDescription
              return (
                <li key={shot.shotId} className={`shot-row is-${shot.status.toLowerCase()}`}>
                  <span className="shot-kind">
                    {shot.kind === 'CLIP' ? t.clip : t.photo}
                    {shot.kind === 'CLIP' && shot.seconds ? ` · ${t.seconds(shot.seconds)}` : ''}
                  </span>
                  <span className="shot-description">{description}</span>
                  <StatusBadge tone={STATUS_TONE[shot.status] ?? 'neutral'}>{t[shot.status] ?? shot.status}</StatusBadge>
                  {editable && (
                    <span className="shot-links">
                      {shot.mediaIds.map((mediaId) => (
                        <button
                          key={mediaId}
                          type="button"
                          className="odm-btn odm-btn-gh odm-btn-sm"
                          disabled={busy}
                          aria-label={t.unlinkAria(labels.get(mediaId) ?? mediaId)}
                          onClick={() => void attach(mediaId, null)}
                        >
                          {labels.get(mediaId) ?? mediaId.slice(0, 8)} ✕
                        </button>
                      ))}
                      {free.length > 0 && (
                        <select
                          className="odm-inp shot-link-select"
                          aria-label={t.linkLabel(description)}
                          value=""
                          disabled={busy}
                          onChange={(event) => {
                            if (event.target.value) void attach(event.target.value, shot.shotId)
                          }}
                        >
                          <option value="">{t.linkPlaceholder}</option>
                          {free.map((option) => (
                            <option key={option.id} value={option.id}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </span>
                  )}
                </li>
              )
            })}
          </ol>
        </div>
      ))}
    </section>
  )
}

function groupByItem(shots: Shot[]) {
  const groups: { itemId: string; itemName: string; shots: Shot[] }[] = []
  for (const shot of shots) {
    let group = groups.find((g) => g.itemId === shot.itemId)
    if (!group) {
      group = { itemId: shot.itemId, itemName: shot.itemName, shots: [] }
      groups.push(group)
    }
    group.shots.push(shot)
  }
  return groups
}
