import { useState } from 'react'
import { Alert, Button, Modal, Tag, Space } from 'antd'
import { apiRequest } from '../api/httpClient'
export type Choice = {
  application: string
  action: 'REMOVE' | 'MAP' | 'KEEP_EXTRA'
  target?: string
  reason: string
}
type Totals = { images: number; videos: number; seconds: number }
type Result = {
  calculation?: {
    before: Totals
    after: Totals
    blockers: string[]
    consultation: number
    proposed: {
      objectId: string
      code: string
      titleVi: string
      titleEn: string
      evidence: { totals: Totals }
    }[]
  }
  applications: { id: string; object: string; label: string; title: string }[]
  options: Record<
    string,
    { id: string; vi: string; en: string; compatibility: string }[]
  >
  tasks: {
    object: string
    item: string
    content: string
    images: number
    videos: number
    seconds: number
    points: number
    mandatory: boolean
    sources: string[]
    remaining: number
  }[]
}
type Props = {
  path: string
  scope: string
  draft: string | null
  version: number
  body: { choices?: Choice[] }
  i: number
  apply?: (x: Choice[]) => void
  disabled: boolean
}
export function ProposalServices({
  path,
  scope,
  draft,
  version,
  body,
  i,
  apply,
  disabled,
}: Props) {
  const t = (vi: string, en: string) => [vi, en][i]
  const [open, toggle] = useState(false)
  const [busy, wait] = useState(false)
  const [error, fail] = useState(false)
  const [result, set] = useState<Result>()
  const [list, edit] = useState<Choice[]>([])
  const [verified, verify] = useState(false)
  const [group, reason] = useState('')
  async function load(next: Choice[]) {
    wait(true)
    fail(false)
    verify(false)
    try {
      const data = await apiRequest<Result>(path + '/services', {
        method: 'POST',
        body: { scope, draft, version, body: { ...body, choices: next } },
      })
      set(data)
      verify(true)
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  function update(next: Choice[]) {
    edit(next)
    verify(false)
    fail(false)
  }
  const titles = {
    REMOVE: t('Bỏ dịch vụ', 'Remove service'),
    MAP: t('Chuyển sang danh mục', 'Map to catalog'),
    KEEP_EXTRA: t(
      'Giữ phần riêng và thêm dịch vụ',
      'Keep custom and add service',
    ),
  }
  return (
    <>
      <Button
        disabled={disabled}
        onClick={() => {
          const next = body.choices ?? []
          toggle(true)
          set(undefined)
          edit(next)
          reason('')
          void load(next)
        }}
      >
        {t('Dịch vụ và bàn giao', 'Services and deliverables')} (
        {body.choices?.length ?? 0})
      </Button>
      <Modal
        open={open}
        title={t('So sánh theo đối tượng', 'Compare by object')}
        width={760}
        onCancel={() => toggle(false)}
        footer={null}
        maskClosable={false}
      >
        <div style={{ display: 'grid', gap: 12 }}>
          <Alert
            type="info"
            message={t(
              'Thay đổi có thể ảnh hưởng chi phí. Số liệu dưới đây thuộc phạm vi gốc. Dịch vụ mới cần rà soát checklist trước khi phát hành.',
              'Changes may affect cost. Original quantities are shown. New services need checklist review before publication.',
            )}
          />
          {error && (
            <Alert
              type="error"
              message={t(
                'Kiểm tra dịch vụ còn lại, khả năng kết hợp và lý do. Chưa áp dụng thay đổi.',
                'Check remaining services, compatibility and reasons. Changes were not applied.',
              )}
            />
          )}
          {result?.applications.map((a) => {
            const row = list.find((x) => x.application === a.id)
            const others = list.filter((x) => x.application !== a.id)
            const choices = result.options[a.id]
            return (
              <section key={a.id}>
                <strong>
                  {a.label} · {a.title}
                </strong>
                <select
                  className="ant-input"
                  aria-label={a.title}
                  value={row?.action ?? ''}
                  disabled={!apply || busy}
                  onChange={(e) =>
                    update(
                      e.target.value
                        ? [
                            ...others,
                            {
                              application: a.id,
                              action: e.target.value as Choice['action'],
                              reason: row?.reason ?? group,
                            },
                          ]
                        : others,
                    )
                  }
                >
                  <option value="">{t('Giữ nguyên', 'Keep')}</option>
                  {Object.entries(titles)
                    .filter(([k]) => k === 'REMOVE' || choices?.length)
                    .map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                </select>
                {row && (
                  <>
                    {row.action !== 'REMOVE' && (
                      <select
                        className="ant-input"
                        disabled={!apply || busy}
                        value={row.target ?? ''}
                        onChange={(e) =>
                          update([
                            ...others,
                            { ...row, target: e.target.value },
                          ])
                        }
                      >
                        <option value="">
                          {t('Chọn dịch vụ', 'Choose service')}
                        </option>
                        {choices?.map((o) => (
                          <option key={o.id} value={o.id}>
                            {i ? o.en : o.vi}
                          </option>
                        ))}
                      </select>
                    )}
                    <input
                      className="ant-input"
                      disabled={!apply || busy}
                      maxLength={500}
                      value={row.reason}
                      placeholder={t(
                        'Giải trình thay đổi',
                        'Reason for change',
                      )}
                      onChange={(e) =>
                        update([...others, { ...row, reason: e.target.value }])
                      }
                    />
                  </>
                )}
              </section>
            )
          })}
          {apply && list.length > 1 && (
            <div>
              <input
                className="ant-input"
                disabled={busy}
                maxLength={500}
                value={group}
                onChange={(e) => reason(e.target.value)}
                placeholder={t('Lý do chung', 'Group reason')}
              />
              <Button
                disabled={busy || !group.trim()}
                onClick={() =>
                  update(list.map((c) => ({ ...c, reason: group })))
                }
              >
                {t('Gán lý do cho cả nhóm', 'Use reason for all')}
              </Button>
            </div>
          )}
          {verified && result?.calculation && (
            <section>
              <h4>
                {t(
                  'Khối lượng theo quy tắc checklist hiện hành',
                  'Volume under current checklist rules',
                )}
              </h4>
              <Space wrap>
                {(['images', 'videos', 'seconds'] as const).map((key, n) => (
                  <Tag key={key}>
                    {[t('Ảnh', 'Images'), 'Video', t('Giây', 'Seconds')][n]} ·{' '}
                    {result.calculation?.before[key]} →{' '}
                    {result.calculation?.after[key]}
                  </Tag>
                ))}
              </Space>
              {!!(
                result.calculation.blockers.length ||
                result.calculation.consultation
              ) && (
                <Alert
                  type="warning"
                  message={t(
                    'Còn mục cần rà soát trước khi phát hành.',
                    'Review required before publishing.',
                  )}
                />
              )}
              {result.calculation.proposed.map((item, index) => (
                <p key={item.objectId + item.code + index}>
                  {
                    result.applications.find((a) => a.object === item.objectId)
                      ?.label
                  }{' '}
                  · {i ? item.titleEn : item.titleVi} ·{' '}
                  {item.evidence.totals.images} {t('ảnh', 'images')} ·{' '}
                  {item.evidence.totals.videos} video ·{' '}
                  {item.evidence.totals.seconds} s
                </p>
              ))}
              <h4>{t('Nguồn công việc ban đầu', 'Original task sources')}</h4>
            </section>
          )}
          {verified &&
            result?.tasks.map((r) => (
              <section key={r.object + r.item}>
                <strong>
                  {
                    result.applications.find((a) => a.object === r.object)
                      ?.label
                  }{' '}
                  · {r.content}
                </strong>
                <p>
                  {r.images} {t('ảnh', 'images')} · {r.videos} video ·{' '}
                  {r.seconds} s · {r.points} POI
                </p>
                {r.mandatory && <Tag>{t('Bắt buộc', 'Required')}</Tag>}
                {r.sources.length > 0 && (
                  <Tag color={r.remaining ? 'blue' : 'orange'}>
                    {r.remaining
                      ? t('Nguồn còn lại', 'Remaining sources') +
                        ' ' +
                        r.remaining +
                        '/' +
                        r.sources.length
                      : t(
                          'Mất nguồn, cần xử lý',
                          'Source lost, review required',
                        )}
                  </Tag>
                )}
              </section>
            ))}
          <Button
            loading={busy}
            disabled={list.some(
              (c) => !c.reason.trim() || (c.action !== 'REMOVE' && !c.target),
            )}
            onClick={() => void load(list)}
          >
            {t('Xem trước cả nhóm', 'Preview batch')}
          </Button>
          {apply && (
            <Button
              type="primary"
              disabled={!verified || busy || disabled}
              onClick={() => {
                apply(list)
                toggle(false)
              }}
            >
              {t('Áp dụng vào nháp', 'Apply to draft')}
            </Button>
          )}
        </div>
      </Modal>
    </>
  )
}
