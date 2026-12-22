import { Button } from 'antd'
import { useState } from 'react'
import type { Tr } from '../objects/draft'

type Media = 'IMAGE' | 'VIDEO' | 'IMAGE_OR_VIDEO' | 'IMAGE_AND_VIDEO'
type Range = { min: number; standard: number; max: number }
export type Edit = {
  key: string
  intents?: Record<
    string,
    'DEFAULT' | 'CUSTOMER_SET' | 'CUSTOMER_CLEARED' | 'ADVICE_REQUESTED'
  >
  media?: Media
  images?: number
  videos?: number
  seconds?: number
  angles?: string[]
}
export type Summary = {
  totals: { images: number; videos: number; seconds: number }
  issues: string[]
}
export type Group = Summary & {
  key: string
  mode: Media
  selected?: Media | null
  images?: Range | null
  videos?: Range | null
  seconds?: Range | null
  requiredAngles: string[]
  suggestedAngles: string[]
  angles: string[]
  points: Record<string, number>
  sharePoints: boolean
  continuous: boolean
  segmentSeconds: number
}
export type Plan = Summary & { groups: Group[] }

export function message(code: string, tr: Tr) {
  const reasons: Record<string, string> = {
    REFERENCES_WARNING: tr(
      'Kiểm tra lại nhóm có từ 2 ảnh tham khảo.',
      'Review targets with two or more photos.',
    ),
    ANNOTATIONS_WARNING: tr(
      'Ảnh có từ 5 chú thích. Kiểm tra lại trước khi xác nhận.',
      'Review photos with five or more annotations.',
    ),
    POI_NEAR_WARNING: tr(
      'Vị trí lệch đối tượng tối đa 3 m.',
      'Target within 3 m outside object.',
    ),
    POI_REVIEW_WARNING: tr(
      'Vị trí hoặc cách dùng bằng chứng cần Manager xem xét.',
      'Target or evidence sharing needs manager review.',
    ),
    POI_COUNT_WARNING: tr(
      'Kiểm tra số vị trí và độ phức tạp hình vẽ.',
      'Check target and vertex counts.',
    ),
    REQUEST_COUNT_WARNING: tr(
      'Nhiều công việc, hãy kiểm tra lại phạm vi.',
      'High task count. Check the scope.',
    ),
    SUSPENDED_APPLICATIONS: tr(
      'Khôi phục các dịch vụ tạm ngừng trước khi hoàn tất.',
      'Resume paused services before finishing.',
    ),
    UNCOVERED: tr(
      'Có dịch vụ chưa có công việc.',
      'A service has no selected task.',
    ),
    TASK_LIMIT: tr('Vượt giới hạn số công việc.', 'Task limit exceeded.'),
    CHOOSE_MEDIA: tr('Chọn ảnh hoặc video', 'Choose photos or video'),
    MEDIA_CONFLICT: tr('Loại bằng chứng không phù hợp', 'Incompatible media'),
    ANGLE_MISSING: tr('Thiếu góc bắt buộc', 'Required angle missing'),
    POI_MISSING: tr('Chưa có điểm cần kiểm tra', 'Inspection point missing'),
    POI_IMAGES: tr(
      'Điểm kiểm tra cần ảnh',
      'Photos needed at inspection points',
    ),
    POINT_LIMIT: tr('Quá nhiều điểm kiểm tra', 'Too many points'),
    GROUP_LIMIT: tr('Quá nhiều nhóm bằng chứng', 'Too many evidence groups'),
  }
  const [field, issue] = code.split('_')
  const fields: Record<string, string> = {
    IMAGES: tr('Số ảnh', 'Photos'),
    VIDEOS: tr('Số video', 'Videos'),
    SECONDS: tr('Thời lượng', 'Duration'),
  }
  const issues: Record<string, string> = {
    RANGE: tr('ngoài khoảng cho phép', 'outside allowed range'),
    CONFLICT: tr(
      'giới hạn giữa các dịch vụ xung đột',
      'incompatible service limits',
    ),
    LIMIT: tr('vượt mức tối đa', 'above maximum'),
    WARNING: tr('vượt mức khuyến nghị', 'above recommendation'),
  }
  return reasons[code] ?? [fields[field], issues[issue]].join(' · ')
}
export function Totals({
  summary,
  tr,
  label,
}: {
  summary: Summary
  tr: Tr
  label: string
}) {
  const { images, videos, seconds } = summary.totals
  return (
    <div className="ck-totals">
      <b>{label}</b> ·{' '}
      {[
        (images > 0 || (!videos && !seconds)) &&
          images + ' ' + tr('ảnh', 'photos'),
        videos > 0 &&
          videos + ' ' + (videos === 1 ? 'video' : tr('video', 'videos')),
        seconds > 0 && seconds + ' ' + tr('giây', 'seconds'),
      ]
        .filter(Boolean)
        .join(' · ')}
      {summary.issues.map((i) => (
        <div key={i} role="alert">
          {message(i, tr)}
        </div>
      ))}
    </div>
  )
}
export function EvidenceEditor({
  autosave = false,
  plan,
  tr,
  edits,
  apply,
  busy,
}: {
  plan: Plan
  autosave?: boolean
  tr: Tr
  edits: Edit[]
  apply: (next: Edit[]) => void
  busy: boolean
}) {
  const [changes, set] = useState(edits)
  const [dirty, mark] = useState(false)
  function update(key: string, patch: Partial<Edit>) {
    mark(true)
    const old = changes.find((e) => e.key === key)
    const intents = { ...old?.intents }
    for (const [field, value] of Object.entries(patch)) {
      if (field !== 'intents')
        intents[field] = value == null ? 'CUSTOMER_CLEARED' : 'CUSTOMER_SET'
    }
    const next = [
      ...changes.filter((e) => e.key !== key),
      {
        key,
        ...old,
        ...patch,
        ...(autosave || old?.intents ? { intents } : {}),
      },
    ]
    set(next)
    if (autosave) apply(next)
  }
  return (
    <fieldset
      disabled={busy}
      style={{
        minWidth: 0,
        padding: 12,
        border: '1px solid #dbe4f0',
        borderRadius: 10,
        marginTop: 10,
      }}
    >
      <legend>{tr('Bằng chứng dự kiến', 'Planned evidence')}</legend>
      {plan.groups.map((g) => {
        const edit = changes.find((e) => e.key === g.key)
        const selected = edit?.media ?? g.selected
        const angles = edit?.angles ?? g.angles
        function field(k: 'images' | 'videos' | 'seconds', title: string) {
          const r = g[k]
          if (!r) return null
          return (
            <label>
              {title}{' '}
              <input
                style={{
                  width: 74,
                  border: '1px solid #a8bcd3',
                  borderRadius: 6,
                  padding: 5,
                }}
                aria-label={title}
                type="number"
                step={1}
                min={0}
                max={k === 'seconds' ? 300 : k === 'videos' ? 5 : 50}
                value={
                  edit?.intents?.[k] === 'CUSTOMER_CLEARED'
                    ? ''
                    : (edit?.[k] ?? r.standard)
                }
                onChange={(e) =>
                  (e.target.value === '' || e.target.validity.valid) &&
                  update(g.key, {
                    [k]:
                      e.target.value === ''
                        ? undefined
                        : Number(e.target.value),
                  })
                }
              />{' '}
              <small>
                ({r.min}–{r.max} · {tr('mặc định', 'default')} {r.standard})
              </small>
            </label>
          )
        }
        return (
          <div
            key={g.key}
            style={{ display: 'grid', gap: 8, marginBottom: 12 }}
          >
            <strong>
              {g.key === 'MAIN' ? tr('Nhóm chính', 'Main group') : g.key}
            </strong>
            {g.mode === 'IMAGE_OR_VIDEO' && (
              <label>
                {tr('Loại bằng chứng', 'Media')}{' '}
                <select
                  value={selected ?? ''}
                  onChange={(e) =>
                    update(g.key, { media: e.target.value as Media })
                  }
                >
                  <option disabled value="">
                    {tr('Chọn', 'Select')}
                  </option>
                  <option value="IMAGE">{tr('Ảnh', 'Photos')}</option>
                  <option value="VIDEO">Video</option>
                </select>
              </label>
            )}
            {selected &&
              selected !== 'VIDEO' &&
              field('images', tr('Số ảnh', 'Photos'))}
            {selected && selected !== 'IMAGE' && (
              <>
                {field('videos', tr('Số video', 'Video count'))}
                {field('seconds', tr('Giây mỗi video', 'Seconds per clip'))}
                {g.continuous && (
                  <small>{tr('Quay liên tục', 'Continuous capture')}</small>
                )}
                {g.segmentSeconds > 0 && (
                  <small>
                    {tr(
                      'Đoạn minh chứng tối thiểu',
                      'Minimum evidence segment',
                    )}{' '}
                    {g.segmentSeconds} s
                  </small>
                )}
              </>
            )}
            {!!Object.keys(g.points).length && (
              <small>
                {tr('Ảnh tối thiểu theo điểm', 'Minimum photos per point')} ·{' '}
                {Object.values(g.points).join(' / ')} ·{' '}
                {g.sharePoints
                  ? tr('Có thể dùng chung', 'Shareable')
                  : tr('Ảnh riêng từng điểm', 'Separate photos')}
              </small>
            )}
            <div>
              {[...new Set([...g.requiredAngles, ...g.suggestedAngles])].map(
                (a) => (
                  <label key={a} style={{ marginRight: 14 }}>
                    <input
                      type="checkbox"
                      checked={angles.includes(a)}
                      onChange={(e) =>
                        update(g.key, {
                          angles: e.target.checked
                            ? [...angles, a]
                            : angles.filter((x) => x !== a),
                        })
                      }
                    />{' '}
                    {a}{' '}
                    {g.requiredAngles.includes(a)
                      ? tr('(bắt buộc)', '(required)')
                      : tr('(gợi ý)', '(suggested)')}
                  </label>
                ),
              )}
            </div>
            <Totals label={tr('Đã tính', 'Calculated')} summary={g} tr={tr} />
          </div>
        )
      })}
      {plan.groups.length > 1 && (
        <Totals
          label={tr('Tổng công việc', 'Task total')}
          summary={plan}
          tr={tr}
        />
      )}
      {plan.groups.length === 1 &&
        plan.issues.map((i) => (
          <div key={i} role="alert">
            {message(i, tr)}
          </div>
        ))}
      {!autosave && (
        <Button
          disabled={
            !dirty ||
            changes.some((c) =>
              [c.images, c.videos, c.seconds].some(
                (n) => n !== undefined && (!Number.isInteger(n) || n < 0),
              ),
            )
          }
          type="primary"
          onClick={() => apply(changes)}
        >
          {tr('Tính lại', 'Recalculate')}
        </Button>
      )}
      <Button
        disabled={!dirty && !edits.length}
        onClick={() => {
          set([])
          mark(false)
          apply([])
        }}
      >
        {tr('Mặc định', 'Defaults')}
      </Button>
    </fieldset>
  )
}
