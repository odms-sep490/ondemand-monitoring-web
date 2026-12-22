import { Alert, Input, Select } from 'antd'
import type { Body, Report, Tr, Item, Zone } from './draft'
export function zoneText(z: Zone, tr: Tr) {
  switch (z.status) {
    case 'INSIDE':
      return tr('Trong vùng', 'Inside')
    case 'OUTSIDE':
      return tr('Ngoài vùng', 'Outside')
    case 'ALMOST':
      return tr('Gần đủ · cần cắt', 'Nearly inside · clip')
    case 'PARTIAL':
      return tr('Cần cắt', 'Clip required')
    case 'MINOR':
      return tr('Giao ít · cần cắt', 'Small overlap · clip')
  }
}
export function Relations({
  item,
  body,
  report,
  tr,
  patch,
  reason,
}: {
  item: Item
  body: Body
  report?: Report
  tr: Tr
  patch: (changes: Partial<Item>) => void
  reason: (key: string, text: string) => void
}) {
  const pairs =
    report?.pairs.filter((p) => p.a === item.id || p.b === item.id) ?? []
  const others = body.objects.filter((x) => x.id !== item.id)
  const parents = others.filter((o) => {
    if (o.id === item.parentId) return true
    const pair = pairs.find((p) => p.a === o.id || p.b === o.id)
    if (!pair || pair.decision === 'DENY' || pair.relation === 'EQUALS')
      return false
    const coverage = pair.a === item.id ? pair.onA : pair.onB
    if (coverage < 0.99999999) return false
    const seen = new Set([item.id])
    let current: Item | undefined = o
    while (current) {
      if (seen.has(current.id)) return false
      seen.add(current.id)
      const parentId: string | null | undefined = current.parentId
      current = body.objects.find((x) => x.id === parentId)
    }
    return true
  })
  const labels = {
    EQUALS: tr('Cùng phạm vi', 'Equal outlines'),
    NEAR_DUPLICATE: tr(
      'Gần trùng · ưu tiên dùng hình đã có',
      'Near duplicate · reuse the existing object',
    ),
    OVERLAPS: tr('Chồng lấn', 'Overlap'),
    CONTAINS: tr('Bao chứa', 'Containment'),
    TOUCHES: tr('Chạm biên', 'Touching'),
    DISJOINT: tr('Tách rời', 'Separate'),
  }
  return (
    <>
      {(parents.length > 0 || item.parentId) && (
        <div className="od-field">
          <strong>
            {tr(
              'Thuộc khu vực nào? (tùy chọn)',
              'Part of a larger area? (optional)',
            )}
          </strong>
          <Select
            aria-label={tr('Khu vực bao quanh', 'Containing area')}
            placeholder={tr(
              'Chọn khu vực bao quanh',
              'Select a containing area',
            )}
            value={item.parentId ?? undefined}
            allowClear
            onChange={(v) => patch({ parentId: v ?? null })}
            options={parents.map((o) => ({ label: o.name, value: o.id }))}
          />
          <small>
            {tr(
              'Ví dụ, nếu sân bóng nằm trong khuôn viên trường, hãy chọn khuôn viên trường.',
              'For a pitch inside a school, choose the school grounds.',
            )}
          </small>
        </div>
      )}
      {pairs
        .filter((p) => p.decision !== 'ALLOW' || p.relation === 'CONTAINS')
        .map((p) => {
          const other = others.find((o) => p.a === o.id || p.b === o.id)
          if (!other) return null
          const mine = p.a === item.id ? p.onA : p.onB,
            theirs = p.a === item.id ? p.onB : p.onA
          const deny = p.decision === 'DENY'
          return (
            <Alert
              key={p.signature}
              type={
                deny ? 'error' : p.decision === 'ALLOW' ? 'info' : 'warning'
              }
              message={labels[p.relation] + ' · ' + other.name}
              description={
                <>
                  <p>
                    IoU {(p.iou * 100).toFixed(2)}% ·{' '}
                    {tr('Hình này', 'Selected')} {(mine * 100).toFixed(2)}% ·{' '}
                    {other.name} {(theirs * 100).toFixed(2)}%
                  </p>
                  {deny &&
                    tr(
                      'Không thể giữ cả hai. Hãy chỉnh phạm vi hoặc bỏ một đối tượng.',
                      'Edit the boundaries or remove one object.',
                    )}
                  {p.decision === 'CONFIRM' && (
                    <label>
                      {tr(
                        'Lý do giữ cả hai đối tượng',
                        'Reason for keeping both',
                      )}{' '}
                      *
                      <Input.TextArea
                        maxLength={500}
                        showCount
                        value={body.reasons?.[p.signature] ?? ''}
                        onChange={(e) => reason(p.signature, e.target.value)}
                      />
                    </label>
                  )}
                </>
              }
            />
          )
        })}
    </>
  )
}
